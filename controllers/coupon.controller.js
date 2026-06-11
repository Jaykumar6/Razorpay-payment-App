const Coupon = require("../models/Coupon");
const { AppError } = require("../middlewares/errorHandler");
const logger = require("../utils/logger");

// ─── POST /api/coupons/apply ──────────────────────────────────────────────────
// Validates coupon and returns discount amount (does NOT mark as used yet)
// Coupon is marked used only after successful payment in order controller
const applyCoupon = async (req, res, next) => {
  try {
    const { code, orderAmount } = req.body;

    if (!code) return next(new AppError("Coupon code is required.", 400));
    if (!orderAmount || orderAmount <= 0) {
      return next(new AppError("Valid order amount is required.", 400));
    }

    const coupon = await Coupon.findOne({ code: code.toUpperCase() });

    // ── Existence check ───────────────────────────────────────────────────────
    if (!coupon) return next(new AppError("Invalid coupon code.", 404));

    // ── Active check ──────────────────────────────────────────────────────────
    if (!coupon.isActive) {
      return next(new AppError("This coupon is no longer active.", 400));
    }

    // ── Expiry check ──────────────────────────────────────────────────────────
    if (coupon.expiresAt && new Date() > coupon.expiresAt) {
      return next(new AppError("This coupon has expired.", 400));
    }

    // ── Max uses check ────────────────────────────────────────────────────────
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
      return next(new AppError("This coupon has reached its usage limit.", 400));
    }

    // ── Already used by this user ─────────────────────────────────────────────
    const alreadyUsed = coupon.usedBy.some(
      (id) => id.toString() === req.user._id.toString()
    );
    if (alreadyUsed) {
      return next(new AppError("You have already used this coupon.", 400));
    }

    // ── Minimum order amount check ────────────────────────────────────────────
    if (orderAmount < coupon.minOrderAmount) {
      return next(
        new AppError(
          `Minimum order amount of ₹${coupon.minOrderAmount.toLocaleString("en-IN")} required for this coupon.`,
          400
        )
      );
    }

    // ── Calculate discount ────────────────────────────────────────────────────
    let discountAmount = 0;

    if (coupon.type === "percentage") {
      discountAmount = Math.round((orderAmount * coupon.discount) / 100);
      // Apply max discount cap if set
      if (coupon.maxDiscountAmount) {
        discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
      }
    } else {
      // flat
      discountAmount = coupon.discount;
    }

    // Discount cannot exceed order amount
    discountAmount = Math.min(discountAmount, orderAmount);

    const finalAmount = orderAmount - discountAmount;

    logger.info(`Coupon applied: ${code} by user ${req.user._id} | discount: ₹${discountAmount}`);

    res.status(200).json({
      success: true,
      message: "Coupon applied successfully!",
      coupon: {
        code: coupon.code,
        type: coupon.type,
        discount: coupon.discount,
        description: coupon.description,
      },
      discountAmount,
      finalAmount,
      originalAmount: orderAmount,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/coupons/create (admin) ─────────────────────────────────────────
const createCoupon = async (req, res, next) => {
  try {
    const coupon = await Coupon.create(req.body);
    res.status(201).json({ success: true, message: "Coupon created.", coupon });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/coupons (admin) ─────────────────────────────────────────────────
const getAllCoupons = async (req, res, next) => {
  try {
    const coupons = await Coupon.find().sort("-createdAt");
    res.status(200).json({ success: true, count: coupons.length, coupons });
  } catch (err) {
    next(err);
  }
};

// ─── DELETE /api/coupons/:code (admin) ────────────────────────────────────────
const deleteCoupon = async (req, res, next) => {
  try {
    const coupon = await Coupon.findOneAndDelete({
      code: req.params.code.toUpperCase(),
    });
    if (!coupon) return next(new AppError("Coupon not found.", 404));
    res.status(200).json({ success: true, message: "Coupon deleted." });
  } catch (err) {
    next(err);
  }
};

// ─── PATCH /api/coupons/:code/toggle (admin) ──────────────────────────────────
const toggleCoupon = async (req, res, next) => {
  try {
    const coupon = await Coupon.findOne({ code: req.params.code.toUpperCase() });
    if (!coupon) return next(new AppError("Coupon not found.", 404));
    coupon.isActive = !coupon.isActive;
    await coupon.save();
    res.status(200).json({
      success: true,
      message: `Coupon ${coupon.isActive ? "activated" : "deactivated"}.`,
      isActive: coupon.isActive,
    });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/coupons/seed (admin) — seed demo coupons ───────────────────────
const seedCoupons = async (req, res, next) => {
  try {
    await Coupon.deleteMany({});
    const demos = [
      {
        code: "SAVE10",
        type: "percentage",
        discount: 10,
        description: "10% off on all orders",
        minOrderAmount: 0,
        maxUses: 100,
      },
      {
        code: "FLAT200",
        type: "flat",
        discount: 200,
        description: "Flat ₹200 off on orders above ₹999",
        minOrderAmount: 999,
        maxUses: 50,
      },
      {
        code: "WELCOME50",
        type: "percentage",
        discount: 50,
        maxDiscountAmount: 500,
        description: "50% off (max ₹500) — Welcome offer!",
        minOrderAmount: 0,
        maxUses: 1,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      },
      {
        code: "PAYFLOW",
        type: "flat",
        discount: 100,
        description: "₹100 off — No minimum order",
        minOrderAmount: 0,
        maxUses: null, // unlimited
      },
    ];
    const coupons = await Coupon.insertMany(demos);
    res.status(201).json({
      success: true,
      message: "Demo coupons seeded.",
      count: coupons.length,
      codes: coupons.map((c) => c.code),
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  applyCoupon,
  createCoupon,
  getAllCoupons,
  deleteCoupon,
  toggleCoupon,
  seedCoupons,
};
