const mongoose = require("mongoose");

/**
 * IdempotencyKey — stores the result of any mutating API call.
 * If the same key arrives again (client retry), we return the
 * cached response instead of re-executing the operation.
 *
 * TTL index auto-deletes records after 24 h.
 */
const idempotencySchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    route: {
      type: String,
      required: true, // e.g. "POST /api/orders/create"
    },
    // The response we sent the first time
    responseBody: {
      type: mongoose.Schema.Types.Mixed,
    },
    statusCode: {
      type: Number,
      default: 200,
    },
    // TTL — expires after 24 h
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("IdempotencyKey", idempotencySchema);
