# 12 — Bangladesh Courier Merchant APIs (engineering spec)

Researched 2026-12-11. This doc builds on [07-bangladesh-market.md](07-bangladesh-market.md) §3.1 and §3.2 and goes down to field level.

**Confidence tags**
- **[Official]**: the courier's own docs, or a repo/plugin published by the courier.
- **[Mirror]**: a verbatim copy of the courier's login-gated docs, committed to a third-party repo.
- **[SDK]**: inferred from the source code of a maintained community SDK.
- **[Unverified]**: sources conflict, or only one weak source exists. Test in sandbox before relying on it.

Most courier docs sit behind a merchant login or Cloudflare: redx.com.bd returned "Sorry, you have been blocked" to our fetch. That is why some sections rely on mirrors and SDKs.

## 0. Summary

| Courier | Public API | Auth | Sandbox | Webhook auth | Cancel via API |
|---|---|---|---|---|---|
| Steadfast | Yes; keys from merchant panel | `Api-Key` + `Secret-Key` headers | None published | `Authorization: Bearer <token you chose>` | No (return request only) |
| Pathao | Yes ("Aladdin") | OAuth2 password grant, then Bearer JWT | Yes, with public credentials | `X-PATHAO-Signature` = your secret (plain), plus a handshake response header | Unverified |
| RedX | Yes (OpenAPI v1.0.0-beta) | `API-ACCESS-TOKEN: Bearer <jwt>` | Yes, with public token | Token in callback URL query string | Yes (`PATCH /parcels`) |
| CarryBee | API exists, docs not public | `Client-ID`, `Client-Secret`, `Client-Context` headers | Yes (URL unverified) | `X-BEE-Signature` HMAC-SHA256, plus a handshake | Yes [SDK] |
| Paperfly | On request only | Basic auth + `paperflykey` [SDK] | ? | ? | [SDK] |
| BDCourier (fraud) | Yes | `Authorization: Bearer <key>` | — | — | — |

---

## 1. Steadfast (Packzy)

**Sources**
- Official Postman collection: https://documenter.getpostman.com/view/26211192/2sAYJ1mhpk (raw JSON from `https://documenter.gw.postman.com/api/collections/26211192/2sAYJ1mhpk`).
- Official Laravel package from the `steadfast-it` GitHub org, README updated 2026-11-28: https://github.com/steadfast-it/SteadFast-Laravel-Package.
- Community TypeScript SDK (webhook types): https://github.com/shahria7k/steadfast-courier/blob/main/src/types/webhook.ts.

**Basics** [Official]
- Base URL (prod): `https://portal.packzy.com/api/v1`. No sandbox is published.
- Headers on every call: `Api-Key: <key>`, `Secret-Key: <secret>`, `Content-Type: application/json`.
- `GET /ping` needs no credentials and returns `{"status":200,"message":"pong"}`. Use it for health checks.
- Limits: 1,000 requests/min in general and 6,000/min for booking. Status answers are cached for 60 s.
- **Ten 401s in 5 minutes lock the key out with a 429 for 60 minutes**, including requests with the correct keys. Never retry a 401.

### 1.1 Endpoints [Official]

| Method | Path | Notes |
|---|---|---|
| POST | `/create_order` | Single order |
| POST | `/create_order/bulk-order` | JSON array body, max 500 orders. Per-item `status: success|error` inside an HTTP 200 |
| POST | `/create_order/bulk-order/extended` | Same as bulk, but returns readable error messages |
| GET | `/status_by_cid/{consignment_id}` | `{"status":200,"delivery_status":"partial_delivered"}` |
| GET | `/status_by_invoice/{invoice}` | Same shape. Not in the Postman collection but served |
| GET | `/status_by_trackingcode/{tracking_code}` | Same shape. Not in the Postman collection but served |
| GET | `/status_with_return_status_by_cid/{id}` | Adds return-leg statuses (§1.4) |
| GET | `/trackings_by_invoice/{invoice}` | `{"status":200,"tracking":[{id, consignment_id, text, tracking_type, status, ...}]}` |
| GET | `/get_balance` | `{"status":200,"current_balance":4820}` (can be negative) |
| POST | `/create_return_request` | `{consignment_id | invoice | tracking_code, reason?}` → 201 `{id, user_id, consignment_id, consignment:{...}, reason, status, ...}` |
| GET | `/get_return_requests`, `/get_return_request/{id}` | Paginated 10 per page; `meta.last_page` |
| POST | `/create_pickup_request` | `{address_id, police_station_id, address, contact_number, note, estim_qty}` |
| GET | `/payments`, `/payments/{payment_id}` | Payouts |
| GET | `/police_stations` | Districts and their police stations |
| GET | `/parcel_states`, `/parcel_states/{state}`, `/stats` | Dashboard counters |
| GET | `/fraud_check/score/{phone}` | Fraud score (§1.6) |
| GET | `/fraud_check/{phone}` | **Retired 2026-09-27.** Still answers, but every count is 0 |

