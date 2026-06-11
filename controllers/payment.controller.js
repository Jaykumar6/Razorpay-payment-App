const crypto = require("crypto");
const Payment = require("../models/Payment");
const Order = require("../models/Order");
const Product = require("../models/Product");
const { AppError } = require("../middlewares/errorHandler");
const logger = require("../utils/logger");

// ─── POST /api/payments/verify ────────────────────────────────────────────────
// Called by frontend AFTER Razorpay checkout succeeds
const verifyPayment = async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return next(new AppError("Missing payment verification fields.", 400));
    }

    // ── 1. Verify HMAC-SHA256 signature ──────────────────────────────────────
    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    const isValid = crypto.timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(razorpay_signature)
    );

    if (!isValid) {
      logger.warn(`Invalid payment signature for order: ${razorpay_order_id}`);
      // Update payment record to failed
      await Payment.findOneAndUpdate(
        { razorpayOrderId: razorpay_order_id },
        { status: "failed", errorDescription: "Invalid signature" }
      );
      return next(new AppError("Payment verification failed. Invalid signature.", 400));
    }

    // ── 2. Fetch order from DB ────────────────────────────────────────────────
    const order = await Order.findOne({ razorpayOrderId: razorpay_order_id });
    if (!order) return next(new AppError("Order not found.", 404));

    // Guard: don't process an already-paid order
    if (order.status === "paid") {
      return res.status(200).json({ success: true, message: "Payment already recorded.", orderId: order._id });
    }

    // ── 3. Update Payment record ──────────────────────────────────────────────
    const payment = await Payment.findOneAndUpdate(
      { razorpayOrderId: razorpay_order_id },
      {
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        status: "captured",
      },
      { new: true }
    );

    // ── 4. Update Order status ────────────────────────────────────────────────
    order.status = "paid";
    await order.save();

    // ── 5. Decrement product stock ────────────────────────────────────────────
    for (const item of order.items) {
      await Product.findByIdAndUpdate(item.product, {
        $inc: { stock: -item.quantity },
      });
    }

    logger.info(`✅ Payment verified & captured: ${razorpay_payment_id}`);

    res.status(200).json({
      success: true,
      message: "Payment verified successfully.",
      orderId: order._id,
      paymentId: payment._id,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/payments/failure ───────────────────────────────────────────────
// Called by frontend when Razorpay checkout reports failure
const recordFailure = async (req, res, next) => {
  try {
    const { razorpay_order_id, error } = req.body;

    if (razorpay_order_id) {
      await Payment.findOneAndUpdate(
        { razorpayOrderId: razorpay_order_id },
        {
          status: "failed",
          errorCode: error?.code,
          errorDescription: error?.description,
        }
      );
      await Order.findOneAndUpdate({ razorpayOrderId: razorpay_order_id }, { status: "failed" });
    }

    res.status(200).json({ success: true, message: "Failure recorded." });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/payments/my ─────────────────────────────────────────────────────
const getMyPayments = async (req, res, next) => {
  try {
    const payments = await Payment.find({ user: req.user._id })
      .populate("order", "items totalAmount status")
      .sort("-createdAt");

    res.status(200).json({ success: true, count: payments.length, payments });
  } catch (err) {
    next(err);
  }
};

module.exports = { verifyPayment, recordFailure, getMyPayments };
