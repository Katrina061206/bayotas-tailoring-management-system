import test from "node:test";
import assert from "node:assert/strict";
import { getSupabaseForRequest } from "./supabase.js";

test("Supabase data client forwards the signed-in user's token with the publishable key", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const previousViteKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const previousFetch = globalThis.fetch;
  let observedHeaders;

  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  globalThis.fetch = async (input, init) => {
    observedHeaders = new Headers(init?.headers);
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Range": "0-0/0",
      },
    });
  };

  try {
    const client = getSupabaseForRequest({ authToken: "user-access-token" });
    const { error } = await client.from("tailoring_orders").select("id");

    assert.equal(error, null);
    assert.equal(observedHeaders.get("authorization"), "Bearer user-access-token");
    assert.equal(observedHeaders.get("apikey"), "test-publishable-key");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = previousKey;
    if (previousViteKey === undefined) delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    else process.env.VITE_SUPABASE_PUBLISHABLE_KEY = previousViteKey;
  }
});

test("Supabase data client rejects non-HTTPS project URLs", () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  process.env.SUPABASE_URL = "http://example.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";

  try {
    assert.throws(
      () => getSupabaseForRequest({ authToken: "user-access-token" }),
      (error) => error.status === 503 && /HTTPS/.test(error.message),
    );
  } finally {
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});