**Cancel:** there is no cancel endpoint. Use `create_return_request`, or cancel in the panel.

### 1.2 `POST /create_order` [Official]

| Field | Type | Req | Notes |
|---|---|---|---|
| `invoice` | string | Y | Unique per merchant. Truncated at 100 chars. A duplicate is refused, which makes retries safe |
| `recipient_name` | string | Y | Max 100 |
| `recipient_phone` | string | Y | 11-digit BD number; the sample uses `+880…` |
| `recipient_address` | string | Y | Max 250 per the SDK; the server truncates at 490 |
| `cod_amount` | number | Y | BDT, ≥ 0 |
| `alternative_phone`, `recipient_email`, `item_description`, `note` | string | N | |
| `total_lot` | number | N | [SDK] |
| `delivery_type` | number | N | [SDK] 0 = home delivery, 1 = point/hub pickup |

The server replaces `{ } ; < > $` with spaces.

Response 200:

```json
{"status":200,"message":"Consignment has been created successfully.",
 "consignment":{"consignment_id":131822154,"invoice":"INV-1001","tracking_code":"7DB724A65D4",
  "recipient_name":"...","recipient_phone":"...","recipient_address":"...","cod_amount":3010,
  "status":"in_review","note":"...","created_at":"2026-03-21T07:05:31.000000Z","updated_at":"..."}}
```

### 1.3 Errors [Official]

The error body is JSON and is usually HTTP 4xx with `{"status":<code>,"message":"..."}`. Validation errors are 422 with `errors: {field: [msg]}`.

| Code | Meaning |
|---|---|
| 400 | Malformed bulk payload |
| 401 | Bad keys, or the parcel belongs to another profile |
| 403 | Inactive account or KYC pending |
| 422 | Field error |
| 429 | Rate limit or lockout |
| 500 | Server error. Retry with the same invoice; on timeout, check `status_by_invoice` first |

Bulk errors come per item, for example `"error":"[\"RECEIVER_PHONE_IS_REQUIRED\"]"`.

### 1.4 `delivery_status` values [Official]

| Value | Bucket |
|---|---|
| `in_review`, `pending`, `hold`, `unknown`, `exceptional` | In progress (`unknown` and `exceptional` need support) |
| `delivered_approval_pending`, `partial_delivered_approval_pending`, `cancelled_approval_pending`, `unknown_approval_pending` | Rider reported the outcome; awaiting admin approval. Do not settle on these |
| `delivered`, `partial_delivered`, `cancelled` | Final; balance updated |
| Return leg, from `status_with_return_status_by_cid` only: `cancelled_return_proccessing`, `cancelled_return_rider_assigned`, `cancelled_return_received`, `partial_delivered_return_proccessing`, `partial_delivered_return_rider_assigned`, `partial_delivered_return_received` | "proccessing" is spelled this way by the API |

### 1.5 Webhook

Setup [Official]: you register a callback URL and a Bearer token of your choosing in the merchant panel. Steadfast sends `POST` with `Authorization: Bearer <token>` and JSON. It may send duplicates, so be idempotent on `consignment_id` + `updated_at`. Reply quickly with `{"status":"success","message":"..."}`. Steadfast also calls the webhook for return-list acceptance and payouts; those payload shapes are undocumented.

Payload. The official package validates `consignment_id, invoice, status, cod_amount, updated_at`. The SDK documents the full shape [SDK]:

```json
// Field names and types come from the SDK; the values are illustrative only.
// notification_type = "delivery_status"
{"notification_type":"delivery_status","consignment_id":12345,"invoice":"INV-1001",
 "cod_amount":1500.00,"status":"delivered","delivery_charge":100.00,
 "tracking_message":"Your package has been delivered successfully.","updated_at":"2025-03-02 12:45:30"}
// notification_type = "tracking_update"
{"notification_type":"tracking_update","consignment_id":12345,"invoice":"INV-1001",
 "tracking_message":"Package arrived at the sorting center.","updated_at":"2025-03-02 13:15:00"}
```

The webhook `status` values in the SDK are `pending`, `delivered`, `partial_delivered`, `cancelled` and `unknown`. Treat the full §1.4 list as possible. The `notification_type` field and its two values are **[SDK]**: they are not in the Postman collection.

### 1.6 Fraud score `GET /fraud_check/score/{phone}` [Official]

Example response:

