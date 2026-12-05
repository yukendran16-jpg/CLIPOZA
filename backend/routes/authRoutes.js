const express = require("express");
const router = express.Router();
const {
  register,
  login,
  googleAuth,
  getMe,
  getChannelProfile,
  updateProfile,
  searchUsers
} = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");

// Public endpoints
router.post("/register", register);
router.post("/login", login);
router.post("/google", googleAuth);
router.get("/users/search", searchUsers);
router.get("/channel/:id", getChannelProfile);

// Protected endpoints
router.get("/me", protect, getMe);
router.put("/profile", protect, updateProfile);

module.exports = router;

