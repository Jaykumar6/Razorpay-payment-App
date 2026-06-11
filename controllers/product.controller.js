const Product = require("../models/Product");
const { AppError } = require("../middlewares/errorHandler");

// ─── GET /api/products ────────────────────────────────────────────────────────
const getAllProducts = async (req, res, next) => {
  try {
    const products = await Product.find({ isActive: true }).sort("-createdAt");
    res.status(200).json({ success: true, count: products.length, products });
  } catch (err) {
    next(err);
  }
};

// ─── GET /api/products/:id ────────────────────────────────────────────────────
const getProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product || !product.isActive) {
      return next(new AppError("Product not found.", 404));
    }
    res.status(200).json({ success: true, product });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/products (admin) ───────────────────────────────────────────────
const createProduct = async (req, res, next) => {
  try {
    const product = await Product.create(req.body);
    res.status(201).json({ success: true, product });
  } catch (err) {
    next(err);
  }
};

// ─── POST /api/products/seed (admin) — seed demo products ─────────────────────
const seedProducts = async (req, res, next) => {
  try {
    await Product.deleteMany({});
    const demo = [
      { name: "Wireless Headphones", description: "Premium noise-cancelling headphones", price: 2999, category: "Electronics", stock: 50, image: "https://placehold.co/400x300?text=Headphones" },
      { name: "Mechanical Keyboard", description: "RGB backlit mechanical gaming keyboard", price: 4499, category: "Electronics", stock: 30, image: "https://placehold.co/400x300?text=Keyboard" },
      { name: "Leather Wallet", description: "Slim RFID-blocking genuine leather wallet", price: 799, category: "Accessories", stock: 100, image: "https://placehold.co/400x300?text=Wallet" },
      { name: "Running Shoes", description: "Lightweight breathable running shoes", price: 3299, category: "Footwear", stock: 40, image: "https://placehold.co/400x300?text=Shoes" },
      { name: "Coffee Mug", description: "Insulated stainless steel travel mug 500ml", price: 599, category: "Kitchen", stock: 200, image: "https://placehold.co/400x300?text=Mug" },
      { name: "Yoga Mat", description: "Non-slip extra thick exercise yoga mat", price: 1299, category: "Fitness", stock: 75, image: "https://placehold.co/400x300?text=Yoga+Mat" },
    ];
    const products = await Product.insertMany(demo);
    res.status(201).json({ success: true, message: "Demo products seeded.", count: products.length });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAllProducts, getProduct, createProduct, seedProducts };
