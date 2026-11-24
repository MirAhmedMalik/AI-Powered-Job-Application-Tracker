import express from "express";
import protect from "../middleware/auth.js";
import { asyncHandler as h } from "../utils/AppError.js";
import {
  listJobs, getJob, createJob, updateJob, deleteJob, toggleStar, getStats, exportCsv,
  getBoard, getEvents, getOptions,
} from "../controllers/jobController.js";

const router = express.Router();
router.use(protect); // every job route needs login

// fixed paths first, then /:id
router.get("/stats", h(getStats));
router.get("/export", h(exportCsv));
router.get("/board", h(getBoard));
router.get("/events", h(getEvents));
router.get("/options", h(getOptions));

router.get("/", h(listJobs));
router.post("/", h(createJob));
router.get("/:id", h(getJob));
router.put("/:id", h(updateJob));
router.patch("/:id/star", h(toggleStar));
router.delete("/:id", h(deleteJob));

export default router;