```json
{"status":200,"phone":"01309055966","score":null,"level":null,"reasons":[],"scoring_disabled":true,
 "doubtful_reports":false,"total_reports":0,"delivery_ratio":50,"cancellation_ratio":50,"return_ratio":50,
 "volume_band":"low","volume_range":"2","delivered_count":null,"cancelled_count":null,"fraud_categories":[]}
```

Lookups have a separate quota, observed at 18 per account. Past it the API returns 429 `{"error":"Rate limit exceeded. You have reached your maximum allowed searches.","limit":18,"current":18}`. Cache results per phone number.

The legacy endpoint shape was `{total_parcels,total_delivered,total_cancelled,total_fraud_reports:[]}`, and it now returns zeros.

---

## 2. Pathao Courier (Aladdin API)

**Sources**
- Official WooCommerce plugin from the `pathao-eng` org: https://github.com/pathao-eng/courier-woocommerce-plugin (`pathao-bridge.php`, `plugin-api.php`).
- Copy of the merchant-panel webhook page: https://github.com/shahria7k/pathao-courier/blob/main/pathaowebhook.md [Mirror].
- SDK updated 2026-12-09: https://github.com/Sifat07/pathao-merchant-sdk (`src/pathao-api.ts`, `src/types.ts`).
- Older SDKs: https://github.com/codeboxrcodehub/pathao-courier, https://github.com/enuenan/pathao-courier.
- Official docs are login-gated: https://merchant.pathao.com/courier/developer-api.

**Basics**
- Base URL (prod): `https://api-hermes.pathao.com`. Sandbox: `https://courier-api-sandbox.pathao.com` [Official plugin].
- Every path starts with `/aladdin/api/v1`.
- Public sandbox credentials, published by Pathao and repeated by SDKs [SDK]: `client_id=7N1aMJQbWm`, `client_secret=wRcaibZkUdSNz2EI9ZyuXLlNrnAv0TdPUPXMnD39`, `username=test@pathao.com`, `password=lovePathao`.
- Request headers: `Authorization: Bearer <access_token>`, `Content-Type: application/json`, `Accept: application/json`.
- Rate limit: about 60 requests per rolling 60 s, measured, with no `Retry-After` header [SDK].

### 2.1 Auth `POST /aladdin/api/v1/issue-token` [SDK; consistent across 3 SDKs]

Request:

```json
{"client_id":"...","client_secret":"...","username":"merchant@email","password":"...","grant_type":"password"}
{"client_id":"...","client_secret":"...","refresh_token":"...","grant_type":"refresh_token"}
```

Response: `{"token_type":"Bearer","expires_in":432000,"access_token":"eyJ...","refresh_token":"def..."}`.

The token lasts 5 days (432000 s, as in the docs sample). Store tokens per tenant and refresh before expiry.

**Newer flow [Official plugin, Unverified for third parties]:** the official plugin uses `POST /aladdin/api/v1/external/login` with only `{client_id, client_secret}`. It also uses `GET /aladdin/api/v1/user/short-info`.

### 2.2 Endpoints

| Method | Path | Body / notes | Src |
|---|---|---|---|
| POST | `/stores` | `{name 3-50, contact_name 3-50, contact_number 11, secondary_contact?, otp_number?, address 15-120, city_id, zone_id, area_id}`. Needs about 1 h of Pathao approval | SDK |
| GET | `/stores?page=N` | `data.data[]: {store_id, store_name, store_address, is_active 0|1, city_id, zone_id, hub_id, is_default_store, is_default_return_store}` plus Laravel pagination fields | Official plugin + SDK |
| GET | `/countries/1/city-list` | `data.data[]: {city_id, city_name}`. One SDK uses `/city-list` | Official plugin |
| GET | `/cities/{city_id}/zone-list` | `data.data[]: {zone_id, zone_name}` | Official plugin |
| GET | `/zones/{zone_id}/area-list` | `data.data[]: {area_id, area_name, home_delivery_available, pickup_available}`. Names may need trimming | Official plugin |
| POST | `/merchant/price-plan` | `{store_id, item_type, delivery_type, item_weight, recipient_city, recipient_zone}` → `data:{price, discount, promo_discount, plan_id, cod_enabled, cod_percentage, additional_charge, final_price}` | SDK |
| POST | `/orders` | See §2.3 | Official plugin + SDK |
| POST | `/orders/bulk` | `{"orders":[...]}` → HTTP 202 `{"type":"success","code":202,"message":"...","data":true}`. Asynchronous, so no consignment IDs come back | Official plugin + SDK |
| GET | `/orders/{consignment_id}/info` | → `data:{consignment_id, merchant_order_id, order_status, order_status_slug, updated_at "YYYY-MM-DD HH:MM:SS", invoice_id}`. Orders can be found for about 90 days | SDK |
| POST | `/orders/{consignment_id}/cancel` | Cancel | **[Unverified]**, codeboxr only |
| POST | `/user/success` `{phone}` | Customer success rate | **[Unverified]**, codeboxr only |

