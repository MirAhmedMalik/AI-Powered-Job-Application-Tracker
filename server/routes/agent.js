import express from "express";
import protect, { blockDemo } from "../middleware/auth.js";
import { aiLimiter, applyLimiter, cvLimiter, linkLimiter, matchLimiter, refreshFeedsLimiter } from "../middleware/rateLimit.js";
import { asyncHandler as h, AppError } from "../utils/AppError.js";
import { getCv, uploadCv, reparseCv, updateProfile, downloadCv, deleteCv, MAX_CV_BYTES } from "../controllers/cvController.js";
import { capabilities, runMatch, listMatches, explainMatch, savePosting } from "../controllers/matchController.js";
import { createApplication, listApplications, getApplication, getScreenshot, approve, reject, confirmSubmitted, deleteApplication } from "../controllers/applicationController.js";
import { listPostings, getPosting, listSources, refresh, resolveLink, getTask } from "../controllers/postingController.js";

// ---------------------------------------------------------------- CV (private)
export const cvRoutes = express.Router();
cvRoutes.use(protect);

// the raw file. Read only after login and limits, so strangers can't make us buffer 5 MB
const readFile = [
  express.raw({ type: () => true, limit: MAX_CV_BYTES }),
  (err, req, res, next) => next(err.type === "entity.too.large" ? new AppError(413, "This file is larger than 5 MB") : err),
];
cvRoutes.get("/", h(getCv));
cvRoutes.post("/", blockDemo, cvLimiter, readFile, h(uploadCv));
cvRoutes.post("/parse", blockDemo, cvLimiter, h(reparseCv));
cvRoutes.put("/profile", express.json({ limit: "200kb" }), h(updateProfile));
cvRoutes.get("/file", h(downloadCv));
cvRoutes.delete("/", blockDemo, h(deleteCv));

// ---------------------------------------------------------------- job ads (browsing is public)
export const postingRoutes = express.Router();
postingRoutes.get("/", h(listPostings));
postingRoutes.get("/sources", h(listSources));
postingRoutes.post("/refresh", protect, refreshFeedsLimiter, h(refresh));
postingRoutes.post("/link", protect, linkLimiter, h(resolveLink));
postingRoutes.get("/:id", h(getPosting));
postingRoutes.post("/:id/save", protect, h(savePosting));

// ---------------------------------------------------------------- matches (private)
export const matchRoutes = express.Router();
matchRoutes.use(protect);
matchRoutes.get("/", h(listMatches));
matchRoutes.post("/run", matchLimiter, h(runMatch));
matchRoutes.post("/:postingId/explain", blockDemo, aiLimiter, h(explainMatch));

// ---------------------------------------------------------------- applications (private, approval needed)
export const applicationRoutes = express.Router();
applicationRoutes.use(protect);
applicationRoutes.get("/", h(listApplications));
applicationRoutes.post("/", blockDemo, applyLimiter, h(createApplication));
applicationRoutes.get("/:id", h(getApplication));
applicationRoutes.get("/:id/screenshot", h(getScreenshot));
applicationRoutes.post("/:id/approve", blockDemo, h(approve));
applicationRoutes.post("/:id/reject", h(reject));
applicationRoutes.post("/:id/submitted", h(confirmSubmitted));
applicationRoutes.delete("/:id", h(deleteApplication));

export const agentRoutes = express.Router();
agentRoutes.get("/capabilities", protect, h(capabilities));

// ---------------------------------------------------------------- background tasks
export const taskRoutes = express.Router();
taskRoutes.get("/:id", protect, h(getTask));
