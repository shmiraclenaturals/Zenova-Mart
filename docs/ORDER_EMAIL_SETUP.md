# Zenova Mart — New Order Email Notification & Webhook Setup Guide

This guide explains how to activate automatic email notifications for every new **Firebase Firestore** order (`orders` collection in database `ai-studio-f0767b9e-49c8-4714-a221-b16e7c44ffc5`).

---

## What Is Already Implemented

| File | Purpose |
| --- | --- |
| `server/orderEmailNotifier.ts` | Validates order payloads, escapes HTML, builds branded HTML + plain-text order emails (customer name, phone, city, address, notes, items, subtotal, delivery fee, total PKR), prevents duplicates (24h per `orderId`), and sends via **SendGrid API** or **Nodemailer SMTP**. |
| `server.ts` | Exposes `POST /api/orders/notify` (rate-limited, same-origin checkout trigger), `POST /api/webhooks/order-sync` (HMAC-SHA256 signed webhook), and `GET /api/admin/email-status` (admin-only status check). |
| `src/services/firestoreService.ts` | Inside `createCodOrder()`, triggers `POST /api/orders/notify` non-blockingly immediately after saving the order to Firestore (checkout never fails even if email keys are not yet configured). |
| `worker.ts` | Supports `POST /api/orders/notify` and HMAC-signed `POST /api/webhooks/order-sync` on Cloudflare (`https://zenovamart.indevs.in/`) via SendGrid HTTP API. |
| `.env.example` | Lists all required environment variable placeholders. |

---

## Required Credentials

Set these in **AI Studio Secrets** (for preview/Node server) and/or **Cloudflare Worker Secrets** (`wrangler secret put <NAME>` for `https://zenovamart.indevs.in/`).

### Common (Always Required)
| Variable | Description | Example |
| --- | --- | --- |
| `ORDER_NOTIFY_EMAIL` | Destination inbox that receives every new order summary | `alijang6629@gmail.com` |
| `EMAIL_FROM` | Verified sender address | `orders@zenovamart.indevs.in` or your Gmail address |
| `WEBHOOK_SECRET` | Random shared secret (32+ chars) for signing `/api/webhooks/order-sync` calls | Generate with `openssl rand -hex 32` |

### Option A — SendGrid API (Recommended for Both Node & Cloudflare)
| Variable | Description |
| --- | --- |
| `SENDGRID_API_KEY` | SendGrid API key with **Mail Send** permission (`SG.xxx`) |
| `EMAIL_PROVIDER` | Optional: set to `sendgrid` (auto-detected if `SENDGRID_API_KEY` is present) |

### Option B — Nodemailer SMTP (Node/Express Server Only — e.g. Gmail App Password)
| Variable | Description | Example |
| --- | --- | --- |
| `SMTP_HOST` | SMTP server host | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP port | `465` (SSL) or `587` (STARTTLS) |
| `SMTP_SECURE` | `true` for port `465`, `false` for `587` | `true` |
| `SMTP_USER` | SMTP username / Gmail address | `youraccount@gmail.com` |
| `SMTP_PASS` | 16-character Gmail **App Password** (not your login password) | `abcd efgh ijkl mnop` |
| `EMAIL_PROVIDER` | Optional: set to `nodemailer` | `nodemailer` |

---

## Step-by-Step Setup

### 1. Choose Your Email Service
- **SendGrid (Recommended):**
  1. Sign up at SendGrid → **Settings → Sender Authentication** → verify your `EMAIL_FROM` address or domain.
  2. Go to **Settings → API Keys → Create API Key** → choose **Restricted Access** with **Mail Send: Full Access**.
  3. Copy the generated key into `SENDGRID_API_KEY`.
