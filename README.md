# Bayotas Tailoring Shop Management System

## Project and community problem

**SDG 8 — Decent Work and Economic Growth.** This project is intended to help a
small local tailoring shop keep work orders and deadlines organized. The draft
problem statement is:

> For SDG 8, a small tailoring shop may struggle to track order status and due
> dates because work is coordinated through paper notes, messages, or memory.

Confirm the local problem and wording with the shop community and instructor
before presenting this as a verified community finding. The app uses synthetic
client codes and must not contain real personal data.

## MVP

- Record garment/service, synthetic client code, quantity, unit price, due date,
  and order status.
- Search orders by order code, client code, or garment/service.
- Generate a short AI work-preparation checklist from garment type and due date.
- Show active, soon-due, and ready-for-collection counts.

The AI request is sent only by the Express server. Sign-in is provided by
Supabase Auth and an explicit server-side user UUID allowlist. Payments,
measurements, customer contact details, and inventory are outside this MVP.

## Technology

- React and Vite for the browser application
- Express and Node.js for the API
- Supabase Auth and PostgREST with the signed-in user's access token and RLS
- OpenAI-compatible chat-completions API for the optional AI checklist
- Vercel for planned hosting
- GitHub for version control

The interface uses the supplied Bayotas Tailoring logo and the reference
palette: deep teal `#0E2931`, dark teal `#12484C`, turquoise `#2B7574`,
burgundy `#861211`, and warm gray `#E2E2E0`.

## Project structure

```text
bayotas-tailoring-management-system/
├── api/
│   └── [...route].js
├── assets/
│   ├── css/style.css
│   ├── images/bayotas-tailoring-logo.png
│   └── js/app.js
├── client/
│   ├── src/
│   │   ├── api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── supabase.js
│   └── vite.config.js
├── docs/
│   ├── erd.md
│   ├── plan.md
│   ├── sample-json.md
│   └── test-results.md
├── pages/
├── server/
│   ├── auth.js
│   ├── ai.js
│   ├── app.js
│   ├── ai.test.js
│   ├── errors.js
│   ├── index.js
│   ├── supabase.js
│   ├── supabase.test.js
│   ├── validation.js
│   ├── app.test.js
│   └── validation.test.js
├── .env.example
├── .gitignore
├── api.http
├── index.html
├── package.json
├── package-lock.json
├── PROMPT_LOG.md
└── vercel.json
```

## Run locally

Requirements: Node.js 20 or newer, npm, a Supabase project, and (only for AI
checklists) an OpenAI-compatible API key.

1. Copy `.env.example` to `.env`. Set `SUPABASE_URL`,
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_JWKS_URL`, and `SUPABASE_ALLOWED_USER_IDS`. The app uses the
   signed-in user's access token for database requests, so it does not need a
   Supabase secret/service-role key or a database connection string. Keep
   `OPENAI_API_KEY` server-only; never put it in a `VITE_` variable.
2. Disable public sign-ups in Supabase Auth. Create or invite the intended
   user, then set their Auth user UUID in `SUPABASE_ALLOWED_USER_IDS`. The app
   provides sign-in only; the server rejects users outside this allowlist.
3. Install the locked dependencies with `npm ci`.
4. Confirm the project's RLS policies permit the authorized user to read and
   write only rows with their `owner_id`. The app does not create or migrate
   tables.
5. Start the API and frontend with `npm run dev`.
6. Open `http://localhost:5173` and sign in with the authorized Supabase user.

The server API listens on `http://localhost:3001`; Vite proxies `/api` requests
to it. The API verifies Supabase Auth access tokens against the configured JWKS
URL and sends the verified user's token with the publishable key, so Supabase
RLS remains in force. AI checklists remain unavailable until `OPENAI_API_KEY`
is configured on the server.

Run focused checks with `npm test` and create the production client bundle with
`npm run build`.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Report service and configuration status |
| `GET` | `/api/orders?q=...` | Search and list orders with summary counts |
| `POST` | `/api/orders` | Create an order |
| `PATCH` | `/api/orders/:id/status` | Update order status |
| `POST` | `/api/orders/:id/ai-plan` | Generate a temporary AI checklist |

Example requests are in [`api.http`](./api.http). See
[`docs/sample-json.md`](./docs/sample-json.md) for request and response shapes.

## Supabase and data safety

The server verifies bearer tokens with the project's JWKS, validates request
bodies, scopes queries by the verified user's `owner_id`, and passes that
user's access token to Supabase so existing RLS policies apply. The browser
receives only the Supabase URL and publishable key. No database schema changes
or migrations are part of this integration.

The app maps orders to `tailoring_orders`, garment lines to `order_items`,
customers to `customers`, and status changes to `order_status_history`. It only
looks up synthetic customer codes and never selects customer names, phone
numbers, addresses, or notes. It will not create customer rows. Use a separate
test project or synthetic-only records; do not connect this capstone to
real-customer records. Generated AI checklists are returned to the signed-in
browser and are not persisted because the existing schema has no AI-notes table.

The UI currently assumes the database accepts order statuses `received`,
`in_progress`, `ready`, and `collected`. Verify these match the existing
status constraints before using status updates. Existing customer and order
rows must be synthetic test data before connecting this capstone.

## Deployment and status

`vercel.json` contains the build and API function configuration. Deployment is
not yet complete: it requires a Vercel project, the reviewed Supabase schema,
server environment variables, public Vite variables, verified RLS policies,
and a deployment check. No live URL or public repository is claimed here.

The application is in its initial capstone MVP phase. The draft plan, ERD,
sample JSON, and prompt log are in `docs/` and `PROMPT_LOG.md`. Instructor
approval and confirmation of the community problem are still needed before
presenting the plan as approved. Do not publish from a Git repository whose
root is above this project folder.
