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

- Record garment/service, synthetic client code, due date, and order status.
- Search orders by order code, client code, or garment/service.
- Generate a short AI work-preparation checklist from garment type and due date.
- Show active, soon-due, and ready-for-collection counts.

The AI request is sent only by the Express server. Sign-in is provided by
Supabase Auth and an explicit server-side user UUID allowlist. Payments,
measurements, customer contact details, and inventory are outside this MVP.

## Technology

- React and Vite for the browser application
- Express and Node.js for the API
- Supabase PostgreSQL via the server-side Supabase data API; the pooler is used
  for the reviewed SQL migration
- OpenAI-compatible chat-completions API for the optional AI checklist
- Vercel for planned hosting
- GitHub for version control

## Project structure

```text
bayotas-tailoring-management-system/
├── api/
│   └── [...route].js
├── assets/
│   ├── css/style.css
│   ├── images/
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
│   ├── migrations/001_initial_schema.sql
│   ├── auth.js
│   ├── ai.js
│   ├── app.js
│   ├── ai.test.js
│   ├── database.js
│   ├── errors.js
│   ├── index.js
│   ├── migrate.js
│   ├── supabase.js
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

1. Copy `.env.example` to `.env`. Set the Supabase server variables and the
   `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` browser variables.
   `DATABASE_URL` is the Supabase **pooler** connection string used only by the
   migration runner. Keep `.env` private. Never put `SUPABASE_SECRET_KEY`,
   `DATABASE_URL`, or the AI key in a `VITE_` variable.
2. Disable public sign-ups in Supabase Auth. Create or invite the intended
   user, then set their Auth user UUID in `SUPABASE_ALLOWED_USER_IDS`. The app
   provides sign-in only; the server rejects users outside this allowlist.
3. Install the locked dependencies with `npm ci`.
4. Inspect the existing database and confirm that
   `public.bayotas_tsms_orders` and `public.bayotas_tsms_ai_notes` do not exist
   or contain data you need. Then apply the reviewed migration with
   `npm run db:migrate`. It creates only these prefixed tables and indexes; it
   does not seed records.
5. Start the API and frontend with `npm run dev`.
6. Open `http://localhost:5173` and sign in with the authorized Supabase user.

The server API listens on `http://localhost:3001`; Vite proxies `/api` requests
to it. The API verifies Supabase Auth access tokens against the configured JWKS
URL. Its server-only Supabase secret key is used for database access after JWT
verification and the user allowlist. `DATABASE_URL` is used only by the
migration runner. AI checklists remain unavailable until `OPENAI_API_KEY` is
configured on the server.

Run focused checks with `npm test` and create the production client bundle with
`npm run build`.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Report service and configuration status |
| `GET` | `/api/orders?q=...` | Search and list orders with summary counts |
| `POST` | `/api/orders` | Create an order |
| `PATCH` | `/api/orders/:id/status` | Update order status |
| `POST` | `/api/orders/:id/ai-plan` | Generate and save an AI checklist |

Example requests are in [`api.http`](./api.http). See
[`docs/sample-json.md`](./docs/sample-json.md) for request and response shapes.

## Supabase and data safety

The server verifies bearer tokens with the project's JWKS and validates request
bodies. The browser receives only the Supabase URL and publishable key. The
database connection string, Supabase secret key, and AI key remain server-side.
The migration enables row-level security and revokes direct `anon` and
`authenticated` table access; database requests go through the authenticated
server API. No existing database was inspected or changed as part of this work.
Review the migration against the actual Supabase schema before running it.

Do not use real customer information: the app only accepts synthetic codes
such as `CLIENT-001`, and does not store names, contact details, or body
measurements. If a Supabase secret key has been shared or committed, rotate it
before configuring the app.

## Deployment and status

`vercel.json` contains the build and API function configuration. Deployment is
not yet complete: it requires a Vercel project, the reviewed Supabase schema,
server environment variables (including the secret key), public Vite variables,
and a deployment check. No live URL or public repository is claimed here.

The application is in its initial capstone MVP phase. The draft plan, ERD,
sample JSON, and prompt log are in `docs/` and `PROMPT_LOG.md`. Instructor
approval and confirmation of the community problem are still needed before
presenting the plan as approved. Do not publish from a Git repository whose
root is above this project folder.
