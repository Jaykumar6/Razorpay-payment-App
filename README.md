# ⚡ PayFlow — Razorpay Payment App

A production-grade full-stack payment application built with **Node.js + Express + MongoDB + Razorpay**. Covers authentication, payment gateway integration, webhooks, security, and idempotency.

---

## 📁 Project Structure

```
project/
├── controllers/
│   ├── auth.controller.js       # Signup, login, getMe
│   ├── product.controller.js    # CRUD + seed demo products
│   ├── order.controller.js      # Create Razorpay order (with idempotency)
│   ├── payment.controller.js    # Verify signature, record failure
│   └── webhook.controller.js    # Handle Razorpay events (captured/failed/refund)
│
├── routes/
│   ├── auth.routes.js
│   ├── product.routes.js
│   ├── order.routes.js
│   ├── payment.routes.js
│   └── webhook.routes.js        # Raw body parser for HMAC verification
│
├── models/
│   ├── User.js                  # bcrypt password hashing
│   ├── Product.js               # Catalog with stock
│   ├── Order.js                 # Order lifecycle + idempotencyKey field
│   ├── Payment.js               # Full Razorpay payment details + webhook log
│   └── IdempotencyKey.js        # 24h TTL cache for safe retries
│
├── middlewares/
│   ├── auth.js                  # JWT protect + restrictTo(role)
│   ├── errorHandler.js          # AppError class + global handler
│   ├── idempotency.js           # ← Idempotency middleware (key piece)
│   ├── rateLimiter.js           # Auth, API, payment limiters
│   └── requestLogger.js         # Winston request logging
│
├── config/
│   ├── db.js                    # Mongoose connection
│   └── razorpay.js              # Razorpay SDK singleton
│
├── utils/
│   └── logger.js                # Winston logger
│
├── public/                      # Frontend (HTML/CSS/JS)
│   ├── index.html               # Landing page
│   ├── css/style.css
│   ├── js/app.js                # Shared utils (auth, cart, API helper, toast)
│   └── pages/
│       ├── login.html
│       ├── register.html
│       ├── shop.html
│       ├── checkout.html        # Razorpay checkout integration
│       ├── orders.html
│       ├── success.html
│       └── failure.html
│
├── server.js                    # App entry point
├── .env.example
└── package.json
```

---

## 🚀 Quick Start

### 1. Install dependencies

```bash
cd razorpay-payment-app
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/razorpay_app
JWT_SECRET=your_super_secret_key
RAZORPAY_KEY_ID=rzp_test_XXXXXXXXXX
RAZORPAY_KEY_SECRET=your_razorpay_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret   # from Razorpay dashboard
CLIENT_URL=http://localhost:5000
```

