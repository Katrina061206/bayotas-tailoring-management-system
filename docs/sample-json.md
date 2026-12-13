# Sample API JSON

All values below are illustrative and synthetic. They are documentation only
and are not inserted into the database.

All order routes require `Authorization: Bearer <Supabase Auth access token>`.
Only `GET /api/health` is public.

## Health — `GET /api/health`

```json
{
  "ok": true,
  "supabaseConfigured": true,
  "authConfigured": true,
  "aiConfigured": false
}
```

## Create an order — `POST /api/orders`

Request:

```json
{
  "customerCode": "CLIENT-001",
  "garmentType": "Dress",
  "dueDate": "2027-01-15"
}
```

Response (`201 Created`):

```json
{
  "data": {
    "id": "d56f0bd9-faa7-4b79-9bfd-7ace360cf261",
    "order_code": "BT-202701-A1B2C3D4",
    "customer_code": "CLIENT-001",
    "garment_type": "Dress",
    "due_date": "2027-01-15",
    "status": "received",
    "created_at": "2027-01-02T08:30:00.000Z"
  }
}
```

## Search orders — `GET /api/orders?q=CLIENT-001`

Response (`200 OK`):

```json
{
  "data": [
    {
      "id": "d56f0bd9-faa7-4b79-9bfd-7ace360cf261",
      "order_code": "BT-202701-A1B2C3D4",
      "customer_code": "CLIENT-001",
      "garment_type": "Dress",
      "due_date": "2027-01-15",
      "status": "received",
      "created_at": "2027-01-02T08:30:00.000Z",
      "latest_ai_checklist": null,
      "ai_note_created_at": null
    }
  ],
  "summary": {
    "active": 1,
    "due_soon": 0,
    "ready": 0
  }
}
```

## Update status — `PATCH /api/orders/:id/status`

Request:

```json
{
  "status": "in_progress"
}
```

Response (`200 OK`): `{ "data": { "...": "updated order fields" } }`

## Generate a work-preparation checklist — `POST /api/orders/:id/ai-plan`

Request body: `{}`. The API loads the garment type and due date from the
database, sends only those fields to the configured AI provider, and saves the
result in the related notes table.

Response (`201 Created`):

```json
{
  "data": {
    "id": "8ae7ca88-01c0-4c8a-9c55-50ed108952b4",
    "order_id": "d56f0bd9-faa7-4b79-9bfd-7ace360cf261",
    "checklist": [
      "Review the work request and confirm the garment category.",
      "Prepare the work area and required tools.",
      "Plan a fitting and quality-check point before the due date.",
      "Inspect the finished work and record the order status."
    ],
    "created_at": "2027-01-02T08:35:00.000Z"
  }
}
```

## Validation error

Request with a name in place of a synthetic client code:

```json
{
  "customerCode": "Maria Santos",
  "garmentType": "Dress",
  "dueDate": "2027-01-15"
}
```

Response (`400 Bad Request`):

```json
{
  "error": "Provide a valid synthetic client code, garment type, and due date."
}
```
