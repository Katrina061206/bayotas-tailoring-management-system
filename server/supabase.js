import { createClient } from "@supabase/supabase-js";
import { HttpError } from "./errors.js";

let adminClient;

export function getSupabaseAdmin() {
  const projectUrl = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!projectUrl || !secretKey) {
    throw new HttpError(
      503,
      "Supabase data access is not configured on the server.",
    );
  }

  if (!adminClient) {
    let parsedUrl;
    try {
      parsedUrl = new URL(projectUrl);
    } catch {
      throw new HttpError(503, "SUPABASE_URL is invalid.");
    }

    const isLocalhost = ["localhost", "127.0.0.1"].includes(parsedUrl.hostname);
    if (parsedUrl.protocol !== "https:" && !(isLocalhost && parsedUrl.protocol === "http:")) {
      throw new HttpError(503, "SUPABASE_URL must use HTTPS.");
    }

    adminClient = createClient(projectUrl, secretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
  }

  return adminClient;
}
