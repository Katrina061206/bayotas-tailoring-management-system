# Entity relationship diagram

```mermaid
erDiagram
  CUSTOMERS ||--o{ TAILORING_ORDERS : places
  TAILORING_ORDERS ||--|{ ORDER_ITEMS : contains
  TAILORING_ORDERS ||--o{ ORDER_STATUS_HISTORY : tracks
  CUSTOMERS {
    uuid id PK
    uuid owner_id
    text customer_code
  }
  TAILORING_ORDERS {
    uuid id PK
    uuid owner_id
    uuid customer_id FK
    uuid measurement_set_id
    text order_number
    date order_date
    date expected_completion_date
    date actual_completion_date
    text order_status
    text special_instructions
    timestamptz created_at
    timestamptz updated_at
  }
  ORDER_ITEMS {
    uuid id PK
    uuid owner_id
    uuid order_id FK
    text garment_name
    text description
    integer quantity
    numeric unit_price
    numeric line_total
    timestamptz created_at
  }
  ORDER_STATUS_HISTORY {
    uuid id PK
    uuid owner_id
    uuid order_id FK
    text previous_status
    text new_status
    text remarks
    timestamptz changed_at
  }
```

The diagram reflects the supplied columns; verify exact composite foreign-key
definitions and RLS policies before deployment. Every API query is scoped to
the signed-in user's `owner_id`. The app does not create, alter, or seed tables.
