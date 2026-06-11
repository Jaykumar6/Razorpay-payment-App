const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true,
  },
  name: String,   // snapshot at time of order
  price: Number,  // snapshot at time of order
  quantity: {
    type: Number,
    required: true,
    min: 1,
  },
});

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    items: [orderItemSchema],
    totalAmount: {
      type: Number,
      required: true,
    },
    // ── Coupon ─────────────────────────────────────────────────────────────
    couponCode: {
      type: String,
      default: null,
    },
    originalAmount: {
      type: Number,
      default: null,
    },
    discountAmount: {
      type: Number,
      default: 0,
    },
    // Razorpay order ID returned from /v1/orders
    razorpayOrderId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
      index: true,
    },
    // ── Idempotency ────────────────────────────────────────────────────────
    // Unique key per checkout attempt prevents duplicate Razorpay orders
    idempotencyKey: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },
    notes: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
