# Capstone plan — Bayotas Tailoring Workshop Tracker

## Planning status

- **SDG:** 8 — Decent Work and Economic Growth
- **App:** Bayotas Tailoring Shop Management System
- **Plan status:** Draft for instructor and community review
- **Approval evidence:** Not recorded in this repository
- **Data policy:** Synthetic data only; no real customer personal data

## Community problem (draft)

A small tailoring shop may struggle to track order status and due dates when
work is coordinated through paper notes, messages, or memory. A lightweight
order board could make the current workload and upcoming deadlines easier to
see. Confirm this describes the actual local community before making impact
claims.

**Measure:** Percentage of synthetic work orders with a recorded current status
and due date. This is a workflow completeness measure, not a claim that the
app improves income or employment outcomes.

## MVP requirements

- **FR-01 — Store work orders:** Create an order with a synthetic client code,
  garment/service category, due date, and status. Persist it in PostgreSQL.
- **FR-02 — Search:** Search by order code, synthetic client code, or
  garment/service category.
- **FR-03 — AI feature:** Generate a four-step work-preparation checklist on
  the server using only garment category and due date; save the result against
  its order.
- **FR-04 — Track progress:** Update an order through received, in progress,
  ready, and collected.
- **NFR-01 — Privacy:** Do not collect customer names, phone numbers, exact
  measurements, or other real personal data.
- **NFR-02 — Server boundary:** Keep the database connection string and AI key
  on the server. Validate requests and use the Supabase query builder for
  database filters and writes.
- **NFR-03 — Access control:** Require a Supabase Auth access token for every
  order API route and verify it with the project's JWKS.

## Architecture

- **Client:** React + Vite; same-origin requests to `/api`.
- **API:** Express on Node.js; Vercel Node function in deployment.
- **Authentication:** Supabase Auth email/password sign-in; API JWT verification
  uses the configured JWKS URL. The app has no public sign-up flow.
- **Database:** Existing Supabase PostgreSQL project through the server-side
  Supabase data API. The pooler connection string is used only by the explicit
  migration runner, and the migration must be reviewed against the live schema.
- **AI:** Server-side OpenAI-compatible chat-completions endpoint. The app
  reports a configuration error if no server key is provided; it does not
  return a fabricated checklist.
- **Deployment:** Vercel, pending account/project configuration and verification.

## Data model

1. `public.bayotas_tsms_orders`: one tailoring order.
2. `public.bayotas_tsms_ai_notes`: one generated checklist, linked to an order
   through `order_id`.

No sample rows are inserted. See [`erd.md`](./erd.md) and
[`sample-json.md`](./sample-json.md).

## API routes

1. `GET /api/orders?q=...` — list/search orders and independent summary counts.
2. `POST /api/orders` — validate and create an order.
3. `PATCH /api/orders/:id/status` — update an order's status.
4. `POST /api/orders/:id/ai-plan` — generate and save an AI checklist.
5. `GET /api/health` — operational/configuration check.

The rubric's 3–4 MVP endpoints are the first four; health is an operational
check.

## Explicitly out of scope

Payments, customer contact data, body measurements, inventory, multi-tenant
data isolation, and claims of measured community impact are not included. The
MVP has sign-in but is still restricted to synthetic data until its access
model and deployment are reviewed.