### 2.3 `POST /aladdin/api/v1/orders` [SDK, field names match the official plugin]

| Field | Type | Req | Notes |
|---|---|---|---|
| `store_id` | int | Y | |
| `merchant_order_id` | string | N | Your order ID |
| `recipient_name` | string | Y | 3–100 chars |
| `recipient_phone` | string | Y | 11 digits, `01XXXXXXXXX` |
| `recipient_secondary_phone` | string | N | |
| `recipient_address` | string | Y | 10–220 chars |
| `recipient_city`, `recipient_zone`, `recipient_area` | int | N | Pathao auto-detects them from the address if omitted |
| `delivery_type` | int | Y | `48` = Normal, `12` = On-demand |
| `item_type` | int | Y | `1` = Document, `2` = Parcel |
| `special_instruction` | string | N | |
| `item_quantity` | int | Y | |
| `item_weight` | number | Y | kg, 0.5–10 |
| `amount_to_collect` | int | Y | COD amount; 0 if prepaid |
| `item_description` | string | N | |

Response:

```json
{"type":"success","code":200,"message":"Order Created Successfully",
 "data":{"consignment_id":"DL121224VS8TTJ","merchant_order_id":"TS-123","order_status":"Pending","delivery_fee":83.46}}
```

**Errors** [SDK]: `{"message":"...","type":"error","code":422,"errors":{"field":["msg"]}}`.

| Code | Meaning |
|---|---|
| 401 | Token problem |
| 402 / 403 | Unpaid dues block new orders |
| 422 | Validation error |
| 429 | Rate limit |

Never auto-retry a create: a 504 can hide an order that was in fact booked.

### 2.4 Order status values [Official plugin `$orderEventsStatusMap`]

`Pending`, `Order_Created`, `Order_Updated`, `Pickup_Requested`, `Assigned_for_Pickup`, `Picked`, `Pickup_Failed`, `Pickup_Cancelled`, `At_the_Sorting_HUB`, `In_Transit`, `Received_at_Last_Mile_HUB`, `Assigned_for_Delivery`, `Delivered`, `Partial_Delivery`, `Return`, `Delivery_Failed`, `On_Hold`, `paid_return`, `exchange`, `Payment_Invoice`.

The `/info` endpoint's `order_status_slug` is a display label, for example `"In Transit"`, so its spelling differs from the list above [SDK]. Normalise both case-insensitively.

### 2.5 Webhook [Mirror of the merchant panel + Official plugin]

You set a Callback URL and a Secret in the panel. Requirements:
- The URL is reachable within 3 redirects.
- Valid TLS.
- It responds within 10 s.

Request headers: `X-PATHAO-Signature: <your secret>` (a plain shared secret, **not HMAC**; the official plugin does `===`) and `Content-Type: application/json`.

**Handshake:** your endpoint must return the response header `X-Pathao-Merchant-Webhook-Integration-Secret: f3992ecc-59da-4cbe-a049-a13da2018d51`. This value is the same for every merchant. The official plugin sends it on every response with **HTTP 202**. The test call body is `{"event":"webhook_integration"}`.

Payload, common fields: `consignment_id`, `merchant_order_id`, `updated_at` ("YYYY-MM-DD HH:MM:SS", BD time), `timestamp` (ISO 8601 UTC), `store_id`, `event`. Example:

```json
{"consignment_id":"DL121224VS8TTJ","merchant_order_id":"TS-123","updated_at":"2024-12-27 23:53:23",
 "timestamp":"2024-12-27T17:53:23+00:00","store_id":130820,"event":"order.delivered","collected_amount":60}
```

| `event` | Extra fields |
|---|---|
| `order.created`, `order.updated`, `order.pickup-requested` | `delivery_fee` |
| `order.assigned-for-pickup`, `order.picked`, `order.pickup-failed`, `order.pickup-cancelled`, `order.at-the-sorting-hub`, `order.in-transit`, `order.received-at-last-mile-hub`, `order.assigned-for-delivery` | — |
| `order.delivered` | `collected_amount` |
| `order.partial-delivery`, `order.paid-return`, `order.exchanged` | `collected_amount`, `reason?` |
| `order.returned`, `order.delivery-failed`, `order.on-hold` | `reason?` |
| `order.paid` | `invoice_id` |
| `order.return-id-created`, `order.return-in-transit`, `order.returned-to-merchant` [SDK] | `return_consignment_id`, `return_type`, `collected_amount` |
| `store.created`, `store.updated` | `store_id`, `store_name`, `store_address`, `is_active` (no `consignment_id`) |

