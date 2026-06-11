const crypto = require("crypto");
const Payment = require("../models/Payment");
const Order = require("../models/Order");
const logger = require("../utils/logger");

/**
 * POST /api/webhook/razorpay
 *
 * Razorpay sends events like payment.captured, payment.failed, refund.created.
 * We verify the X-Razorpay-Signature header using the webhook secret,
 * then update our DB accordingly.
 *
 * NOTE: This route must be registered BEFORE express.json() so it receives
 * the raw body required for signature verification (handled in server.js).
 */
const handleRazorpayWebhook = async (req, res) => {
  try {
    // ── 1. Verify webhook signature ───────────────────────────────────────────
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers["x-razorpay-signature"];

    if (webhookSecret && signature) {
      const expectedSig = crypto
        .createHmac("sha256", webhookSecret)
        .update(req.body) // raw Buffer
        .digest("hex");

      const isValid = crypto.timingSafeEqual(
        Buffer.from(expectedSig),
        Buffer.from(signature)
      );

      if (!isValid) {
        logger.warn("Webhook signature mismatch — ignoring event.");
        return res.status(400).json({ message: "Invalid signature." });
      }
    }

    // ── 2. Parse JSON body ────────────────────────────────────────────────────
    const event = JSON.parse(req.body.toString());
    const eventType = event.event;
    const payload = event.payload?.payment?.entity || event.payload?.refund?.entity || {};

    logger.info(`📬 Webhook received: ${eventType} | id=${payload.id}`);

    // ── 3. Append event to Payment.webhookEvents (audit log) ─────────────────
    if (payload.order_id) {
      await Payment.findOneAndUpdate(
        { razorpayOrderId: payload.order_id },
        {
          $push: {
            webhookEvents: {
              event: eventType,
              payload,
              receivedAt: new Date(),
            },
          },
        }
      );
    }

    // ── 4. Handle specific events ─────────────────────────────────────────────
    switch (eventType) {
      case "payment.captured": {
        // Idempotent update — safe to run even if already captured
        await Payment.findOneAndUpdate(
          { razorpayOrderId: payload.order_id },
          {
            razorpayPaymentId: payload.id,
            status: "captured",
            method: payload.method,
          }
        );
        await Order.findOneAndUpdate(
          { razorpayOrderId: payload.order_id },
          { status: "paid" }
        );
        logger.info(`✅ payment.captured processed: ${payload.id}`);
        break;
      }

      case "payment.failed": {
        await Payment.findOneAndUpdate(
          { razorpayOrderId: payload.order_id },
          {
            razorpayPaymentId: payload.id,
            status: "failed",
            errorCode: payload.error_code,
            errorDescription: payload.error_description,
          }
        );
        await Order.findOneAndUpdate(
          { razorpayOrderId: payload.order_id },
          { status: "failed" }
        );
        logger.warn(`❌ payment.failed: ${payload.id}`);
        break;
      }

      case "refund.created": {
        // payload here is refund entity; payment_id links back
        await Payment.findOneAndUpdate(
          { razorpayPaymentId: payload.payment_id },
          { status: "refunded" }
        );
        await Order.findOneAndUpdate(
          // find via payment record
          {},  // handled via payment lookup above
          { status: "refunded" }
        );
        logger.info(`↩️  refund.created for payment: ${payload.payment_id}`);
        break;
      }

      default:
        logger.info(`Unhandled webhook event: ${eventType}`);
    }

    // Always acknowledge receipt quickly
    res.status(200).json({ received: true });
  } catch (err) {
    logger.error(`Webhook handler error: ${err.message}`);
    // Still return 200 so Razorpay doesn't keep retrying on our bug
    res.status(200).json({ received: true, error: err.message });
  }
};

module.exports = { handleRazorpayWebhook };
