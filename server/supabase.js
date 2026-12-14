import { createClient } from "@supabase/supabase-js";
import { HttpError } from "./errors.js";

export function getSupabaseForRequest(request) {
  const projectUrl = process.env.SUPABASE_URL;
  const publishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!projectUrl || !publishableKey || !request.authToken) {
    throw new HttpError(
      503,
      "Supabase data access is not configured for this signed-in user.",
    );
  }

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

  return createClient(projectUrl, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: `Bearer ${request.authToken}` },
    },
  });
}