Because the secret is a shared plain value, treat the webhook as a signal: re-fetch `/orders/{id}/info` before changing money state.

---

## 3. RedX (ShopUp OpenAPI)

**Sources**
- Copy of the merchant-panel "OpenAPI Documentation" page: https://github.com/rzzisan/bsol/blob/main/redx_api_doc.md [Mirror]. The original, https://redx.com.bd/developer-api/, is Cloudflare-blocked for bots.
- Cross-checked against https://github.com/codeboxrcodehub/redx-courier and https://github.com/rafidahmed870/courier-hub/blob/main/src/providers/redx.ts.

**Basics** [Mirror]
- Prod: `https://openapi.redx.com.bd/v1.0.0-beta`. Sandbox: `https://sandbox.redx.com.bd/v1.0.0-beta`.
- Header: `API-ACCESS-TOKEN: Bearer <jwt>`. Add `Content-Type: application/json` on POST and PATCH.
- The production token is issued in the merchant panel.
- The public sandbox token is printed on the docs page: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwiaWF0IjoxNzM1NTMxNjU2LCJpc3MiOiJ0OTlnbEVnZTBUTm5MYTNvalh6MG9VaGxtNEVoamNFMyIsInNob3BfaWQiOjEsInVzZXJfaWQiOjZ9.zpKfyHK6zPBVaTrYevnCqnUA-e2jFKQJ7lK-z4aOx2g`.
- One SDK sends the token without `Bearer ` and reportedly works. **[Unverified]**: send `Bearer`.

### 3.1 Endpoints [Mirror]

| Method | Path | Request | Response |
|---|---|---|---|
| POST | `/parcel` | See §3.2 | `{"tracking_id":"20A312THJDJ8"}` |
| GET | `/parcel/info/{tracking_id}` | — | `{"parcel":{tracking_id, customer_address, delivery_area, delivery_area_id, charge, customer_name, customer_phone, cash_collection_amount, parcel_weight (g), merchant_invoice_id, status, instruction, created_at, delivery_type, value, pickup_location:{id,name,address,area_name,area_id}}}` |
| GET | `/parcel/track/{tracking_id}` | — | `{"tracking":[{"message_en","message_bn","time" (ISO)}]}` |
| PATCH | `/parcels` | `{"entity_type":"parcel-tracking-id","entity_id":"<tracking_id>","update_details":{"property_name":"status","new_value":"cancelled","reason":"..."}}` | `{"success":true,"message":"Request Accepted"}`. This is the **cancel** call; `property_name` can also be e.g. `delivery_address` |
| GET | `/areas`, `/areas?post_code=1206`, `/areas?district_name=Dhaka` | — | `{"areas":[{id, name, post_code, division_name, zone_id}]}` |
| POST | `/pickup/store` | `{name, phone, address, area_id:int}` | `{id, name, address, area_name, area_id, phone}` |
| GET | `/pickup/stores` | — | `{"pickup_stores":[{id, name, address, area_name, area_id, phone, created_at}]}` |
| GET | `/pickup/store/info/{id}` | — | `{"pickup_store":{...}}` |
| GET | `/charge/charge_calculator?delivery_area_id=&pickup_area_id=&cash_collection_amount=&weight=` | weight in grams | `{"deliveryCharge":60,"codCharge":0}` |

### 3.2 `POST /parcel` fields [Mirror]

| Field | Type | Req | Notes |
|---|---|---|---|
| `customer_name` | string | Y | |
| `customer_phone` | string | Y | |
| `delivery_area` | string | Y | Area name from `/areas` |
| `delivery_area_id` | int | Y | Area id from `/areas` |
| `customer_address` | string | Y | |
| `cash_collection_amount` | string | Y | |
| `parcel_weight` | number/string | Y | Grams |
| `value` | number/string | Y | Declared value, used for compensation |
| `merchant_invoice_id` | string | N | |
| `instruction` | string | N | |
| `type` | string | N | Reverse shipments |
| `is_closed_box` | bool/string | N | |
| `pickup_store_id` | int | N | |
| `parcel_details_json` | array | N | `[{name, category, value:int}]` |

### 3.3 Statuses and webhook [Mirror]

`parcel.status` seen in the info response: `pickup-pending`. The full list for the info endpoint is not documented, so **[Unverified]** beyond the webhook values below.

Webhook setup: register a callback URL in the panel. There is **no signature header**. RedX says to put credentials in the query string, e.g. `https://api.example.com/webhooks/redx?token=<random>`.

RedX sends `POST` with `Content-Type: application/json`:

```json
{"tracking_number":"<REDX_TRACKING_ID>","timestamp":"<TIMESTAMP>","status":"<STATUS>",
 "message_en":"...","message_bn":"...","invoice_number":"<merchant_invoice_id>","delivery_type":"regular"}
```

