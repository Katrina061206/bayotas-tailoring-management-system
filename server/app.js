import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { randomBytes } from "node:crypto";
import { requireSupabaseUser } from "./auth.js";
import { getSupabaseForRequest } from "./supabase.js";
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
    "Supabase data access failed. Confirm the existing table names, required RLS policies, and server configuration.",
  );
}

function createOrderCode() {
  const month = new Date().toISOString().slice(0, 7).replace("-", "");
  return `BT-${month}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

function dateOnly(value = new Date()) {
  const date = new Date(value);
  return date.toISOString().slice(0, 10);
}

function mapOrder(order, customerCode, items) {
  return {
    id: order.id,
    order_code: order.order_number,
    customer_code: customerCode || "Customer",
    garment_type: items.map((item) => item.garment_name).join(", ") || "No item",
    due_date: order.expected_completion_date,
    status: order.order_status,
    created_at: order.created_at,
    items,
    latest_ai_checklist: null,
    ai_note_created_at: null,
  };
}

app.get("/api/health", (request, response) => {
  response.json({
    ok: true,
    supabaseConfigured: Boolean(
      process.env.SUPABASE_URL &&
      (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY),
    ),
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
  const supabase = getSupabaseForRequest(request);
  const ownerId = request.authUser.id;
  const pattern = search ? `%${escapeLikeQuery(search)}%` : null;
  const orderIdsByRelatedSearch = new Set();
  if (search) {
    const [customersResult, itemsResult] = await Promise.all([
      supabase
        .from("customers")
        .select("id")
        .eq("owner_id", ownerId)
        .is("archived_at", null)
        .ilike("customer_code", pattern),
      supabase
        .from("order_items")
        .select("order_id")
        .eq("owner_id", ownerId)
        .ilike("garment_name", pattern)
        .limit(500),
    ]);

    if (customersResult.error) {
      throwSupabaseError(customersResult.error);
    }
    if (itemsResult.error) {
      throwSupabaseError(itemsResult.error);
    }

    const customerIds = (customersResult.data || []).map((customer) => customer.id);
    if (customerIds.length > 0) {
      const customerOrders = await supabase
        .from("tailoring_orders")
        .select("id")
        .eq("owner_id", ownerId)
        .in("customer_id", customerIds)
        .limit(500);
      if (customerOrders.error) {
        throwSupabaseError(customerOrders.error);
      }
      for (const order of customerOrders.data || []) {
        orderIdsByRelatedSearch.add(order.id);
      }
    }

    for (const item of itemsResult.data || []) {
      orderIdsByRelatedSearch.add(item.order_id);
    }
  }

  const ordersQuery = supabase
    .from("tailoring_orders")
    .select("id, customer_id, order_number, expected_completion_date, order_status, created_at")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (search) {
    const filters = [`order_number.ilike.${pattern}`];
    if (orderIdsByRelatedSearch.size > 0) {
      filters.push(`id.in.(${Array.from(orderIdsByRelatedSearch).join(",")})`);
    }
    ordersQuery.or(filters.join(","));
  }

  const today = new Date();
  const dueBy = new Date(today);
  dueBy.setUTCDate(dueBy.getUTCDate() + 3);
  const todayValue = dateOnly(today);
  const dueByValue = dateOnly(dueBy);
  const [ordersResult, activeResult, dueSoonResult, readyResult] = await Promise.all([
    ordersQuery,
    supabase
      .from("tailoring_orders")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .not("order_status", "in", '("collected","completed","cancelled")'),
    supabase
      .from("tailoring_orders")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .in("order_status", ["received", "in_progress"])
      .gte("expected_completion_date", todayValue)
      .lte("expected_completion_date", dueByValue),
    supabase
      .from("tailoring_orders")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .eq("order_status", "ready"),
  ]);
  const databaseError = [ordersResult.error, activeResult.error, dueSoonResult.error, readyResult.error]
    .find(Boolean);
  if (databaseError) {
    throwSupabaseError(databaseError);
  }

  const orders = ordersResult.data || [];
  const orderIds = orders.map((order) => order.id);
  const customerIds = Array.from(new Set(orders.map((order) => order.customer_id)));
  const [customersResult, itemsResult] = orderIds.length === 0
    ? [{ data: [], error: null }, { data: [], error: null }]
    : await Promise.all([
        supabase
          .from("customers")
          .select("id, customer_code")
          .eq("owner_id", ownerId)
          .in("id", customerIds),
        supabase
          .from("order_items")
          .select("order_id, garment_name, quantity, unit_price, line_total")
          .eq("owner_id", ownerId)
          .in("order_id", orderIds),
      ]);
  if (customersResult.error) {
    throwSupabaseError(customersResult.error);
  }
  if (itemsResult.error) {
    throwSupabaseError(itemsResult.error);
  }

  const customerCodes = new Map(
    (customersResult.data || []).map((customer) => [customer.id, customer.customer_code]),
  );
  const itemsByOrder = new Map();
  for (const item of itemsResult.data || []) {
    const items = itemsByOrder.get(item.order_id) || [];
    items.push(item);
    itemsByOrder.set(item.order_id, items);
  }

  response.json({
    data: orders.map((order) =>
      mapOrder(
        order,
        customerCodes.get(order.customer_id),
        itemsByOrder.get(order.id) || [],
      ),
    ),
    summary: {
      active: activeResult.count || 0,
      due_soon: dueSoonResult.count || 0,
      ready: readyResult.count || 0,
    },
  });
});

app.post("/api/orders", async (request, response) => {
  const input = validate(
    orderInputSchema,
    request.body,
    "Provide a valid existing synthetic customer code, garment, quantity, price, and due date.",
  );
  const supabase = getSupabaseForRequest(request);
  const ownerId = request.authUser.id;
  const customerResult = await supabase
    .from("customers")
    .select("id")
    .eq("owner_id", ownerId)
    .eq("customer_code", input.customerCode)
    .is("archived_at", null)
    .maybeSingle();

  if (customerResult.error) {
    throwSupabaseError(customerResult.error);
  }
  if (!customerResult.data) {
    throw new HttpError(
      404,
      "That synthetic customer code was not found. Use an existing test customer; the app will not create customer records.",
    );
  }

  const orderResult = await supabase
    .from("tailoring_orders")
    .insert({
      owner_id: ownerId,
      customer_id: customerResult.data.id,
      order_number: createOrderCode(),
      order_date: dateOnly(),
      expected_completion_date: input.dueDate,
      order_status: "received",
    })
    .select("id, customer_id, order_number, expected_completion_date, order_status, created_at")
    .single();

  if (orderResult.error) {
    throwSupabaseError(orderResult.error);
  }

  const itemResult = await supabase
    .from("order_items")
    .insert({
      owner_id: ownerId,
      order_id: orderResult.data.id,
      garment_name: input.garmentType,
      quantity: input.quantity,
      unit_price: input.unitPrice,
      line_total: Number((input.unitPrice * input.quantity).toFixed(2)),
    })
    .select("order_id, garment_name, quantity, unit_price, line_total")
    .single();

  if (itemResult.error) {
    const rollback = await supabase
      .from("tailoring_orders")
      .delete()
      .eq("owner_id", ownerId)
      .eq("id", orderResult.data.id)
      .select("id")
      .maybeSingle();
    if (rollback.error || !rollback.data) {
      console.error("Could not roll back an incomplete tailoring order", {
        code: rollback.error?.code || "NO_ROW_RETURNED",
        message: rollback.error?.message || "The inserted order was not deleted.",
      });
      throw new HttpError(
        500,
        "The order item could not be saved and the incomplete order could not be removed. Ask the database owner to review it.",
      );
    }
    throwSupabaseError(itemResult.error);
  }

  response.status(201).json({
    data: mapOrder(orderResult.data, input.customerCode, [itemResult.data]),
  });
});

app.patch("/api/orders/:id/status", async (request, response) => {
  const id = validate(uuidSchema, request.params.id, "Order ID must be a UUID.");
  const { status } = validate(orderStatusSchema, request.body, "Choose a supported order status.");
  const supabase = getSupabaseForRequest(request);
  const ownerId = request.authUser.id;
  const currentResult = await supabase
    .from("tailoring_orders")
    .select("order_status, updated_at, customer_id")
    .eq("owner_id", ownerId)
    .eq("id", id)
    .maybeSingle();
  if (currentResult.error) {
    throwSupabaseError(currentResult.error);
  }
  if (!currentResult.data) {
    throw new HttpError(404, "Order not found.");
  }

  const [customerResult, itemsResult] = await Promise.all([
    supabase
      .from("customers")
      .select("customer_code")
      .eq("owner_id", ownerId)
      .eq("id", currentResult.data.customer_id)
      .maybeSingle(),
    supabase
      .from("order_items")
      .select("order_id, garment_name, quantity, unit_price, line_total")
      .eq("owner_id", ownerId)
      .eq("order_id", id),
  ]);
  if (customerResult.error) {
    throwSupabaseError(customerResult.error);
  }
  if (itemsResult.error) {
    throwSupabaseError(itemsResult.error);
  }

  const changedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("tailoring_orders")
    .update({ order_status: status, updated_at: changedAt })
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select("id, customer_id, order_number, expected_completion_date, order_status, created_at")
    .maybeSingle();

  if (error) {
    throwSupabaseError(error);
  }
  if (!data) {
    throw new HttpError(404, "Order not found.");
  }

  const historyResult = await supabase
    .from("order_status_history")
    .insert({
      owner_id: ownerId,
      order_id: id,
      previous_status: currentResult.data.order_status,
      new_status: status,
      changed_at: changedAt,
    });

  if (historyResult.error) {
    const rollback = await supabase
      .from("tailoring_orders")
      .update({
        order_status: currentResult.data.order_status,
        updated_at: currentResult.data.updated_at,
      })
      .eq("owner_id", ownerId)
      .eq("id", id)
      .eq("updated_at", changedAt)
      .select("id")
      .maybeSingle();
    if (rollback.error || !rollback.data) {
      console.error("Could not roll back an order status after history failure", {
        code: rollback.error?.code || "NO_ROW_RETURNED",
        message: rollback.error?.message || "The order status was not restored.",
      });
      throw new HttpError(
        500,
        "Order status history could not be saved and the status rollback failed. Ask the database owner to review this order.",
      );
    }
    throwSupabaseError(historyResult.error);
  }

  response.json({
    data: mapOrder(data, customerResult.data?.customer_code, itemsResult.data || []),
  });
});

app.post("/api/orders/:id/ai-plan", aiLimiter, async (request, response) => {
  const id = validate(uuidSchema, request.params.id, "Order ID must be a UUID.");
  const supabase = getSupabaseForRequest(request);
  const ownerId = request.authUser.id;
  const orderResult = await supabase
    .from("tailoring_orders")
    .select("id, expected_completion_date")
    .eq("owner_id", ownerId)
    .eq("id", id)
    .maybeSingle();

  if (orderResult.error) {
    throwSupabaseError(orderResult.error);
  }
  if (!orderResult.data) {
    throw new HttpError(404, "Order not found.");
  }

  const itemResult = await supabase
    .from("order_items")
    .select("garment_name")
    .eq("owner_id", ownerId)
    .eq("order_id", id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (itemResult.error) {
    throwSupabaseError(itemResult.error);
  }
  if (!itemResult.data) {
    throw new HttpError(404, "No garment item was found for this order.");
  }

  const order = orderResult.data;
  const checklist = await createPreparationChecklist({
    garmentType: itemResult.data.garment_name,
    dueDate: String(order.expected_completion_date).slice(0, 10),
  });
  response.status(200).json({
    data: {
      order_id: order.id,
      checklist,
      generated_at: new Date().toISOString(),
    },
  });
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
