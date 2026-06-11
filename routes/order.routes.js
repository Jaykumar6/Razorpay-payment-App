const express = require("express");
const { createOrder, getMyOrders, getOrder } = require("../controllers/order.controller");
const { protect } = require("../middlewares/auth");
const { idempotency } = require("../middlewares/idempotency");
const { paymentLimiter } = require("../middlewares/rateLimiter");

const router = express.Router();

router.use(protect);

// createOrder uses idempotency middleware — safe to retry on network failures
router.post("/create", paymentLimiter, idempotency, createOrder);
router.get("/my", getMyOrders);
router.get("/:id", getOrder);

module.exports = router;