| `status` | Meaning |
|---|---|
| `ready-for-delivery` | Parcel received from the merchant |
| `delivery-in-progress` | Dispatched to a rider |
| `delivered` | Delivered |
| `agent-hold` | On hold with the agent |
| `agent-returning` | Return in progress |
| `returned` | Returned |
| `agent-area-change` | Area change in progress |

`delivery_type` values: `regular`, `reverse`, `exchange-delivery`, `exchange-return`, `partial-delivery`, `partial-return`.

The error body shape is undocumented **[Unverified]**; treat any non-2xx response as `{message}` text.

---

## 4. CarryBee

**Verdict:** a merchant API (v2) exists and is used by plugins, but **CarryBee publishes no public documentation**.
- `developers.carrybee.com` (the production API host) returned HTTP 400 to a plain GET.
- Web searches found no docs page.
- The WordPress plugin FAQ says to get credentials "from the CarryBee merchant panel or CarryBee support".

**Sources**
- WordPress plugin, v1.1.0, updated 2026-12-06: https://wordpress.org/plugins/carrybee/ and its source at https://github.com/WPPlugins/carrybee (`includes/constants.php`, `class-api-endpoints.php`, `class-api.php`, `class-plugin.php`). The wordpress.org contributor is `mahfuz489`. The readme lists "Contributors: carrybee", but whether CarryBee itself publishes the plugin is **[Unverified]**.
- SDKs: https://github.com/rafidahmed870/courier-hub (`src/providers/carrybee.ts`) and https://github.com/rajibbinalam/carrybee-laravel ("Developers' API v2.0").

**Basics** [SDK, 3 sources agree]
- Prod: `https://developers.carrybee.com`.
- Sandbox: `https://sandbox.carrybee.com` (WP plugin, Dec 2026) **or** `https://stage-sandbox.carrybee.com` (Laravel package, Jan 2026). This is **[Unverified]**; ask CarryBee.
- Headers: `Client-ID`, `Client-Secret`, `Client-Context`, `Content-Type: application/json`.
- Response envelope: `{"error":false,"message":"...","data":{...}}`. Some endpoints return `{"success":true,"data":...}` (the plugin handles both).

