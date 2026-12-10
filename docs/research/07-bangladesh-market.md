# 07 — Bangladesh Market Requirements for Smart AI Chat

> Research date: 2026-12-10. Sources are linked inline. Figures from vendor sites, blogs and community packages are marked **(vendor)** or **(unverified)**. Check them before using them in pricing or legal decisions. Lines marked **[Analysis]** are our own conclusions, not sourced facts.

---

## TL;DR

- **The market is large and fragmented.** e-CAB (June 2026) estimates **200k–250k active f-commerce entrepreneurs** and **60k+ pages selling regularly**, out of roughly 500k business pages. Women run about 55% of the regular sellers. Most sales are cash on delivery (COD). Sellers sell through comments and the inbox, confirm orders by phone, book couriers by hand and lose money on fake orders and refused deliveries.
- **Local competitors already exist and are cheap.** Prices run from ৳199 to ৳5,000/month, and AiPraktor is pay-per-use at about ৳1–2 per customer. Their table-stakes features are Bangla/Banglish replies, comment-to-inbox, COD order capture, Steadfast/Pathao booking, voice notes and bKash/Nagad billing. To compete we need **feature parity at a comparable price**, then win on the AI depth, CRM and multi-channel quality that an international product offers.
- **Payments:** Stripe does not onboard Bangladeshi merchants. Collect BDT through **bKash tokenized checkout (agreements)** plus an aggregator (SSLCommerz, aamarPay, shurjoPay or EPS). Use **prepaid credits and 30-day passes**, not card-on-file auto-renewal, as the default. Use a Merchant of Record (MoR) such as Paddle, or a non-BD entity with Stripe, for international customers.
- **Regulation:** The Personal Data Protection Ordinance 2025 (PDPO) is in force. The Feb-2026 amendment replaced jail terms with fines of up to 5% of turnover and narrowed data localisation to critical sectors. Whether Parliament has ratified it is disputed, so monitor it. The Digital Commerce Operation Guidelines 2021 govern sellers: 10% advance cap without escrow, 5/10-day delivery windows and refund rules.
- **Language:** Frontier LLMs handle standard Bangla well. Banglish (romanized Bangla) and code-mixed text work but are not benchmarked, so we must build our own eval set. Bangla uses 2–4× more tokens than English, which affects cost. For RAG use **multilingual-e5-large or BGE-M3**. For voice notes use **Google Chirp 3 (bn-BD) or ElevenLabs Scribe**.

---

## 1. F-commerce landscape

### 1.1 Size

