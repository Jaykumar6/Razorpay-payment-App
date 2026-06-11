const express = require("express");
const { verifyPayment, recordFailure, getMyPayments } = require("../controllers/payment.controller");
const { protect } = require("../middlewares/auth");
const { paymentLimiter } = require("../middlewares/rateLimiter");

const router = express.Router();

router.use(protect);

router.post("/verify", paymentLimiter, verifyPayment);
router.post("/failure", recordFailure);
router.get("/my", getMyPayments);

module.exports = router;
