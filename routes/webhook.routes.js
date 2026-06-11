const express = require("express");
const { handleRazorpayWebhook } = require("../controllers/webhook.controller");

const router = express.Router();

// Raw body parser — MUST come before express.json() in server.js
// Razorpay signature verification needs the raw Buffer
router.post(
  "/razorpay",
  express.raw({ type: "application/json" }),
  handleRazorpayWebhook
);

module.exports = router;
