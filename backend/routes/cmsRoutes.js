const express = require("express");
const rateLimit = require("express-rate-limit");
const adminAuth = require("../middlewares/authMiddleware");
const cmsController = require("../controllers/cmsController");
const orderDashboardController = require("../controllers/orderDashboardController");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again later." },
});

router.post("/login", loginLimiter, cmsController.login);
router.get("/me", adminAuth, cmsController.me);
// Existing frontend uses /verify and /logout for the same stateless JWT session.
router.get("/verify", adminAuth, cmsController.me);
router.post("/logout", adminAuth, cmsController.logout);
router.get("/orders", adminAuth, orderDashboardController.listOrders);
router.post("/orders/:id/retry-emails", adminAuth, orderDashboardController.retryEmails);

module.exports = router;
