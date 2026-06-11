const express = require("express");
const { getAllProducts, getProduct, createProduct, seedProducts } = require("../controllers/product.controller");
const { protect, restrictTo } = require("../middlewares/auth");
const { apiLimiter } = require("../middlewares/rateLimiter");

const router = express.Router();

router.use(apiLimiter);

router.get("/", getAllProducts);
router.get("/:id", getProduct);
router.post("/", protect, restrictTo("admin"), createProduct);
router.post("/seed", protect, seedProducts);

module.exports = router;
