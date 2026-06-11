const { v4: uuidv4 } = require("uuid");
const razorpay = require("../config/razorpay");
const Order = require("../models/Order");
const Product = require("../models/Product");
const Payment = require("../models/Payment");
const Coupon = require("../models/Coupon");
const { AppError } = require("../middlewares/errorHandler");
const logger = require("../utils/logger");

// ─── POST /api/orders/create ──────────────────────────────────────────────────
// Protected by: protect + idempotency middlewares
const createOrder = async (req, res, next) => {
  try {
    const { items, couponCode } = req.body; // couponCode is optional

    if (!items || !Array.isArray(items) || items.length === 0) {
      return next(new AppError("Order must contain at least one item.", 400));
    }

    // ── 1. Validate products & calculate total ──────────────────────────────
    let totalAmount = 0;
    const orderItems = [];

    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product || !product.isActive) {
        return next(new AppError(`Product ${item.productId} not found.`, 404));
      }
      if (product.stock < item.quantity) {
        return next(new AppError(`Insufficient stock for "${product.name}".`, 400));
      }
      totalAmount += product.price * item.quantity;
      orderItems.push({
        product: product._id,
        name: product.name,
        price: product.price,
        quantity: item.quantity,
      });
    }

    // ── 2. Apply coupon if provided ──────────────────────────────────────────
    let discountAmount = 0;
    let appliedCoupon = null;

    if (couponCode) {
      const coupon = await Coupon.findOne({ code: couponCode.toUpperCase() });

      if (!coupon) return next(new AppError("Invalid coupon code.", 404));
      if (!coupon.isActive) return next(new AppError("Coupon is not active.", 400));
      if (coupon.expiresAt && new Date() > coupon.expiresAt) {
        return next(new AppError("Coupon has expired.", 400));
      }
      if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
        return next(new AppError("Coupon usage limit reached.", 400));
      }
      const alreadyUsed = coupon.usedBy.some(
        (id) => id.toString() === req.user._id.toString()
      );
      if (alreadyUsed) return next(new AppError("You have already used this coupon.", 400));
      if (totalAmount < coupon.minOrderAmount) {
        return next(new AppError(`Minimum order of ₹${coupon.minOrderAmount} required.`, 400));
      }

      if (coupon.type === "percentage") {
        discountAmount = Math.round((totalAmount * coupon.discount) / 100);
        if (coupon.maxDiscountAmount) {
          discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
        }
      } else {
        discountAmount = coupon.discount;
      }

      discountAmount = Math.min(discountAmount, totalAmount);
      appliedCoupon = coupon;
    }

    const finalAmount = totalAmount - discountAmount;

    // ── 3. Generate idempotency key ──────────────────────────────────────────
    const idempotencyKey = req.headers["idempotency-key"] || uuidv4();

    // ── 4. Create Razorpay order ─────────────────────────────────────────────
    const amountInPaise = Math.round(finalAmount * 100);

    const razorpayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `rcpt_${Date.now()}`,
      notes: {
        userId: req.user._id.toString(),
        userEmail: req.user.email,
        couponCode: couponCode || "none",
      },
    });

    logger.info(`Razorpay order created: ${razorpayOrder.id}`);

    // ── 5. Persist order in DB ───────────────────────────────────────────────
    const order = await Order.create({
      user: req.user._id,
      items: orderItems,
      totalAmount: finalAmount,
      originalAmount: totalAmount,
      discountAmount,
      couponCode: appliedCoupon ? appliedCoupon.code : null,
      razorpayOrderId: razorpayOrder.id,
      idempotencyKey,
      status: "pending",
    });

    // ── 6. Mark coupon as used ───────────────────────────────────────────────
    if (appliedCoupon) {
      await Coupon.findByIdAndUpdate(appliedCoupon._id, {
        $inc: { usedCount: 1 },
        $push: { usedBy: req.user._id },
      });
      logger.info(`Coupon ${appliedCoupon.code} marked used by ${req.user._id}`);
    }

    // ── 7. Create Payment record ─────────────────────────────────────────────
    await Payment.create({
      order: order._id,
      user: req.user._id,
      razorpayOrderId: razorpayOrder.id,
      amount: amountInPaise,
      currency: "INR",
      status: "created",
    });

    res.status(201).json({
      success: true,
      message: "Order created successfully.",
      order: {
        orderId: order._id,
        razorpayOrderId: razorpayOrder.id,
        amount: amountInPaise,
        currency: "INR",
        keyId: process.env.RAZORPAY_KEY_ID,
        originalAmount: totalAmount,
        discountAmount,
        finalAmount,
        couponApplied: appliedCoupon ? appliedCoupon.code : null,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/orders/my ───────────────────────────────────────────────────────
const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate("items.product", "name image")
      .sort("-createdAt");

    res.status(200).json({ success: true, count: orders.length, orders });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/orders/:id ──────────────────────────────────────────────────────
const getOrder = async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id })
      .populate("items.product", "name image price");

    if (!order) return next(new AppError("Order not found.", 404));

    res.status(200).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

module.exports = { createOrder, getMyOrders, getOrder };
