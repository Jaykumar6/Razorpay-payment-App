const IdempotencyKey = require("../models/IdempotencyKey");
const logger = require("../utils/logger");

/**
 * idempotency middleware
 *
 * Reads the `Idempotency-Key` header sent by the client.
 * - First request  → processes normally, caches the response.
 * - Retry request  → returns the cached response immediately.
 *
 * Usage: add to any mutating route that must be safe to retry.
 *   router.post("/create", protect, idempotency, createOrder);
 */
const idempotency = async (req, res, next) => {
  const key = req.headers["idempotency-key"];

  if (!key) {
    return res.status(400).json({
      success: false,
      message: "Idempotency-Key header is required for this request.",
    });
  }

  if (key.length > 255) {
    return res.status(400).json({
      success: false,
      message: "Idempotency-Key must be 255 characters or fewer.",
    });
  }

  try {
    const existing = await IdempotencyKey.findOne({ key, user: req.user._id });

    if (existing) {
      logger.info(`↩️  Idempotency hit: key=${key}`);
      return res.status(existing.statusCode).json(existing.responseBody);
    }

    // Monkey-patch res.json so we can intercept and cache the response
    const originalJson = res.json.bind(res);
    res.json = async (body) => {
      try {
        await IdempotencyKey.create({
          key,
          user: req.user._id,
          route: `${req.method} ${req.path}`,
          responseBody: body,
          statusCode: res.statusCode,
        });
      } catch (cacheErr) {
        // Duplicate key race — harmless, another request beat us
        if (cacheErr.code !== 11000) {
          logger.warn(`Idempotency cache write failed: ${cacheErr.message}`);
        }
      }
      return originalJson(body);
    };

    next();
  } catch (err) {
    logger.error(`Idempotency middleware error: ${err.message}`);
    next(err);
  }
};

module.exports = { idempotency };