- **Gmail + Nodemailer:**
  1. Enable **2-Step Verification** on your Google account.
  2. Go to **Google Account → Security → App passwords** → create an app password for **Mail**.
  3. Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=<your-gmail>`, `SMTP_PASS=<16-char-app-password>`, `EMAIL_FROM=<your-gmail>`.

### 2. Add Credentials to Your Environment
- **In Google AI Studio / Node server:** Add `ORDER_NOTIFY_EMAIL`, `EMAIL_FROM`, `WEBHOOK_SECRET`, and either `SENDGRID_API_KEY` or the `SMTP_*` variables under **Settings → Secrets**.
- **On Cloudflare (`https://zenovamart.indevs.in/`):** Run:
  ```bash
  npx wrangler secret put ORDER_NOTIFY_EMAIL
  npx wrangler secret put EMAIL_FROM
  npx wrangler secret put SENDGRID_API_KEY
  npx wrangler secret put WEBHOOK_SECRET
  npx wrangler deploy
  ```
  *(Note: Cloudflare Workers use the SendGrid HTTP API directly; raw TCP SMTP/Nodemailer runs on the Node/Express server.)*

### 3. Optional Database-Level Trigger (Firebase Cloud Function)
Checkout already notifies `/api/orders/notify` automatically. If you also want Firestore itself to fire `/api/webhooks/order-sync` even for orders inserted directly into the database (requires Firebase **Blaze** plan):

```ts
// functions/src/index.ts (separate Firebase Functions project)
import crypto from 'crypto';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';

export const onNewOrderEmailWebhook = onDocumentCreated(
  {
    document: 'orders/{orderId}',
    database: 'ai-studio-f0767b9e-49c8-4714-a221-b16e7c44ffc5',
    secrets: ['WEBHOOK_SECRET'],
  },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const payload = JSON.stringify({
      orderId: event.params.orderId,
      orderCode: data.orderCode,
      customerName: data.customerName,
      phone: data.phone,
      city: data.city,
      address: data.address,
      notes: data.notes || '',
      paymentMethod: data.paymentMethod || 'COD',
      channel: data.channel || 'cod_checkout',
      status: data.status || 'Pending',
      items: (data.items || []).map((it: Record<string, unknown>) => ({
        productId: it.productId,
        title: it.title,
        pricePkr: it.pricePkr,
        quantity: it.quantity,
        color: it.color || '',
      })),
      subtotalPkr: data.subtotalPkr,
      deliveryFeePkr: data.deliveryFeePkr,
      totalPkr: data.totalPkr,
      createdAtIso: new Date().toISOString(),
    });

    const timestamp = String(Math.floor(Date.now() / 1000));
    const secret = process.env.WEBHOOK_SECRET || '';
    const signature =
      'sha256=' +
      crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');

    await fetch('https://zenovamart.indevs.in/api/webhooks/order-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Zenova-Timestamp': timestamp,
        'X-Zenova-Signature': signature,
      },
      body: payload,
    });
  }
);
```

### 4. Test the Signed Webhook Manually
```bash
TS=$(date +%s)
BODY='{"orderId":"ord-test-123","orderCode":"ZM-TEST1","customerName":"Test Buyer","phone":"03001234567","city":"Lahore","address":"Model Town","paymentMethod":"COD","channel":"cod_checkout","status":"Pending","items":[{"productId":"p1","title":"Demo Item","pricePkr":1500,"quantity":2,"color":"Black"}],"subtotalPkr":3000,"deliveryFeePkr":250,"totalPkr":3250}'
SIG="sha256=$(printf '%s.%s' "$TS" "$BODY" | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" -hex | awk '{print $2}')"

curl -X POST https://zenovamart.indevs.in/api/webhooks/order-sync \
  -H "Content-Type: application/json" \
  -H "X-Zenova-Timestamp: $TS" \
  -H "X-Zenova-Signature: $SIG" \
  -d "$BODY"
```

---

## Security Protections Included
- **No hardcoded credentials:** API keys, SMTP passwords, and webhook secrets live strictly in server-side environment variables.
- **No open relay:** Recipient (`ORDER_NOTIFY_EMAIL`) and sender (`EMAIL_FROM`) are locked on the server and never accepted from client requests.
- **Webhook integrity & replay protection:** `/api/webhooks/order-sync` verifies HMAC-SHA256 signatures in constant time with a ±5-minute timestamp window.
- **HTML & header escaping:** All customer fields are HTML-escaped and stripped of line breaks in email subjects.
- **Rate limiting & deduplication:** `/api/orders/notify` enforces per-IP limits and skips duplicate emails for the same `orderId`.
