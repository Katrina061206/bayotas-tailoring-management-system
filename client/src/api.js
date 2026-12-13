import { supabase } from "./supabase.js";

async function request(path, options = {}) {
  if (!supabase) {
    throw new Error("Supabase browser configuration is missing. Set the VITE_SUPABASE variables.");
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error("Unable to read the current sign-in session.");
  }
  if (!data.session) {
    throw new Error("Sign in to use the workshop API.");
  }

  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${data.session.access_token}`);
  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...options, headers });
  const text = await response.text();
  let payload;

  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("The API returned an unreadable response.");
  }

  if (!response.ok) {
    throw new Error(payload.error || `Request failed with status ${response.status}.`);
  }

  return payload;
}

export function getOrders(query, signal) {
  const params = new URLSearchParams();
  if (query) {
    params.set("q", query);
  }
  const queryString = params.toString();
  const suffix = queryString ? `?${queryString}` : "";
  return request(`/api/orders${suffix}`, { signal });
}

export function createOrder(order) {
  return request("/api/orders", {
    method: "POST",
    body: JSON.stringify(order),
  });
}

export function updateOrderStatus(orderId, status) {
  return request(`/api/orders/${encodeURIComponent(orderId)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function createAiPlan(orderId) {
  return request(`/api/orders/${encodeURIComponent(orderId)}/ai-plan`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}
