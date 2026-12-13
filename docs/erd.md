# Entity relationship diagram

```mermaid
erDiagram
  BAYOTAS_TSMS_ORDERS ||--o{ BAYOTAS_TSMS_AI_NOTES : has
  BAYOTAS_TSMS_ORDERS {
    uuid id PK
    text order_code UK
    text customer_code
    text garment_type
    date due_date
    text status
    timestamptz created_at
    timestamptz updated_at
  }
  BAYOTAS_TSMS_AI_NOTES {
    uuid id PK
    uuid order_id FK
    jsonb checklist
    text model
    timestamptz created_at
  }
```

`order_id` references `bayotas_tsms_orders.id` and cascades when an order is
deleted. The current UI does not delete orders. The migration creates two new,
prefixed tables only; inspect the existing Supabase schema before applying it.
It enables row-level security and revokes direct `anon` and `authenticated`
table privileges. The authenticated server API uses its server-only Supabase
secret key after verifying the user's JWT.
