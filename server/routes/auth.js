import express from "express";
import protect, { blockDemo, sameOriginOnly } from "../middleware/auth.js";
import { authLimiter, accountLimiter, refreshLimiter, demoLimiter } from "../middleware/rateLimit.js";
import { asyncHandler as h } from "../utils/AppError.js";
import { register, login, demo, refresh, logout, me, updateProfile, updateSettings, changePassword } from "../controllers/authController.js";

const router = express.Router();

router.post("/register", authLimiter, h(register));
router.post("/login", authLimiter, accountLimiter, h(login));
router.post("/demo", demoLimiter, h(demo));
router.post("/refresh", sameOriginOnly, refreshLimiter, h(refresh));
router.post("/logout", sameOriginOnly, h(logout));
router.get("/me", protect, h(me));
router.put("/me", protect, blockDemo, h(updateProfile));
router.put("/settings", protect, blockDemo, h(updateSettings));
router.put("/password", protect, blockDemo, authLimiter, h(changePassword));

export default router;
