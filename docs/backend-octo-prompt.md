# Task: replace Whop with Octo (octo.uz) for real-time minute packs

Repo: the TH-LABS API (NestJS + Prisma). AI-dubbing plans and token packs stay
on Lemon Squeezy — only the REALTIME wallet moves. Octo docs:
https://help.octo.uz/en/get-started.html

## What changes for the admin panel (already shipped in the panel)

- `CreditPack.whopPlanId` is gone. A REALTIME pack is sellable when it is
  `active` and has `priceCents > 0` in `UZS` or `USD`. Please make the API's
  `configured` say the same for REALTIME packs.
- `GET /v1/admin/billing/overview` replaces `whop` with (all optional):
  ```jsonc
  "octo": {
    "configured": true,          // OCTO_SHOP_ID and OCTO_SECRET are set
    "testMode": false,           // payments are created with "test": true
    "notifyUrl": "https://api.th-labs.uz/v1/octo/notify"
  }
  ```
- `AdminOrgOrder.whopPaymentId` → `octoPaymentUuid` (Octo's `octo_payment_UUID`).
- `POST/PATCH /v1/admin/billing/credit-packs` no longer take `whopPlanId`.

## Checkout (`POST https://secure.octo.uz/prepare_payment`, JSON)

Server-side only — `octo_secret` goes in the body, never to the browser.

```jsonc
{
  "octo_shop_id": 123, "octo_secret": "…",
  "shop_transaction_id": "<our Payment.id, unique>",
  "auto_capture": true,                     // one-stage: we never hold funds
  "test": <OCTO_TEST_MODE>,
  "init_time": "yyyy-MM-dd HH:mm:ss",       // Asia/Tashkent
  "user_data": { "user_id": "…", "phone": "…", "email": "…" },
  "total_sum": pack.priceCents / 100,
  "currency": "UZS" | "USD",
  "description": "TH-LABS realtime_10",
  "return_url": "https://th-labs.uz/realtime?payment=<Payment.id>",
  "notify_url": "<notifyUrl>",
  "language": "uz" | "ru" | "en",
  "ttl": 15
}
```
`error: 0` → store `data.octo_payment_UUID` on the Payment and redirect the
buyer to `data.octo_pay_url`. Non-zero → show `errMessage`.

## Crediting (`POST /v1/octo/notify`)

Octo POSTs `{ shop_transaction_id, octo_payment_UUID, status, signature,
hash_key, total_sum, currency, … }`.

1. **Do not trust the body.** The signature formula is
   `sha1(unique_key, uuid, status)` with an Octo-issued `unique_key`, but the
   docs do not give the concatenation — get it from Octo support. Until then,
   re-query status with `prepare_payment` sending only `octo_shop_id`,
   `octo_secret`, `shop_transaction_id`, and act on *that* status.
2. Credit seconds only on `succeeded`, idempotently (one Payment = one credit,
   keyed on `shop_transaction_id`). Also check `total_sum` and `currency`
   match the pack.
3. `canceled` → mark the Payment failed. Answer HTTP 200 quickly.

## Refunds (`POST https://secure.octo.uz/refund`)

`{ octo_shop_id, octo_secret, octo_payment_UUID, shop_refund_id, amount }` —
only for `succeeded`, minimum 1 USD equivalent. Debit the refunded seconds.

## Remove

`/v1/whop/webhook`, `WHOP_*` env vars, `whopPlanId` columns (migrate after
the old Whop payments are settled).

## Ask Octo support

Test card numbers; the exact notification signature algorithm and
`unique_key`; the HTTP response they expect from `notify_url` and their retry
policy; whether the status is spelled `wait_user_action` or
`waiting_user_action`.
