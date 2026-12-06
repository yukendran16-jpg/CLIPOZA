const express = require("express");
const router = express.Router();
const { protect, optionalProtect, requireAdmin } = require("../middleware/authMiddleware");
const {
  getPlans,
  getDashboard,
  createOrder,
  verifyPayment,
  recordPaymentStatus,
  handleWebhook,
  scheduleDowngrade,
  cancelSubscription,
  downloadInvoice,
  getAdminOverview
} = require("../controllers/subscriptionMembershipController");

router.get("/plans", optionalProtect, getPlans);
router.get("/dashboard", protect, getDashboard);
router.post("/orders", protect, createOrder);
router.post("/verify", protect, verifyPayment);
router.post("/payment-status", protect, recordPaymentStatus);
router.post("/webhook", handleWebhook);
router.post("/downgrade", protect, scheduleDowngrade);
router.post("/cancel", protect, cancelSubscription);
router.get("/invoices/:invoiceNumber/download", protect, downloadInvoice);
router.get("/admin/overview", protect, requireAdmin, getAdminOverview);

module.exports = router;