> Get your **test** API keys from [Razorpay Dashboard → Settings → API Keys](https://dashboard.razorpay.com/app/keys)

### 3. Run the app

```bash
# Development (auto-restart)
npm run dev

# Production
npm start
```

Open **http://localhost:5000**

### 4. Seed demo products

Register/login as any user, then in the Shop page click **"Seed Demo Products"**.  
*(The seed endpoint is admin-only in the route — change `restrictTo("admin")` to remove restriction for testing.)*

Or via curl:
```bash
curl -X POST http://localhost:5000/api/products/seed \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## 🔄 Full Payment Flow

```
User Signup/Login          → POST /api/auth/register | /login
        ↓
Browse Products            → GET  /api/products
        ↓
Add to Cart                → (localStorage)
        ↓
Create Order               → POST /api/orders/create
  ├── Idempotency check     (blocks duplicate orders on retry)
  ├── Validate products     (stock, price snapshot)
  ├── razorpay.orders.create()
  └── Save Order + Payment record (status: created)
        ↓
Frontend opens Razorpay    → new Razorpay({ order_id }).open()
        ↓
User pays (UPI/Card/etc.)
        ↓
Razorpay returns           → { razorpay_order_id, payment_id, signature }
        ↓
Verify Signature           → POST /api/payments/verify
  ├── HMAC-SHA256 check     crypto.timingSafeEqual()
  ├── Update Payment → captured
  ├── Update Order   → paid
  └── Decrement stock
        ↓
Success page               → /success?order=...&payment=...

(Async) Razorpay Webhook   → POST /api/webhook/razorpay
  ├── Verify X-Razorpay-Signature
  ├── Append to Payment.webhookEvents (audit log)
  └── Handle: captured / failed / refund.created
```

---

## 🔁 Idempotency — How It Works

Idempotency prevents **duplicate order creation** when a client retries a request (network error, timeout, double-click).

### Client side
Send a unique `Idempotency-Key` header with every order creation request:

```javascript
const idempotencyKey = `checkout_${Date.now()}_${crypto.randomUUID()}`;

fetch("/api/orders/create", {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${token}`,
    "Content-Type": "application/json",
    "Idempotency-Key": idempotencyKey,   // ← required
  },
  body: JSON.stringify({ items }),
});
```

### Server side (`middlewares/idempotency.js`)

1. On **first request**: processes normally, caches `{ responseBody, statusCode }` in MongoDB with a 24h TTL.
2. On **retry with same key**: returns the cached response immediately — no new Razorpay order is created.
3. **Race condition safe**: uses MongoDB's unique index on `key`; if two simultaneous requests arrive, only one writes; the other gets `11000` duplicate key error and is silently ignored.

```
Client retry #1 ──────→ [idempotency middleware] ──→ createOrder() → cache response
Client retry #2 ──────→ [idempotency middleware] ──→ return cached response ← no DB/Razorpay call
```

### IdempotencyKey model TTL
```js
expiresAt: {
  type: Date,
  default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
  index: { expireAfterSeconds: 0 },  // MongoDB auto-deletes after 24h
}
```

---

## 🔒 Security Features

| Layer | Mechanism |
|---|---|
| Passwords | bcrypt with 12 salt rounds |
| Auth tokens | JWT (HS256), 7-day expiry |
| Razorpay verification | HMAC-SHA256 signature + `crypto.timingSafeEqual` (timing-safe) |
| Webhook verification | `X-Razorpay-Signature` HMAC check |
| HTTP headers | `helmet` (CSP, HSTS, X-Frame-Options, etc.) |
| Rate limiting | 10 auth/15min, 100 API/15min, 5 payments/min |
| Body size | `express.json({ limit: '10kb' })` |
| Error leakage | Stack traces only in `NODE_ENV=development` |

---

## 📬 Webhooks Setup

1. In **Razorpay Dashboard → Settings → Webhooks**, add:
   - URL: `https://your-domain.com/api/webhook/razorpay`
   - Events: `payment.captured`, `payment.failed`, `refund.created`
   - Set a **Webhook Secret** and add it to `.env` as `RAZORPAY_WEBHOOK_SECRET`

2. For local testing, use [ngrok](https://ngrok.com/):
```bash
ngrok http 5000
# Use the https URL in Razorpay dashboard
```

---

## 🗄️ Database Design

### User
```
_id, name, email (unique), password (hashed), role, isActive, timestamps
```

### Product
```
_id, name, description, price (INR), category, stock, image, isActive, timestamps
```

### Order
```
_id, user(ref), items[{product, name(snapshot), price(snapshot), quantity}],
totalAmount, razorpayOrderId(unique), status(pending|paid|failed|refunded),
idempotencyKey(unique), timestamps
```

### Payment
```
_id, order(ref), user(ref), razorpayOrderId, razorpayPaymentId(unique),
razorpaySignature, status(created|captured|failed|refunded),
amount(paise), currency, method, errorCode, errorDescription,
webhookEvents[{event, receivedAt, payload}], timestamps
```

### IdempotencyKey
```
_id, key(unique), user(ref), route, responseBody, statusCode,
expiresAt(TTL 24h), timestamps
```

---

## 🧪 Test Cards (Razorpay Test Mode)

| Card | Number | CVV | Expiry |
|---|---|---|---|
| Visa (success) | 4111 1111 1111 1111 | any | any future |
| Mastercard | 5267 3181 8797 5449 | any | any future |
| Failed payment | 4000 0000 0000 0002 | any | any future |

**UPI Test:** Use `success@razorpay` for success, `failure@razorpay` for failure.

---

## 📡 API Reference

### Auth
```
POST /api/auth/register    { name, email, password }
POST /api/auth/login       { email, password }
GET  /api/auth/me          (protected)
```

### Products
```
GET  /api/products
GET  /api/products/:id
POST /api/products/seed    (admin)
```

### Orders
```
POST /api/orders/create    (protected + idempotency) { items: [{productId, quantity}] }
GET  /api/orders/my        (protected)
GET  /api/orders/:id       (protected)
```

### Payments
```
POST /api/payments/verify  (protected) { razorpay_order_id, razorpay_payment_id, razorpay_signature }
POST /api/payments/failure (protected) { razorpay_order_id, error }
GET  /api/payments/my      (protected)
```

### Webhook
```
POST /api/webhook/razorpay  (raw body, X-Razorpay-Signature header)
```
