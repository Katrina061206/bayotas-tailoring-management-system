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
  garment/service category, quantity, unit price, due date, and status using
  the existing Supabase tables. Customer records must already be synthetic;
  the app never creates them.
- **FR-02 — Search:** Search by order code, synthetic client code, or
  garment/service category.
- **FR-03 — AI feature:** Generate a four-step work-preparation checklist on
  the server using only garment category and due date; return it for the
  current session without adding a database table.
- **FR-04 — Track progress:** Update an order through received, in progress,
  ready, and collected.
- **NFR-01 — Privacy:** Do not collect customer names, phone numbers, exact
  measurements, or other real personal data.
- **NFR-02 — Server boundary:** Keep the AI key on the server, validate
  requests, use the Supabase query builder, and pass the user's JWT so existing
  RLS policies apply.
- **NFR-03 — Access control:** Require a Supabase Auth access token for every
  order API route and verify it with the project's JWKS.

## Architecture

- **Client:** React + Vite; same-origin requests to `/api`.
- **API:** Express on Node.js; Vercel Node function in deployment.
- **Authentication:** Supabase Auth email/password sign-in; API JWT verification
  uses the configured JWKS URL. The app has no public sign-up flow.
- **Database:** Existing `tailoring_orders`, `order_items`,
  `order_status_history`, and `customers` tables through PostgREST with the
  signed-in user's access token and owner-scoped filters. No schema changes or
  migrations are run.
- **AI:** Server-side OpenAI-compatible chat-completions endpoint. The app
  reports a configuration error if no server key is provided; it does not
  return a fabricated checklist.
- **Deployment:** Vercel, pending account/project configuration and verification.

## Data model

1. `public.tailoring_orders`: one order, with customer and owner identifiers.
2. `public.order_items`: garment/service lines, quantity, and unit price.
3. `public.order_status_history`: audit entries for status changes.
4. `public.customers`: existing customer references; API reads only synthetic
   codes and never selects personal details.

No tables, customer rows, or sample orders are created. AI checklists are
transient because the supplied schema has no AI-notes table. See
[`erd.md`](./erd.md) and [`sample-json.md`](./sample-json.md).

## API routes

1. `GET /api/orders?q=...` — list/search orders and independent summary counts.
2. `POST /api/orders` — validate and create an order.
3. `PATCH /api/orders/:id/status` — update an order's status.
4. `POST /api/orders/:id/ai-plan` — generate an AI checklist for the current
   session.
5. `GET /api/health` — operational/configuration check.

The rubric's 3–4 MVP endpoints are the first four; health is an operational
check.

## Explicitly out of scope

Payments, customer contact data, body measurements, inventory changes,
multi-tenant data administration, and claims of measured community impact are
not included. The MVP has sign-in but is restricted to synthetic-only test
records until its RLS policies and deployment are reviewed.