| Metric | Figure | Source |
|---|---|---|
| Active f-commerce entrepreneurs | 200,000–250,000 | e-CAB via [Jagonews24, 2026](https://www.jagonews24.com/en/biz-econ/news/90532), [Ittefaq, Jun 2026](https://en.ittefaq.com.bd/15747/eid-online-shopping-gains-momentum) |
| Pages with regular sales/services | 60,000+ | same |
| Total business FB pages | ~500,000; 55% of regular sellers women-run | e-CAB via [BSS, Jan 2025](https://www.bssnews.net/business/369329) |
| Women in f-commerce | ~5.75 lakh (undated) | WE/e-CAB via [TBS](https://www.tbsnews.net/supplement/how-mfss-help-shine-women-f-commerce-entrepreneurs-549386) |
| Total e-commerce market | $3–3.5B (2025–26), fashion largest | [Dhaka Tribune, May 2026](https://www.dhakatribune.com/bangladesh/409462/the-price-puzzle-in-bangladesh%E2%80%99s-booming-online) |
| B2C (alt. estimate) | $6.6B (2023), $7.5B (2024 proj.) | [Future Startup, Feb 2026](https://futurestartup.com/2026/02/23/the-state-of-bangladeshs-digital-economy-at-the-beginning-of-2026/) |
| Internet users | ~140M (BTRC) | Dhaka Tribune above |
| Facebook users | 52.9M (early 2024) | Future Startup above |
| Smartphone share of mobile users | ~52% (2024), GSMA projected 62% (2025) | Future Startup above |
| MFS accounts / txn value | 238M+ accounts; Tk 17.37 lakh crore in 2024 (+28%) | Future Startup above (Bangladesh Bank data) |

Market-size estimates disagree by about 2×. Treat them as directional.

### 1.2 How Facebook-page sellers operate

The typical funnel:

1. **Boosted post or Reel.** Customers comment "price?", "দাম কত?", "details plz" or "inbox". The seller replies publicly with "Inbox check করুন" and sends a private reply. Price is usually hidden in comments to fight competitors and force a DM.
2. **Inbox (Messenger, and more often WhatsApp).** The seller sends product photos, size and colour, and the price including delivery. Delivery is usually quoted as "inside Dhaka" vs "outside Dhaka" (indicative: about ৳60–80 inside and ৳100–150 outside **(unverified, common practice)**). The seller then collects name, phone and full address (district/thana).
3. **COD order.** The order is logged in Excel or Google Sheets, a notebook or a local tool. COD dominates. Bangladesh Bank data says "a large portion of transactions still relies on cash on delivery" ([Dhaka Tribune](https://www.dhakatribune.com/bangladesh/409462/the-price-puzzle-in-bangladesh%E2%80%99s-booming-online)). One commonly quoted claim puts COD at >80%, but it is unsourced ([LinkedIn](https://bd.linkedin.com/in/monir-hossain-8635a1100)).
4. **Confirmation call before dispatch.** This is a long-standing practice to cut fake and impulse orders ([Future Startup](https://futurestartup.com/2017/01/31/practical-tips-deal-fake-orders-e-commerce-f-commerce/)). Many sellers ask for an **advance delivery charge via bKash** to filter fake buyers, and some say it "nearly eliminated" fake orders (same source).
5. **Courier booking.** Sellers book with Steadfast, Pathao, RedX, Paperfly or eCourier through the merchant panel, CSV upload or a plugin. Many first check the phone number's **courier success ratio**.
6. **Tracking and complaints.** Customers ask "parcel কবে পাবো?". Refused deliveries cost the seller shipping both ways, which makes them the main loss driver.

### 1.3 Pain points

- **Fake orders and refused COD parcels.** The seller pays delivery and return without making a sale.
- **Slow inbox replies during boosted campaigns and Eid peaks.** Leads go cold, and sellers hire part-time moderators.
- **Hidden-price culture and delivery-charge disputes.** e-CAB reports a significant share of complaints concern unclear delivery costs ([Dhaka Tribune](https://www.dhakatribune.com/bangladesh/409462/the-price-puzzle-in-bangladesh%E2%80%99s-booming-online)).
- **Trust deficit.** Sellers reuse images, run advance-payment scams and post wildly different prices for identical items (same source). The government reports 58,000 complaints totalling about Tk 38.69B in claims against e-commerce firms (Commerce Minister in parliament, Aug 2026, per news reports; see [digibanglatech](https://digibanglatech.news/168748)) **(verify)**.
- **Manual work.** Orders are copied from chat to sheet to courier panel, and addresses must be parsed into district and thana.
- **Logistics outside Dhaka is "genuinely hard"** ([Future Startup](https://futurestartup.com/2026/02/23/the-state-of-bangladeshs-digital-economy-at-the-beginning-of-2026/)).
- **Platform dependency.** Sellers rely on the Meta algorithm and ad costs ([TBS, f-commerce paradox](https://www.tbsnews.net/node/1294931)).

### 1.4 Team sizes and willingness to pay (WTP)

- **[Analysis]** Most pages are solo or family-run, with 1–3 people (owner plus one moderator or packer). Mid-size brands have 3–15 staff, including 2–6 inbox moderators who often work shifts. Larger D2C brands have separate call-centre and confirmation teams. The informal-e-market study (37 interviews) describes this solo, youth- and women-led profile ([arXiv 2506.12910](https://arxiv.org/html/2506.12910v1)).
- **WTP benchmarks from local tools (below):**
  - Mass market: **৳0–1,000/month**.
  - Growing sellers: **৳1,000–2,500**.
  - Brands: **৳5,000–25,000+**.
  - Managed "done-for-you" agencies charge ৳2,500 setup plus ৳2,500/month ([Digivate IT](https://digivateit.com/product/messenger-ai-chatbot)) up to around ৳15,000–45,000/month ([Youthfire guide](https://youthfireit.com/academy/chatbot-price-cost-bangladesh), [Youthfire pricing](https://www.youthfireit.com/pricing)) **(vendor)**.
- **[Analysis]** A moderator salary of about ৳8k–15k/month is the reference point. A tool that replaces half a moderator can charge ৳1.5k–5k.

### 1.5 Local chatbot and automation tools

| Tool | Model | Pricing (BDT) | Notable features | Source |
|---|---|---|---|---|
| **AiPraktor** | Pay-as-you-go, no monthly fee | ~**৳1–2 per customer handled** end to end; free starting credit; recharge via bKash, Nagad, Rocket, Upay or bank; credits never expire | Messenger, IG, WhatsApp (own number) and comments; Bangla/English/Banglish; voice notes; product recognition from photos; orders and receipts; **Steadfast and Pathao tracking updates**; review requests; hot/warm/cold leads; 23-h broadcast; bookings; KB; versioned agent training | [aipraktor.com](https://aipraktor.com) **(vendor)** |
| **SSFlows** | Monthly, 30-day passes | Free: 300 msgs, 1 page, 5 products. Starter ৳999 (2k msgs, 25 products, WA+Messenger). Growth ৳1,999 (4k msgs, 2 pages, 40 products). Business on request (10k msgs). | Bangla/English/Banglish; COD confirmation in chat; photo and voice messages; **AI pauses when an admin replies**; official Meta APIs; pays via **EPS** (bKash, Nagad, cards) | [ssflows.com](https://ssflows.com) **(vendor)** |
| **Nabik AI** | Monthly plus credits | Free 7-day Pro (100 credits). **Pro ৳1,499** (600 AI credits, 1 FB/1 IG/1 WA, 5 seats). Business from ৳5,499 (1,200 credits; **AI COD confirmation calls**). Enterprise from ৳25,000/yr contract. Extra credits ৳0.50 each. | Shared inbox incl. comments; orders, COD, **courier booking (Pathao, Steadfast, RedX, eCourier; Paperfly and CarryBee planned)**; returns; warehouses; automation rules; store connections | [nabik.ai](https://nabik.ai/) **(vendor)** |
| **OmniConva** | Monthly plus credits | Free (100 credits). **Hobby ৳199** (600 credits). Starter ৳999 (4k). Business ৳2,499 (12k; 500 WA broadcasts). Premium ৳4,999 (36k; 2k WA broadcasts). "From 12 paisa/message." | Messenger, IG, WA, comments, web chat, **TikTok**; Steadfast and Pathao booking; WooCommerce, Shopify and **BitCommerz** sync; voice notes to capture addresses; Banglish to Bangla reply | [omniconva.com](https://omniconva.com/) **(vendor)** |
| **Jadubot** | Freemium | Free start; plans not published | No-code AI agents for WA, Messenger, IG, Telegram, web; comment-to-inbox; "built for BD social commerce" | [jadubot.com](https://jadubot.com/), [Jadubot blog](https://jadubot.com/best-bangladeshi-top-1-free-ai-chatbot/) |
| **Bangla Chatbot** | Freemium | Free account; "Package 299" tier (unit unclear); pays via bKash | FB/IG auto comment reply, Bangla | [banglachatbot.com](https://banglachatbot.com/en) |
| **Unichat** | Tiered | Starter and up (prices not extracted) | Unified chat inbox | [unichat.com.bd](https://www.unichat.com.bd/Pricing.html) |
| **TwingBot** | n/a | site unreachable at time of research | AI chatbot and e-commerce automation, BD guides | [twingbot.com/blog](https://twingbot.com/blog) |
| **Digivate IT** (managed) | Setup plus monthly | ৳2,500 setup + ৳2,500/month | Done-for-you Messenger AI bot | [digivateit.com](https://digivateit.com/product/messenger-ai-chatbot) |
| **Youthfire IT** (managed) | Managed agent | From ৳45,000/month (chat or voice agent) | Agency model | [youthfireit.com/pricing](https://www.youthfireit.com/pricing) |
| International (BotPenguin, SleekFlow, AiSensy, SendPulse, ManyChat) | USD | Typically $15–$100+/month; card required | Strong channel tooling, weak BD commerce (no couriers, no bKash) | [AiSensy BD](https://m.aisensy.com/blog/best-whatsapp-api-providers-bangladesh/), [SendPulse](https://sendpulse.com/pricing/messengers) |

**[Analysis] Competitive implications:**
- Every serious local player bills in BDT via bKash or Nagad.
- Every one uses **AI credits that never expire**.
- Every one integrates at least Steadfast and Pathao.
- Every one claims Banglish and voice-note support.
- Gaps we can exploit:
  - **Fraud scoring at the moment of order** (none of the above advertise it clearly).
  - **Multi-courier smart routing.**
  - **A real CRM with segments.**
  - **Agent-assist for human moderators.**
  - **Analytics on refused deliveries.**
  - **Proper international (USD) support for the same workspace.**

---

## 2. Payments for SaaS subscriptions in Bangladesh

### 2.1 Options

| Rail | Recurring capable? | Notes | Sources |
|---|---|---|---|
| **bKash PGW: Tokenized Checkout** | **Yes (agreement-based)** | Flow: create agreement, user authorises on the bKash page, execute, store `agreementID`. Later charges go to `/tokenized/checkout/create` with mode `0001` against the agreement; cancel via `/tokenized/checkout/agreement/cancel`. Users still enter an OTP/PIN per payment in the standard flow, so it is "saved wallet", not true auto-debit. API credentials come from a bKash account manager; a merchant (not personal) account is required. Docs: developer.bka.sh. | [bKash PGW T&C](https://www.bkash.com/page/tokenized_checkout), [bkash-rs](https://docs.rs/crate/bkash-rs/latest/source/README.md), [laravel-bkash](https://root.packagist.org/packages/sabitahmad/laravel-bkash), [WHMCS plugin](https://www.github.com/NawabHost/bkash-checkout-for-whmcs) |
| **bKash Subscription Payment (auto-debit)** | **Yes (true auto-pay)** | Consumer T&C: the user authorises bKash to auto-pay the merchant on a schedule (start/end date, fixed amount, cycle). Failed payments trigger an SMS and retry. Also exposed via Alipay+/Antom as "bKash Auto Debit". Access is by merchant agreement; ask bKash. | [bKash subscription T&C](https://www.bkash.com/page/subscription-payment-terms-conditions), [Antom bKash](https://global.alipay.com/docs/ac/antomad/bkash) |
| **Nagad** | One-time PGW; no public recurring API found | Nagad has been under Bangladesh Bank administrator since Aug 2024 and has data-reporting gaps ([Future Startup](https://futurestartup.com/2026/02/23/the-state-of-bangladeshs-digital-economy-at-the-beginning-of-2026/), [Daily Star](https://www.thedailystar.net/business/news/tk-6000cr-moves-daily-not-every-wallet-winning-4220811)). Offer it via an aggregator. | |
| **SSLCommerz** | **No documented recurring**; tokenization is marketed for EMI and saved cards | Largest aggregator (cards, bKash, Nagad, Rocket, net banking). A third party states recurring is not supported. | [SSLCommerz](https://www.sslcommerz.com), [CartDNA](https://cartdna.com/shopify-payment-methods/sslcommerz) |
| **aamarPay** | Not documented; has **payment links** | Card ~2.55–3.25%, MFS ~1.85–2.1%; setup ~৳10k + ৳10k **(unverified)** | [nowpayments blog](https://nowpayments.io/blog/payment-gateway-banglsdesh), [UNB](https://unb.com.bd/category/business/renowned-online-payment-gateways-in-bangladesh-for-domestic-international-transactions/74554) |
| **shurjoPay** | Not documented | First BD gateway; PCI DSS v4.0.1; Bangladesh Bank PSO licence; ~৳20k setup **(unverified)** | [shurjopay.com.bd](https://shurjopay.com.bd/), [UNB](https://unb.com.bd/category/business/renowned-online-payment-gateways-in-bangladesh-for-domestic-international-transactions/74554) |
| **EPS** | One-time | Used by SSFlows for bKash, Nagad and cards | [ssflows.com](https://ssflows.com) |
| **Stripe** | n/a for BD entities | **Bangladesh is not a supported country.** Since 2026-05-27 Stripe Global Payouts can pay *into* BD bank accounts, which does not help collection. | [getly guide](https://www.getly.store/store/overseer-studio-mx532syv/posts/no-stripe-in-your-country-5-things-to-know-before-you-pick-a-payment-route-2026), [dev.to](https://dev.to/exit-own/i-built-a-payment-system-for-bangladesh-heres-why-stripe-failed-us-1elf) |
| **Paddle (MoR)** | Yes | Commonly suggested; BD not on the unsupported list, but Paddle reviews each case. | same |
| **Lemon Squeezy** | — | Reportedly closed to new sellers, shutting 31 Mar 2027. Avoid. | same |
| **2Checkout/Verifone, Payoneer** | 2CO yes | Alternative for international collection | same |

Indicative MDR: MFS ~1.85–2.1%, cards ~2.5–3.25% ([PhotonPay](https://www.photonpay.com/hk/blog/article/payment-methods-in-Bangladesh)) **(unverified)**.

### 2.2 Recommendation [Analysis]

1. **BD tenants (BDT):** sell **prepaid plans (30-day passes) plus top-up AI credits**, which is the market norm (SSFlows, Nabik AI, OmniConva, AiPraktor).
   - Primary: **bKash tokenized checkout** for one-tap renewals, then apply for **bKash Subscription (auto-debit)** for true auto-renew.
   - Secondary: an **aggregator (SSLCommerz or aamarPay)** for Nagad, Rocket, cards and net banking.
   - Fallback: manual bank transfer with invoice.
   - Send renewal reminders by WhatsApp or SMS 3 days and 1 day before expiry, and allow a 3–7 day grace period with read-only mode.
2. **International tenants (USD):** use Paddle as MoR, or a non-BD entity (US LLC or UK Ltd) with Stripe Billing.
3. **Billing engine:** keep it provider-agnostic, with an internal ledger of credits and pass validity. Only the "charge" step differs per rail.

### 2.3 VAT and tax notes (verify with a BD tax adviser)

- The standard VAT rate is **15%**, and SaaS/digital services are taxable. **Non-resident digital service providers** must register and appoint a local VAT agent ([Kintsugi BD VAT guide](https://trykintsugi.com/sales-tax-guides/apac/bangladesh), [rakibhassan.eu](https://rakibhassan.eu/vat-on-software-services-bangladesh/)) **(secondary)**.
- The FY26 budget proposed raising VAT on commission-based online sales from 5% to 15% ([Financial Express](https://thefinancialexpress.com.bd/bangladesh/budget-fy26-govt-to-triple-vat-on-online-businesses)).
- Proposals also covered VAT relief for local startups and freelancers ([Dhaka Tribune](https://www.dhakatribune.com/business/412346/budget-proposes-major-vat-relief-for-startups)).
- Check the enacted text: [KPMG Finance Ordinance 2025](https://assets.kpmg.com/content/dam/kpmg/bd/pdf/TaxUpdate/Salient_features_of_Finance_Ordinance_June_2025.pdf) and [PwC Finance Act 2026 amendments](https://www.pwc.com/bd/en/assets/pdfs/budget/finance-act-2026-key-amendments.pdf).
- ITES/software income-tax exemptions for BD-registered companies are reported to run to **June 2027** for exporters **(unverified)**.
- **[Analysis]** Show prices as "৳999 + VAT" or VAT-inclusive consistently, issue Mushak-compliant invoices if we operate a BD entity, and capture the BIN (Business Identification Number) on invoices for B2B tenants.

---

## 3. Commerce integrations

### 3.1 Courier APIs

| Courier | Public API? | Auth | Key endpoints | Webhooks | Sources |
|---|---|---|---|---|---|
| **Steadfast** (Packzy) | Yes; keys in merchant dashboard | `Api-Key` + `Secret-Key` | Base `https://portal.packzy.com/api/v1`.<br>Booking: `POST /create_order` (invoice, recipient_name/phone/address, cod_amount, note, alt phone); `POST /create_order/bulk-order` (≤500 orders).<br>Status: `GET /status_by_cid|invoice|trackingcode`; `/trackings_by_invoice`.<br>Returns: `/create_return_request`.<br>Account: `/get_balance`, `/payments`, `/police_stations`.<br>**Fraud: `GET /fraud_check/score/{phone}`** (quota-limited, ~18 lookups observed); the old `/fraud_check/{phone}` was retired 27 Sep 2026.<br>Limits: 1,000 req/min (6,000 for booking); status cached 60 s. | Yes; Bearer token; may send duplicates, so handlers must be idempotent | [steadfast-laravel-package](https://packagist.org/packages/steadfast-courier/steadfast-laravel-package), [steadfast-python](https://steadfast-python.readthedocs.io/en/latest/order_management.html) |
| **Pathao Courier** | Yes ("Aladdin" merchant API) | OAuth2 client credentials + merchant username/password; token refresh | Base `/aladdin/api/v1/...`.<br>Store and location: stores, cities/zones/areas lookups.<br>Orders: create order (store_id, recipient_name/phone/address, delivery_type 48=normal, item_type 2=parcel, qty, weight, amount_to_collect); bulk; order info; price plan.<br>Sandbox: `courier-api-sandbox.pathao.com`. | Yes (webhook registration in panel) | [enan/pathao-courier](https://www.github.com/enuenan/pathao-courier), [pathao-python](https://mojnomiya.github.io/pathao-python/api_reference), [codeboxr](https://github.com/codeboxrcodehub/pathao-courier), [Shopify app](https://apps.shopify.com/pathao-courier) |
| **RedX** (ShopUp) | Yes, OpenAPI | `API-ACCESS-TOKEN: Bearer <jwt>` | Prod `openapi.redx.com.bd/v1.0.0-beta`; sandbox `sandbox.redx.com.bd/v1.0.0-beta`.<br>`POST /parcel` (create); parcel info and tracking; pickup stores; areas; charge calculator. Developer page: redx.com.bd/developer-api. | Yes (callback URL) | [apis.io ShopUp Parcels](https://apis.io/apis/shopup/shopup-parcels-api/), [kejubayer/redx-api-integration](https://packagist.org/packages/kejubayer/redx-api-integration) |
| **eCourier** | Yes; official PDF docs (v5.1) | API-KEY, API-SECRET, USER-ID headers | Place order, cancel, track, packages, area lists; sandbox | No (poll) | [eCourier API v5.1 PDF](https://ecourier.com.bd/wp-content/uploads/eCourier_Merchant_API_Document_General_v5.1.pdf), [codeboxr/ecourier](https://www.github.com/codeboxrcodehub/ecourier-courier), [bd-courier-laravel](https://packagist.org/packages/amdadulhaq/bd-courier-laravel) |
| **Paperfly** | API given on request to merchants; no public docs found | — | Order create and track | ? | (no public source; contact Paperfly) |
| **CarryBee** and others | Emerging; Nabik lists CarryBee as planned | — | — | — | [nabik.ai](https://nabik.ai/) |

Multi-courier community libraries: [amdadulhaq/bd-courier-laravel](https://packagist.org/packages/amdadulhaq/bd-courier-laravel), [shipkit-bd/laravel-courier-bd](https://packagist.org/packages/shipkit-bd/laravel-courier-bd), [@webdevarif/couriers](https://www.pkgstats.com/pkg:@webdevarif/couriers), [routexpress-bd](https://unpkg.com/routexpress-bd@1.0.0/README.md).

**[Analysis]** Build a `CourierAdapter` interface with these methods: `quote`, `createParcel`, `bulkCreate`, `track`, `cancel`, `returnRequest`, `webhookParse` and `areas`. Ship Steadfast and Pathao first, then RedX, then eCourier and Paperfly. Each tenant stores its own courier credentials, encrypted. Normalise addresses to division, district, thana/upazila and area. Each courier has its own area IDs, so keep a mapping table.

### 3.2 Fraud and courier-success-ratio checkers

- **Official:** Steadfast `GET /fraud_check/score/{phone}` is quota-limited per merchant ([package docs](https://packagist.org/packages/steadfast-courier/steadfast-laravel-package)). No official fraud endpoints were found for Pathao or RedX.
- **Hosted SaaS:**
  - **BDCourier** (`api.bdcourier.com`, Bearer key): aggregates delivered and cancelled counts per phone across couriers ([Bagisto plugin](https://packagist.org/packages/kbtonmoy/fraud-checker-for-bagisto), [Nazmart providers](https://docs.xgenious.com/docs/nazmart-multi-tenancy-ecommerce-platform-saas/fraud-prevention/supported-providers/)).
  - **Brilliant Fraud Checker** returns a delivery success rate by phone ([WP plugin](https://wordpress.org/plugins/brilliant-fraud-checker/)).
  - Also the "BD Courier Order Ratio Checker" and "Naimur Courier Ratio Checker" WP plugins ([1](https://kab.wordpress.org/plugins/bd-courier-order-ratio-checker/), [2](https://wordpress.org/plugins/naimur-courier-ratio-checker/)).
- **Open source:** [azmolla/fraud-checker-bd-courier](https://packagist.org/packages/azmolla/fraud-checker-bd-courier) (Steadfast, Pathao and RedX ratios; account failover pools) and [courier-fraud-checker-bd (PyPI)](https://pypi.org/project/courier-fraud-checker-bd/0.1.1/). Both **log into courier merchant panels with real credentials**. RedX added OTP login, which broke automation in some versions. This approach is fragile and its terms-of-service status is unclear.
- **[Analysis]** Build a **composite Fraud Score**:
  1. Courier history from the BDCourier API plus the tenant's own Steadfast score.
  2. **Our own cross-tenant network signal**: delivered and refused counts per hashed phone across Smart AI Chat tenants. This needs consent and a PDPO-compliant legal basis, and must be shown as aggregate counts only.
  3. Conversation signals: new profile, mismatched name, vague address, urgency.
  4. Order signals: high value, first order, outside Dhaka.
  
  The score drives the flow: auto-confirm, require an advance delivery fee via bKash link, or route to a human or AI call.

### 3.3 Storefronts

- **WooCommerce dominates**: ~69–72% of detected BD stores. Custom carts are ~19% of stores but ~43% of sales. Shopify is ~7.6% of stores ([wmtips](https://www.wmtips.com/technologies/e-commerce/country/bd/), [AfterShip](https://www.aftership.com/ecommerce/statistics/regions/bd)).
- **Local SaaS builders:**
  - **BitCommerz**: FB/WA sellers, BDT pricing, 7-day trial ([llms.txt](https://bitcommerz.com/llms.txt)); OmniConva already syncs with it.
  - **Zatiq (ZatiqEasy)** ([get-started](https://zatiqeasy.com/get-started)).
  - **DeshiCommerce**: "start from ৳500" ([Future Startup](https://futurestartup.com/2024/10/07/deshicommerce-ecommerce-solution-story/)).
  - Agency builds cost ৳16k–27k+ ([bdstall](https://www.bdstall.com/website-design-development/)).
- **[Analysis]** Priority order:
  1. **Native catalog inside Smart AI Chat.** Most f-commerce sellers have no website.
  2. **WooCommerce plugin/REST.**
  3. **Shopify app.**
  4. Webhook/REST API for custom carts.
  5. BitCommerz and Zatiq via partnership.
  6. CSV and Google Sheets import and sync. Sheets is the de-facto OMS for small sellers.

### 3.4 SMS gateways (OTP, order confirmation, delivery updates)

- Vendors (all **(vendor)** prices):
  - Alpha SMS: ~৳0.31–0.40 non-masking, ~৳0.56–0.64 masking, OTP products ([sms.net.bd pricing](https://sms.net.bd/Pricing)).
  - ServerBD: from ৳0.15 non-masking / ৳0.20 masking ([serverbd](https://serverbd.net/sms-server-bangladesh)).
  - Automas: from ৳0.24 ([automas](https://sms.automas.com.bd/)).
  - Others: SSL Wireless, BulkSMSBD, Swift SMS ([GoodFirms](https://www.goodfirms.co/software/swift-sms-sender)).
- **BTRC floor price of ৳0.19/SMS (2025)** is reported by an aggregator **(unverified)** ([sent.dm](https://www.sent.dm/resources/bangladesh-sms-pricing)).
- Masking sender IDs are at most 11 characters, alphanumeric only. Promotional SMS reportedly must be in Bangla (Alpha SMS).
- **[Analysis]** Use an `SmsProvider` adapter with Alpha SMS and SSL Wireless first. Use SMS as a fallback when WhatsApp or Messenger is outside the 24-h window. Bangla Unicode SMS costs more per message: 70 characters per segment vs 160.

### 3.5 WhatsApp Business Platform cost note

- Meta moved to **per-message pricing on 1 Jul 2025** ([Meta docs](https://developers.facebook.com/docs/whatsapp/pricing)).
- **Bangladesh became a standalone rate-card market on 1 Oct 2026** ([Gupshup changelog](https://partner-docs.gupshup.io/changelog/october-2026)).
- Third-party tables show roughly **$0.073 marketing / $0.0037 utility** per message for BD ([Invent](https://www.useinvent.com/whatsapp-pricing/bangladesh)) **(unverified; check Meta's rate card)**.
- Service (user-initiated) replies inside 24 h are free, which favours click-to-WhatsApp ads plus AI replies.

---

## 4. Language: Bangla, Banglish and code-mixing

### 4.1 LLM quality

- **Standard Bangla is strong on frontier models.**
  - Artificial Analysis' Bangla leaderboard top 5: Gemini 3.1 Pro Preview, Claude Opus 4.6, GPT-5 (high), Gemini 3 Pro, GPT-5.1 ([AA Bengali](https://artificialanalysis.ai/models/multilingual/bengali)).
  - GPT-4.1 scored 86.67% on Bangla physics QA ([BLP-2025](https://aclanthology.org/2025.banglalp-1.26)).
  - GPT-4o and Claude 3.5 Sonnet scored ~73% on the BLUCK culture/linguistics benchmark, weaker on phonetics ([arXiv 2505.21092](https://arxiv.org/pdf/2505.21092v2)).
  - English still beats Bengali by ~0.17–0.18 (0–1 scale) on average ([MMLoW 2026](https://aclanthology.org/2026.mmlow-main.1.pdf), [arXiv 2507.23248](https://arxiv.org/html/2507.23248v1)).
- **Banglish and code-mixing:**
  - **No public benchmark** scores GPT, Claude or Gemini on romanized Bangla chat.
  - BanglaTLit covers back-transliteration only ([arXiv 2309.13173](https://arxiv.org/html/2309.13173v2)).
  - Transliterating dialect text improved closed-model translation quality ([BLP-2025 dialect paper](https://aclanthology.org/2025.banglalp-1.16)).
  - Local competitors all claim Banglish support.
  - **[Analysis]** In practice frontier models understand common Banglish ("dam koto", "delivery charge koto", "COD hobe?", "size L ache?") well. They struggle with inconsistent spellings, dialects such as Sylheti and Chittagonian, numbers mixed across scripts, and slang.
  - **We must build an in-house eval set** of about 500–1,000 real anonymised BD seller conversations. Cover intent, slot extraction (phone, district, thana, size, qty) and reply tone. Run it on each model release.
- **Reply-language policy:**
  - Mirror the customer's script: Bangla script gets Bangla, Banglish gets Banglish or Bangla (configurable per tenant), English gets English.
  - Offer a tone setting: "আপনি" (formal) by default, with an option for "Apu/Bhaiya" casual style, which is common in BD f-commerce.
- **Token cost:** Bangla script fragments into many more tokens than English, roughly 2–4× depending on tokenizer ([tokenization premium audit, arXiv 2608.09046](https://arxiv.org/pdf/2608.09046), [BrahmicTokenizer, arXiv 2605.29379](https://arxiv.org/pdf/2605.29379)).
  - **[Analysis]** Budget per-conversation cost at about 2.5× English.
  - Prefer system prompts and tool schemas in English, with Bangla only in few-shot examples and output.
  - Use prompt caching heavily.
  - Route simple intents (price, stock, delivery charge) to a small or cheap model, and reserve frontier models for negotiation and complaints.

### 4.2 Bangla embeddings for RAG

- On a Bengali FAQ retrieval benchmark of 18 encoders, **multilingual-e5-large** came out best (Acc@1 0.923, MRR@10 0.949), followed by **BGE-M3** and **mE5-large-instruct**. **mE5-small** had the best quality/latency trade-off ([BRAC thesis](https://dspace.bracu.ac.bd/bitstreams/aef74f93-ebd2-4880-8b64-dc180bbad433/download)).
- Community Banglish-tuned model: [bangla-embed-e5-small-banglish](https://huggingface.co/kazalbrur/bangla-embed-e5-small-banglish) (self-reported).
- No public Bengali numbers were found for OpenAI `text-embedding-3`.
- **[Analysis]**
  - Default to **BGE-M3**: multilingual, dense plus sparse, 8k context, self-hostable. Alternatively use mE5-large.
  - Use **hybrid search**: BM25 over Bangla, a Banglish transliteration of product names, and vectors.
  - At index time, store each product name in Bangla script, Banglish and English, e.g. "শাড়ি / shari / saree".
  - At query time, add an LLM transliteration/normalisation step for Banglish queries.

### 4.3 Voice messages (STT)

BD customers send many voice notes, especially for addresses.

| Option | Bengali support | Notes |
|---|---|---|
| **Google Cloud STT V2 Chirp 3** | `bn-BD` listed; batch and streaming | Managed, reliable ([docs](https://cloud.google.com/speech-to-text/v2/docs/chirp_3-model?hl=en), [languages](https://docs.cloud.google.com/speech-to-text/docs/languages?authuser=5)) |
| **ElevenLabs Scribe** | Bengali; claims 8.1% WER on FLEURS vs Whisper-large-v3 89.4% **(vendor)** | [elevenlabs](https://elevenlabs.io/speech-to-text/bengali) |
| **Gemini Flash (multimodal)** | 8.7% WER per the ElevenLabs comparison | Transcribes, understands intent and extracts fields in one call |
| Deepgram, AssemblyAI, Speechmatics, Soniox | Bengali listed | Deepgram's Bengali quality is disputed ([Deepgram](https://deepgram.com/product/speech-to-text/bengali), [Soniox compare](https://soniox.com/compare/soniox-vs-deepgram/bengali)) |
| Whisper (stock) | Weak on Bangla | Fine-tuned BengaliAI Whisper-medium WER ~0.36 on long-form ([arXiv 2602.21741](https://arxiv.org/html/2602.21741v1)). Dialects (Sylheti) fail badly ([arXiv 2406.12931](https://arxiv.org/html/2406.12931v1)). |

**[Analysis]** Default to Chirp 3 or Scribe, then pass the transcript to the LLM. Alternatively send the audio directly to Gemini. Show the transcript to the human agent. Re-confirm extracted phone numbers and addresses in text: "আপনার ঠিকানা: … সঠিক?".

### 4.4 UI rendering and formatting

The points in this section are general engineering knowledge.

- **Fonts:**
  - Use **Hind Siliguri** (Google Fonts) or **Noto Sans Bengali** for UI, with **Noto Serif Bengali** or **Tiro Bangla** for long text.
  - Subset and `font-display: swap`, and load the Bengali font only when `lang="bn"`.
  - Set line-height to about 1.6–1.7, because conjuncts and vowel signs need vertical room.
  - Never apply `letter-spacing` or `text-transform` to Bangla.
  - Test conjuncts (ক্ষ, জ্ঞ, ন্ত্র) and ৎ.
- **Numbers:**
  - `Intl.NumberFormat('bn-BD')` produces Bengali digits ০–৯ and **lakh/crore grouping** (১,২৩,৪৫৬). `en-IN` gives Latin digits with lakh grouping.
  - Let each tenant choose Bangla or Latin digits. Many sellers prefer Latin digits for prices and phone numbers.
- **Currency:**
  - Use ৳ (U+09F3) or "Tk"/"টাকা". `Intl.NumberFormat('bn-BD',{style:'currency',currency:'BDT'})` gives "১,২৩৪.০০৳". Drop decimals for retail.
- **Dates:**
  - Use `bn-BD` Gregorian month names (জানুয়ারি …).
  - Optionally show the Bangla calendar (বঙ্গাব্দ) for Pohela Boishakh campaigns.
  - Timezone is Asia/Dhaka (UTC+6, no DST).
- **Phone normalisation:**
  - Accept `01XXXXXXXXX`, `+8801…`, `8801…` and Bengali digits.
  - Validate with `^01[3-9]\d{8}$` after normalisation.
- **Input:** Users type with Avro or Gboard phonetic keyboards, so search must be script-agnostic.

---

## 5. Regulatory

### 5.1 Personal data protection

- **Personal Data Protection Ordinance 2025**
  - Approved by the interim government on 9 Oct 2025 alongside the **National Data Governance Ordinance**, which created the National Data Governance Authority.
  - Gazetted in Nov 2025, reportedly effective 6 Nov 2025 ([Dhaka Tribune](https://www.dhakatribune.com/bangladesh/393590/bangladesh-government-approves-personal-data), [TBS gazette](https://www.tbsnews.net/node/1281356), [Daily Star takeaways](https://www.thedailystar.net/tech-startup/news/bangladeshs-personal-data-protection-ordinance-2025-key-takeaways-4015401)).
  - **Extraterritorial**: it applies to foreign entities processing Bangladeshi citizens' data.
  - Treats individuals as data owners; organisations are custodians or processors.
  - Cross-border transfer requires comparable protection. **Sensitive data (NID, biometrics, genetic) needs government approval** to transfer abroad.
- **Amendment Ordinance No. 23 of 2026 (5 Feb 2026)**
  - **Removed broad localisation for tech companies**, limiting it to critical sectors such as banking and healthcare.
  - **Replaced jail terms with fines of up to 5% of annual turnover** ([Digital Policy Alert](https://digitalpolicyalert.org/event/38601-president-implemented-personal-data-protection-amendment-ordinance-2026-ordinance-no-23-of-2026), [TBS commentary](https://www.tbsnews.net/node/1416106), [Daily Star opinion](https://www.thedailystar.net/opinion/views/news/new-data-regulations-warrant-urgent-rethinking-4016156)).
- **Parliamentary status after the Feb-2026 election is unclear.**
  - One report says Parliament adopted the ordinance and its amendment ([digibanglatech](https://digibanglatech.news/173569)).
  - CCIA (Apr 2026) says a March-2026 revision was still pending ([CCIA PDF](https://ccianet.org/wp-content/uploads/2026/04/CCIA-Views-on-Bangladeshs-Personal-Data-Protection-Ordinance.pdf)).
  - Monitor [bdlaws.minlaw.gov.bd](https://bdlaws.minlaw.gov.bd).
- **Criticism:** broad state exemptions (s.15(4), s.24) and an authority under the PM's Office ([Prothom Alo](https://en.prothomalo.com/bangladesh/ikh9acxpg5), [privacylaws.com](https://www.privacylaws.com/reports-gateway/articles/int201/int201bangladesh/)).

**[Analysis] Product implications:**
- Act as a **processor** for tenants, with a DPA template.
- Keep consent and privacy notices in **Bangla and English**.
- Support data subject requests (export and delete per customer contact).
- Do not store NID numbers or images by default. If a tenant collects them, flag them as sensitive and keep them in-region.
- Choose hosting close to BD (Singapore or Mumbai) for latency.
- Keep an **optional BD-region or local data-centre deployment** on the enterprise roadmap in case localisation returns.
- The cross-tenant fraud network needs hashed phones, a legitimate-interest assessment and opt-out.
- The **Cyber Security Act 2026** replaced the Cyber Security Ordinance ([digibanglatech](https://digibanglatech.news/173569)). Keep abuse reporting and lawful-request procedures.

### 5.2 E-commerce rules affecting sellers (and our automations)

- **Digital Commerce Operation Guidelines 2021** ([Daily Star overview](https://www.thedailystar.net/law-our-rights/news/overview-the-digital-commerce-operation-guidelines-2021-2128871), [TBS](https://www.tbsnews.net/economy/e-commerce-cos-must-deliver-products-within-5-days-268159), [VDB Loi summary](https://vdb-loi.com/wp-content/uploads/2021/10/Bangladesh-New-Rules-for-E-Commerce-Marketplaces-Need-to-Register-Deliver-within-5-or-10-days.pdf)):
  - Delivery within **5 days** in the same city and **10 days** elsewhere after payment.
  - For products not in stock, **advance payment is capped at 10%** unless Bangladesh Bank escrow is used.
  - Handover to courier within 48 h of advance (sources say 24–72 h).
  - Refund within 7–10 days in the same payment mode.
  - Product, price, delivery charge and return policy must be displayed clearly.
- **DBID (Digital Business ID)** registration via RJSC is open to f-commerce pages using the owner's NID ([Daily Star](https://images.thedailystar.net/node/3060886), [TBS](https://www.tbsnews.net/node/450726)).
- A **Digital Commerce Authority** is still under consideration as of Aug 2026.
- Draft **Cross-Border Digital Commerce Policy 2026** would require DBID for cross-border digital commerce and local registration for platforms running ads ([TBS](https://www.tbsnews.net/bangladesh/govt-enforce-registration-foreign-digital-platforms-run-ads-bangladesh-1497896), [Financial Express](https://thefinancialexpress.com.bd/trade/govt-proposes-mandatory-local-reg-for-foreign-platforms), [Dhaka Tribune](https://www.dhakatribune.com/amp/business/416168/govt-drafts-policy-for-mandatory-registration-of)).
  - **[Analysis]** A foreign-registered Smart AI Chat entity selling to BD may eventually need DBID or local registration. Track this.
- **[Analysis] Compliance features we can ship:**
  - The AI always states the total price, including the delivery charge, before confirming.
  - The bKash advance link is capped at the delivery charge or 10% by default (configurable, with a warning).
  - Delivery-SLA timers flag orders nearing the 5/10-day limit.
  - A refund tracker.
  - A DBID field displayed on the order confirmation message.

---

## 6. Feature recommendations for BD sellers

Priority: **P0** = launch blockers for BD, **P1** = within 3 months, **P2** = later.

### P0: Core f-commerce loop
1. **Comment to inbox autopilot.**
   - Detect "price?", "দাম কত", "dam koto", "details" and "inbox" on posts and ads.
   - Send a public reply (randomised templates to avoid spam flags) plus a **private reply** with price and photos via the Messenger private-reply API.
   - Optionally hide comments that contain phone numbers.
2. **Banglish/Bangla/English AI sales agent.**
   - Product Q&A from the catalog.
   - Size and colour variants.
   - Delivery charge by zone (inside or outside Dhaka, per district).
   - Mirrors the customer's script.
   - Hands over to a human on complaint or negotiation.
   - Pauses automatically when an admin replies manually, which is a market expectation (see SSFlows).
3. **Order capture with structured address.**
   - Extract name, phone (normalised), district, thana, area and full address from text or voice.
   - Validate against courier area lists.
   - Send a confirmation summary card: "অর্ডার কনফার্ম করতে ✅ চাপুন".
4. **COD confirmation flow.**
   - After the order, send a confirmation message with buttons (Messenger, WhatsApp or SMS).
   - If there is no reply within X hours, send a reminder and then queue an **AI voice call (P1)** or a human call task.
   - Statuses: Pending, Confirmed, Ready to ship, Shipped, Delivered or Returned.
5. **Courier booking from inbox and order list.**
   - One click or bulk booking to Steadfast or Pathao (P0), then RedX (P1) and eCourier/Paperfly (P2).
   - Auto-send tracking links and status updates to the customer from courier webhooks.
   - Run a COD reconciliation report.
6. **Fraud and risk score before confirming.**
   - Courier success ratio (BDCourier API plus Steadfast score), network history, and conversation and order signals.
   - Configurable rules, for example: score below 60% requires a delivery-charge advance via bKash link.
7. **bKash payment links (advance or full prepay).**
   - Create a payment from chat via bKash PGW or an aggregator, with webhook confirmation into the order.
   - Optional "send to bKash personal/merchant number + TrxID" verification, a common informal pattern, with the TrxID captured by the AI for manual check.
8. **BDT billing for our SaaS.**
   - bKash, Nagad and card via aggregator.
   - Prepaid monthly passes plus never-expiring AI credits.
   - A free tier that matches competitors (100–300 AI replies).
   - Bangla pricing page.
9. **Bangla UI** (full i18n `bn`/`en`), Hind Siliguri, lakh formatting and ৳.

### P1: Differentiators
10. **Mobile-first, low-bandwidth agent app (PWA).**
    - Works on 3G and cheap Android phones: under 200 KB initial JS, image thumbnails, offline queue and push notifications.
    - Quick-reply macros in Bangla.
    - "Copy order to courier" in one tap.
11. **AI voice confirmation calls** in Bangla (TTS plus STT) for COD. Nabik plans this for its ৳5.5k tier.
12. **Voice note understanding** for addresses and orders, with the transcript shown to the agent.
13. **Product recognition from screenshots and photos** sent by customers, matched against the catalog. AiPraktor and SSFlows already offer this.
14. **WhatsApp click-to-chat ads and 24-h window strategy.** Broadcast and re-engagement templates with Meta BD per-message cost shown up front.
15. **CRM:**
    - Customer timeline across channels.
    - Tags (VIP, returned, fraud), lifetime COD value and refused-delivery count.
    - Segments for Eid and Boishakh campaigns.
16. **Storefront sync:** native catalog, Google Sheets, WooCommerce, Shopify, then BitCommerz and Zatiq.
17. **SMS fallback** for order confirmation and OTP (Alpha SMS or SSL Wireless).

### P2
18. **Return and refused-delivery analytics** by district, product, ad and moderator.
19. **Delivery-SLA and refund compliance timers** (DCOG 2021).
20. **Multi-courier smart routing**: pick the courier by area success rate and price.
21. **Dialect support** (Sylheti, Chittagonian) and expansion of the Banglish eval set.
22. **TikTok Shop and TikTok DM** (OmniConva already lists TikTok).
23. **Data residency option** (BD or region) for enterprise tenants.

### Suggested BD price points [Analysis]

| Plan | BDT/month | Positioning |
|---|---|---|
| Free | ৳0 | 1 page, 200 AI replies, Messenger and comments |
| Starter | ৳990 | 1 FB + 1 IG + 1 WA, 2,000 AI replies, 1 courier, 2 seats |
| Growth | ৳2,490 | 3 pages, 8,000 AI replies, all couriers, fraud score, 5 seats |
| Pro | ৳5,990 | 10 pages, 25,000 AI replies, AI calls (metered), CRM segments, 15 seats |
| Credits | ~৳0.4–0.5/reply | Never expire; this is the market norm |

Bill USD to international tenants at standard global pricing. Keep the same workspace features and select currency by billing country.

---

## Open questions and items to verify

- Exact bKash Subscription (auto-debit) onboarding criteria, and whether it is available for SaaS merchants.
- Meta's official BD per-message WhatsApp rates (post 1 Oct 2026).
- PDPO parliamentary ratification status and final localisation text.
- VAT treatment of a foreign entity selling SaaS to BD SMEs vs a BD-registered subsidiary.
- BDCourier API pricing and terms; whether Pathao or RedX will offer official risk endpoints.
- Paperfly API access.
