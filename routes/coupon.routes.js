const express = require("express");
const {
  applyCoupon,
  createCoupon,
  getAllCoupons,
  deleteCoupon,
  toggleCoupon,
  seedCoupons,
} = require("../controllers/coupon.controller");
const { protect, restrictTo } = require("../middlewares/auth");
const { apiLimiter } = require("../middlewares/rateLimiter");

const router = express.Router();

// ─── Public (authenticated users) ────────────────────────────────────────────
router.post("/apply", protect, apiLimiter, applyCoupon);

// ─── Admin only ───────────────────────────────────────────────────────────────
router.post("/create", protect, restrictTo("admin"), createCoupon);
router.post("/seed", protect, restrictTo("admin"), seedCoupons);
router.get("/", protect, restrictTo("admin"), getAllCoupons);
router.delete("/:code", protect, restrictTo("admin"), deleteCoupon);
router.patch("/:code/toggle", protect, restrictTo("admin"), toggleCoupon);

module.exports = router;
