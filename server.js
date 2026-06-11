require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const path = require("path");
const { connectDB } = require("./config/db");
const { errorHandler } = require("./middlewares/errorHandler");
const { requestLogger } = require("./middlewares/requestLogger");
const logger = require("./utils/logger");

// Route imports
const authRoutes = require("./routes/auth.routes");
const productRoutes = require("./routes/product.routes");
const orderRoutes = require("./routes/order.routes");
const paymentRoutes = require("./routes/payment.routes");
const webhookRoutes = require("./routes/webhook.routes");
const couponRoutes = require("./routes/coupon.routes");

const app = express();

// ─── Security Middlewares ────────────────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://checkout.razorpay.com",
          "https://cdn.razorpay.com",
        ],
        scriptSrcElem: [
          "'self'",
          "'unsafe-inline'",
          "https://checkout.razorpay.com",
          "https://cdn.razorpay.com",
        ],
        frameSrc: [
          "https://api.razorpay.com",
          "https://checkout.razorpay.com",
        ],
        connectSrc: [
          "'self'",
          "https://api.razorpay.com",
          "https://lumberjack.razorpay.com",
          "https://cdn.razorpay.com",
        ],
        imgSrc: ["'self'", "data:", "https://cdn.razorpay.com"],
      },
    },
  })
);

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5000" }));

// ─── Webhook route MUST come before body parser (needs raw body) ─────────────
app.use("/api/webhook", webhookRoutes);

// ─── Body Parsers ────────────────────────────────────────────────────────────
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true }));

// ─── Request Logging ─────────────────────────────────────────────────────────
app.use(requestLogger);

// ─── Static Files ─────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, "public")));

// ─── API Routes ──────────────────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/coupons", couponRoutes);

// ─── Frontend Page Routes ────────────────────────────────────────────────────
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.get("/login", (req, res) => res.sendFile(path.join(__dirname, "public", "pages", "login.html")));
app.get("/register", (req, res) => res.sendFile(path.join(__dirname, "public", "pages", "register.html")));
app.get("/shop", (req, res) => res.sendFile(path.join(__dirname, "public", "pages", "shop.html")));
app.get("/checkout", (req, res) => res.sendFile(path.join(__dirname, "public", "pages", "checkout.html")));
app.get("/orders", (req, res) => res.sendFile(path.join(__dirname, "public", "pages", "orders.html")));
app.get("/success", (req, res) => res.sendFile(path.join(__dirname, "public", "pages", "success.html")));
app.get("/failure", (req, res) => res.sendFile(path.join(__dirname, "public", "pages", "failure.html")));

// ─── Global Error Handler ────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();
  app.listen(PORT, () => {
    logger.info(`Server running on http://localhost:${PORT}`);
    logger.info(`Environment: ${process.env.NODE_ENV}`);
  });
};

startServer();
