import express from "express";
import protect, { demoAnswer } from "../middleware/auth.js";
import { sampleMatch, sampleLetter, sampleQuestions } from "../demo/sampleAi.js";
import { aiLimiter } from "../middleware/rateLimit.js";
import { asyncHandler as h } from "../utils/AppError.js";
import { status, match, coverLetter, interviewQuestions } from "../controllers/aiController.js";

const router = express.Router();
router.use(protect);

router.get("/status", status);
router.post("/match", demoAnswer(sampleMatch), aiLimiter, h(match));
router.post("/cover-letter", demoAnswer(sampleLetter), aiLimiter, h(coverLetter));
router.post("/interview-questions", demoAnswer(sampleQuestions), aiLimiter, h(interviewQuestions));

export default router;
