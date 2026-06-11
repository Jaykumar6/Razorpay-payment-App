const mongoose = require("mongoose");
const Coupon = require("./models/Coupon");
require("dotenv").config();

async function seedCoupons() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    await Coupon.deleteMany({});

    await Coupon.insertMany([
      {
        code: "SAVE10",
        type: "percentage",
        discount: 10,
        description: "10% off on all orders",
        isActive: true,
      },
      {
        code: "FLAT200",
        type: "flat",
        discount: 200,
        minOrderAmount: 999,
        description: "₹200 off on orders above ₹999",
        isActive: true,
      },
      {
        code: "WELCOME50",
        type: "percentage",
        discount: 50,
        maxDiscountAmount: 500,
        description: "50% off up to ₹500",
        isActive: true,
      },
      {
        code: "PAYFLOW",
        type: "flat",
        discount: 100,
        description: "₹100 off on all orders",
        isActive: true,
      },
    ]);

    console.log("✅ Coupons seeded successfully");
    process.exit();
  } catch (error) {
    console.error("❌ Error seeding coupons:", error);
    process.exit(1);
  }
}

seedCoupons();