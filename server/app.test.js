import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import app from "./app.js";

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("health endpoint reports service status without exposing configuration values", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(typeof payload.supabaseConfigured, "boolean");
  assert.equal(typeof payload.authConfigured, "boolean");
  assert.equal(typeof payload.aiConfigured, "boolean");
  assert.equal("supabaseSecretKey" in payload, false);
  assert.equal("apiKey" in payload, false);
});

test("all order APIs require an authenticated Supabase session", async () => {
  const requests = [
    fetch(`${baseUrl}/api/orders?q=CLIENT-001`),
    fetch(`${baseUrl}/api/orders/00000000-0000-4000-8000-000000000000/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    }),
    fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerCode: "CLIENT-001",
        garmentType: "Dress",
        quantity: 1,
        unitPrice: "850.00",
        dueDate: "2027-01-15",
      }),
    }),
    fetch(`${baseUrl}/api/orders/00000000-0000-4000-8000-000000000000/ai-plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }),
  ];
  const responses = await Promise.all(requests);

  assert.deepEqual(responses.map((response) => response.status), [401, 401, 401, 401]);
});