### 4.1 Endpoints [SDK]

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v2/stores` | `data.stores[]: {id, name, contact_person_name, contact_person_number, address, city_id, zone_id, area_id, is_active, is_approved, is_default_pickup_store, is_default_return_store, pending_count}` |
| POST | `/api/v2/stores` | `{name, contact_person_name, contact_person_number, contact_person_secondary_number?, address, city_id, zone_id, area_id, lat?, lng?}` |
| GET | `/api/v2/cities` | `data.cities[]: {id, name}` |
| GET | `/api/v2/cities/{city_id}/zones` | `data.zones[]` |
| GET | `/api/v2/cities/{city_id}/zones/{zone_id}/areas` | `data.areas[]` |
| GET | `/api/v2/area-suggestion?search=` | `[{city_id, city_name, zone_id, zone_name, area_id, area_name}]` |
| POST | `/api/v2/address-details` | `{query}` → `{city_id, zone_id}`. Also `/api/v2/address-details-bulk` |
| POST | `/api/v2/orders` | See §4.2 |
| POST | `/api/v2/orders-bulk` | Array of orders → `{"error":false,"message":"...","data":null}` (queued) |
| GET | `/api/v2/orders/{consignment_id}/details` | `data:{transfer_status, store_id, consignment_id, merchant_order_id, recipient_*, collectable_amount, collected_amount, cod_fee, delivery_fee, attempt, reason, invoice_id, payment_status, updated_at}` |
| GET | `/api/merchants/v1/orders/{consignment_id}/info` | Alternative status call used by the WP plugin |
| POST | `/api/v2/orders/{consignment_id}/cancel` | `{"cancellation_reason":"..."}` → `{error:false,message,data:null}`. Courier-hub only, **[Unverified]** |
| POST | `/api/v2/orders/reverse-pickup`, `/api/v2/orders/{id}/reverse-pickup`, `/api/v2/orders/{id}/exchange` | Returns and exchanges [SDK] |
| POST | `/api/v2/order-print-pod` | Label PDF [SDK] |

### 4.2 `POST /api/v2/orders` [SDK]

| Field | Type | Req | Notes |
|---|---|---|---|
| `store_id` | string | Y | |
| `delivery_type` | int | Y | **[Unverified]** values: the WP plugin sends `1`, courier-hub sends `48` |
| `product_type` | int | Y | `1` = Document, `2` = Parcel, `3` = Book |
| `recipient_phone` | string | Y | |
| `recipient_name` | string | Y | |
| `recipient_address` | string | Y | |
| `item_weight` | int | Y | **Grams** |
| `item_quantity` | int | N | |
| `collectable_amount` | int | N | COD |
| `merchant_order_id` | string | N | |
| `recipient_secondary_phone` | string | N | The WP plugin spells it `recipient_secendary_phone`. **[Unverified]** which spelling the API accepts |
| `city_id`, `zone_id`, `area_id` | int | N | Omit to let CarryBee parse the address |
| `special_instruction` | string | N | |
| `product_description` | string | N | |
| `is_closed_box` | bool | N | |
| `is_exchange` | bool | N | |

Response: `data.order: {consignment_id, store_id, merchant_order_id, collectable_amount, cod_fee, delivery_fee}`.

### 4.3 Webhook [SDK: WP plugin source]

**Handshake:** CarryBee POSTs `{"event":"webhook.integration"}`. Your endpoint must answer **HTTP 202** with the header `X-CB-Webhook-Integration-Header: 40489fe0-9386-4fc9-8e92-2b2fcb9d451c`.

**Auth:** `X-BEE-Signature: sha256=<hex HMAC-SHA256(secret, X-BEE-Timestamp + "." + rawBody)>` together with `X-BEE-Timestamp`. Reject requests older than 5 min. A legacy mode sends the plain secret in `X-BEE-Signature`.

Payload fields: `event`, `timestamp`, `consignment_id`, `merchant_order_id`, `courier_status`, `invoice_id`, `store_id`, `reason`, `attempt`, `collectable_amount`, `collected_amount`, `cod_fee`, `delivery_fee`. A legacy payload uses `order_status` / `order_status_slug`.

Events:
- Pickup: `order.created`, `order.updated`, `order.pickup-requested`, `order.assigned-for-pickup`, `order.picked`, `order.pickup-failed`, `order.pickup-cancelled`.
- Hub and transit: `order.at-the-sorting-hub`, `order.on-the-way-to-central-warehouse`, `order.at-central-warehouse`, `order.in-transit`, `order.received-at-last-mile-hub`.
- Delivery: `order.assigned-for-delivery`, `order.delivery-on-hold`, `order.delivered`, `order.partial-delivery`, `order.delivery-failed`.
- Returns, exchange, payment: `order.returned`, `order.paid-return`, `order.exchange`, `order.paid`, `order.returned-at-sorting`, `order.returned-in-transit`, `order.returned-to-merchant`.

---

## 5. Paperfly (brief)

There is no public documentation. Paperfly shares its API docs with merchants on request; 07 §3.1 reached the same conclusion, and web searches found nothing.

Courier-hub's provider gives a hint [SDK, single source, **Unverified**] (https://github.com/rafidahmed870/courier-hub/blob/main/src/providers/paperfly.ts):
- Base `https://api.paperfly.com.bd`.
- Headers: `Authorization: Basic base64(user:pass)` and `paperflykey: <key>`.
- Endpoints: `POST /merchant/api/service/new_order_v2.php`, `POST /API-Order-Tracking`, `POST /api/v1/cancel-order`.

No webhook is known. Defer Paperfly until a merchant provides the docs.

---

## 6. BDCourier fraud-check API (api.bdcourier.com)

**Sources**
- Two independent copies of the logged-in docs page: https://github.com/mehedijaman/shopnow/blob/main/docs/bdcourier-api.md and https://github.com/Shakhwat-93/mangogardenbd/blob/main/qurier.md [Mirror].
- BDCourier's own WordPress plugin "BD Courier Order Ratio Checker", by contributor synthiasoft, donate link bdcourier.com. Source: https://github.com/WordPressBugBounty/plugins-bd-courier-order-ratio-checker (`lib/class.CourierAPI.php`, `lib/class.CourierSettings.php`); listing: https://wordpress.org/plugins/bd-courier-order-ratio-checker/.

**Basics**
- Base `https://api.bdcourier.com`.
- Headers: `Authorization: Bearer <API_KEY>` and `Content-Type: application/json`.
- The API key comes with free registration on bdcourier.com.
- The docs list four endpoints: Courier Check, Courier Check (Legacy), Check Connection, My Plan.

### 6.1 `POST /courier-check` body `{"phone":"017XXXXXXXX"}` [Mirror]

The docs say it "automatically uses the free or paid plan based on your subscription".

