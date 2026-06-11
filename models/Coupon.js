const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, "Coupon code is required"],
      unique: true,
      uppercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["percentage", "flat"],
      required: true,
    },
    discount: {
      type: Number,
      required: true,
      min: [1, "Discount must be at least 1"],
    },
    // For percentage type, max discount cap in rupees (optional)
    maxDiscountAmount: {
      type: Number,
      default: null,
    },
    // Minimum cart value to apply coupon
    minOrderAmount: {
      type: Number,
      default: 0,
    },
    // Total number of times coupon can be used (null = unlimited)
    maxUses: {
      type: Number,
      default: null,
    },
    // How many times it has been used
    usedCount: {
      type: Number,
      default: 0,
    },
    // Track which users have used this coupon (prevents reuse)
    usedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    expiresAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    description: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// ─── Virtual: check if coupon is expired ─────────────────────────────────────
couponSchema.virtual("isExpired").get(function () {
  if (!this.expiresAt) return false;
  return new Date() > this.expiresAt;
});

// ─── Virtual: check if max uses reached ──────────────────────────────────────
couponSchema.virtual("isExhausted").get(function () {
  if (!this.maxUses) return false;
  return this.usedCount >= this.maxUses;
});

const Coupon = mongoose.model("Coupon", couponSchema);

async function seedDefaultCoupons() {
  try {
    const coupons = [
      {
        code: "SAVE10",
        type: "percentage",
        discount: 10,
        description: "10% off on all orders",
      },
      {
        code: "FLAT200",
        type: "flat",
        discount: 200,
        minOrderAmount: 999,
        description: "₹200 off on orders above ₹999",
      },
      {
        code: "WELCOME50",
        type: "percentage",
        discount: 50,
        maxDiscountAmount: 500,
        description: "50% off up to ₹500",
      },
      {
        code: "PAYFLOW",
        type: "flat",
        discount: 100,
        description: "₹100 off with no minimum order",
      },
    ];

    for (const coupon of coupons) {
      await Coupon.updateOne(
        { code: coupon.code },
        { $setOnInsert: coupon },
        { upsert: true }
      );
    }
  } catch (err) {
    console.error("Coupon seed error:", err.message);
  }
}

seedDefaultCoupons();



module.exports = mongoose.model("Coupon", couponSchema);
