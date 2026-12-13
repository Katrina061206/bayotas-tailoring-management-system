import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { randomBytes } from "node:crypto";
import { requireSupabaseUser } from "./auth.js";
import { getSupabaseAdmin } from "./supabase.js";
import { createPreparationChecklist } from "./ai.js";
import { HttpError } from "./errors.js";
import {
  escapeLikeQuery,
  orderInputSchema,
  orderStatusSchema,
  searchSchema,
  uuidSchema,
} from "./validation.js";

const app = express();
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "AI request limit reached. Try again later." },
});

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "https://cdn.jsdelivr.net"],
        fontSrc: ["'self'", "https://cdn.jsdelivr.net", "data:"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
      },
    },
  }),
);
app.use(express.json({ limit: "12kb" }));
app.use("/api", apiLimiter);

function validate(schema, input, message) {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(400, message);
  }
  return result.data;
}

function throwSupabaseError(error) {
  console.error("Supabase data request failed", {
    code: error.code,
    message: error.message,
  });

  if (error.code === "23505") {
    throw new HttpError(409, "The order code already exists. Retry the request.");
  }

  throw new HttpError(
    503,
    "Supabase data access failed. Confirm the reviewed table migration and server configuration.",
  );
}

function createOrderCode() {
  const month = new Date().toISOString().slice(0, 7).replace("-", "");
  return `BT-${month}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

app.get("/api/health", (request, response) => {
  response.json({
    ok: true,
    supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY),
    authConfigured: Boolean(
      process.env.SUPABASE_URL &&
      process.env.SUPABASE_JWKS_URL &&
      process.env.SUPABASE_ALLOWED_USER_IDS,
    ),
    aiConfigured: Boolean(process.env.OPENAI_API_KEY),
  });
});

app.use("/api", requireSupabaseUser);

app.get("/api/orders", async (request, response) => {
  const search = validate(
    searchSchema,
    request.query.q ?? "",
    "Search may contain letters, numbers, spaces, and hyphens only (80 characters maximum).",
  );
  const supabase = getSupabaseAdmin();
  const pattern = search ? `%${escapeLikeQuery(search)}%` : null;
  const ordersQuery = supabase
    .from("bayotas_tsms_orders")
    .select("id, order_code, customer_code, garment_type, due_date, status, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (pattern) {
    ordersQuery.or(
      `order_code.ilike.${pattern},customer_code.ilike.${pattern},garment_type.ilike.${pattern}`,
    );
  }

  const today = new Date();
  const dueBy = new Date(today);
  dueBy.setUTCDate(dueBy.getUTCDate() + 3);
  const todayValue = today.toISOString().slice(0, 10);
  const dueByValue = dueBy.toISOString().slice(0, 10);
  const [ordersResult, activeResult, dueSoonResult, readyResult] = await Promise.all([
    ordersQuery,
    supabase
      .from("bayotas_tsms_orders")
      .select("id", { count: "exact", head: true })
      .neq("status", "collected"),
    supabase
      .from("bayotas_tsms_orders")
      .select("id", { count: "exact", head: true })
      .in("status", ["received", "in_progress"])
      .gte("due_date", todayValue)
      .lte("due_date", dueByValue),
    supabase
      .from("bayotas_tsms_orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "ready"),
  ]);
  const databaseError = [ordersResult.error, activeResult.error, dueSoonResult.error, readyResult.error]
    .find(Boolean);
  if (databaseError) {
    throwSupabaseError(databaseError);
  }

  const orders = ordersResult.data || [];
  const latestNotes = new Map();
  if (orders.length > 0) {
    const notesResult = await supabase
      .from("bayotas_tsms_ai_notes")
      .select("order_id, checklist, created_at")
      .in("order_id", orders.map((order) => order.id))
      .order("created_at", { ascending: false });
    if (notesResult.error) {
      throwSupabaseError(notesResult.error);
    }

    for (const note of notesResult.data || []) {
      if (!latestNotes.has(note.order_id)) {
        latestNotes.set(note.order_id, note);
      }
    }
  }

  response.json({
    data: orders.map((order) => {
      const note = latestNotes.get(order.id);
      return {
        ...order,
        latest_ai_checklist: note?.checklist ?? null,
        ai_note_created_at: note?.created_at ?? null,
      };
    }),
    summary: {
      active: activeResult.count || 0,
      due_soon: dueSoonResult.count || 0,
      ready: readyResult.count || 0,
    },
  });
});

app.post("/api/orders", async (request, response) => {
  const input = validate(orderInputSchema, request.body, "Provide a valid synthetic client code, garment type, and due date.");
  const { data, error } = await getSupabaseAdmin()
    .from("bayotas_tsms_orders")
    .insert({
      order_code: createOrderCode(),
      customer_code: input.customerCode,
      garment_type: input.garmentType,
      due_date: input.dueDate,
    })
    .select("id, order_code, customer_code, garment_type, due_date, status, created_at")
    .single();

  if (error) {
    throwSupabaseError(error);
  }

  response.status(201).json({ data });
});

app.patch("/api/orders/:id/status", async (request, response) => {
  const id = validate(uuidSchema, request.params.id, "Order ID must be a UUID.");
  const { status } = validate(orderStatusSchema, request.body, "Choose a supported order status.");
  const { data, error } = await getSupabaseAdmin()
    .from("bayotas_tsms_orders")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, order_code, customer_code, garment_type, due_date, status, created_at, updated_at")
    .maybeSingle();

  if (error) {
    throwSupabaseError(error);
  }
  if (!data) {
    throw new HttpError(404, "Order not found.");
  }

  response.json({ data });
});

app.post("/api/orders/:id/ai-plan", aiLimiter, async (request, response) => {
  const id = validate(uuidSchema, request.params.id, "Order ID must be a UUID.");
  const supabase = getSupabaseAdmin();
  const orderResult = await supabase
    .from("bayotas_tsms_orders")
    .select("id, garment_type, due_date")
    .eq("id", id)
    .maybeSingle();

  if (orderResult.error) {
    throwSupabaseError(orderResult.error);
  }
  if (!orderResult.data) {
    throw new HttpError(404, "Order not found.");
  }

  const order = orderResult.data;
  const checklist = await createPreparationChecklist({
    garmentType: order.garment_type,
    dueDate: String(order.due_date).slice(0, 10),
  });
  const noteResult = await supabase
    .from("bayotas_tsms_ai_notes")
    .insert({
      order_id: order.id,
      checklist,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    })
    .select("id, order_id, checklist, created_at")
    .single();

  if (noteResult.error) {
    throwSupabaseError(noteResult.error);
  }

  response.status(201).json({ data: noteResult.data });
});

app.use((error, request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const status = error instanceof HttpError
    ? error.status
    : error.type === "entity.parse.failed"
      ? 400
      : 500;
  const message = error instanceof HttpError
    ? error.message
    : status === 400
      ? "Request body must contain valid JSON."
      : "An unexpected server error occurred.";

  if (status >= 500) {
    console.error("API request failed", {
      method: request.method,
      path: request.path,
      message: error.message,
    });
  }

  response.status(status).json({ error: message });
});

export default app;