```json
{"status":"success",
 "data":{
   "pathao":   {"name":"Pathao","logo":"https://api.bdcourier.com/c-logo/pathao-logo.png","total_parcel":150,"success_parcel":120,"cancelled_parcel":30,"success_ratio":80},
   "steadfast":{"name":"SteadFast","logo":"...","total_parcel":200,"success_parcel":175,"cancelled_parcel":25,"success_ratio":87.5},
   "parceldex":{...}, "redx":{...}, "paperfly":{...}, "carrybee":{...},
   "summary":  {"total_parcel":620,"success_parcel":530,"cancelled_parcel":90,"success_ratio":85.48}},
 "reports":[{"id":"abc123","name":"John Doe","details":"Fraud reported by merchant",
             "created_at":"2024-01-01T00:00:00.000000Z","courierLogo":"...","courierName":"SteadFast"}]}
```

- Courier keys vary over time; one copy also lists `courierfast`. Iterate over the keys of `data` and treat `summary` as special.
- `success_ratio` is a percentage from 0 to 100, with up to 2 decimals.
- **`reports` position:** one mirror shows it at the top level and the other inside `data`. BDCourier's own plugin reads `$body['reports']` (top level). Read both.
- The error shape is not shown in either mirror **[Unverified]**. The plugin treats a missing `data` as failure and reads `message`.

### 6.2 Other endpoints

**`GET /check-connection`** returns connection and auth status. The path is confirmed by several integrations, e.g. https://github.com/ShahNabil1/Upohar-Kabbo/blob/main/src/lib/courier.server.ts. The response shape is **[Unverified]**.

**`GET /my-plan`** [BDCourier plugin source] returns:

```json
{"data":{"has_subscription":bool,"plan_name":"Free","plan_type":"free|paid","status":"active|inactive",
 "next_due_date":"...","api_calls":0,"paid_calls":0,"call_limit":0,"paid_limit":0,
 "remaining_free_calls":0,"remaining_paid_calls":0}}
```

**Quota and pricing:** there is a free tier with a `call_limit` and paid plans with a `paid_limit`. The actual BDT prices and limits are **not public** (bdcourier.com/pricing rendered no content) **[Unverified]**. Read `/my-plan` at runtime and surface the remaining calls in the admin console.

---

## 7. Implementation notes [Analysis]

1. **Unified status enum.** Map each courier's values into `created → pickup_pending → picked_up → in_transit → out_for_delivery → delivered | partial | on_hold | failed_attempt → returning → returned | cancelled`, and keep `raw_status`.
   - Steadfast `*_approval_pending` maps to "outcome reported" and must not trigger settlement.
2. **Webhook receivers**, one route per courier and tenant, e.g. `/webhooks/courier/{courier}/{tenantToken}`:
   - Steadfast: check the Bearer token.
   - Pathao: check `X-PATHAO-Signature` and always return the `X-Pathao-Merchant-Webhook-Integration-Secret` header with a 202.
   - RedX: check the `?token=` query value.
   - CarryBee: check the HMAC and answer the handshake with a 202.
   - All couriers: dedupe on `(courier, consignment_id, status, timestamp)` and re-fetch status before any money-state change.
3. **Idempotent create.** Never auto-retry a create call on a 5xx or timeout. Look the order up first, by invoice (Steadfast), `merchant_order_id` (Pathao/CarryBee) or `merchant_invoice_id` (RedX).
4. **Units differ.**

   | Courier | Weight | COD field | Phone |
   |---|---|---|---|
   | Pathao | kg | `amount_to_collect` | `01XXXXXXXXX`, 11 digits |
   | RedX | g | `cash_collection_amount` (string) | — |
   | CarryBee | g | `collectable_amount` | — |
   | Steadfast | — (no weight) | `cod_amount` | accepts `+880` |

   Normalise phones to 11 digits.
5. **Fraud-check stack.** Call BDCourier `/courier-check` first: it covers all couriers in one call. Use the Steadfast `/fraud_check/score` only as an optional extra, since its quota is about 18 lookups. Cache per phone for 24 h or more.

## 8. Unverified items to confirm in sandbox or with the courier

| # | Item |
|---|---|
| 1 | Steadfast: whether webhook `notification_type` (`delivery_status` / `tracking_update`), `delivery_charge` and `tracking_message` exist (SDK only); the payout and return webhook shapes; the `delivery_type` and `total_lot` fields |
| 2 | Pathao: cancel endpoint `POST /orders/{id}/cancel`; `/user/success`; `/countries/1/city-list` vs `/city-list`; whether third parties may use `/external/login`; the full `order_status_slug` list |
| 3 | RedX: the full `parcel.status` list for `/parcel/info`; the error body; whether `Bearer ` is required |
| 4 | CarryBee: no public docs. The sandbox host (`sandbox.` vs `stage-sandbox.`); `delivery_type` values; the cancel endpoint; the spelling of the secondary-phone field |
| 5 | Paperfly: everything (single SDK source) |
| 6 | BDCourier: the position of `reports`; the error shape; the `/check-connection` response; pricing and quotas |
