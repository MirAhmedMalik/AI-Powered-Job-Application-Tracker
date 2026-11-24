import { randomUUID } from "node:crypto";
import Application from "../models/Application.js";
import Cv from "../models/Cv.js";
import Match from "../models/Match.js";
import { AppError } from "../utils/AppError.js";
import { agent, requireAgent } from "../services/agent.js";
import { enqueue, publicTask } from "../services/tasks.js";
import { validateProfileEdit } from "../utils/cvProfile.js";

export const MAX_CV_BYTES = 5 * 1024 * 1024;
const MIME = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };

const publicCv = (cv) =>
  cv && {
    status: cv.status,
    fileName: cv.fileName,
    fileType: cv.fileType,
    size: cv.size,
    pages: cv.pages,
    profile: cv.profile,
    profileEdited: cv.profileEdited,
    error: cv.error,
    hasFile: cv.size > 0,
    uploadedAt: cv.createdAt,
  };

// what the file really is (first bytes), whatever its name says. The agent checks it again in depth.
function fileType(buffer) {
  if (buffer.subarray(0, 1024).includes("%PDF-")) return "pdf";
  if (buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4])) && buffer.includes("word/")) return "docx";
  throw new AppError(400, "Upload a PDF or DOCX file");
}

function cleanName(header, type) {
  let name = "";
  try {
    name = decodeURIComponent(String(header || ""));
  } catch {
    // bad encoding: use the default name
  }
  name = name.split(/[\\/]/).pop().replace(/\.(pdf|docx)$/i, "").replace(/[^\p{L}\p{N} ._()-]/gu, "").replace(/\.{2,}/g, ".").trim().slice(0, 100);
  return `${name || "cv"}.${type}`;
}

const start = (userId, version) =>
  enqueue({ type: "parse_cv", user: userId, payload: { version }, dedupeKey: `cv:${version}` });

// GET /api/cv
export async function getCv(req, res) {
  res.json({ cv: publicCv(await Cv.findOne({ user: req.userId }).lean()) || null });
}

// POST /api/cv   body = the file, header X-File-Name = its name
export async function uploadCv(req, res) {
  requireAgent();
  const file = req.body;
  if (!Buffer.isBuffer(file) || !file.length) throw new AppError(400, "Choose a PDF or DOCX file");
  if (file.length > MAX_CV_BYTES) throw new AppError(413, "This file is larger than 5 MB");
  const type = fileType(file);
  const version = randomUUID();

  await Cv.deleteOne({ user: req.userId });
  const cv = await Cv.create({ user: req.userId, version, fileName: cleanName(req.get("x-file-name"), type), fileType: type, size: file.length, file });
  const task = await start(req.userId, version);
  res.status(202).json({ cv: publicCv(cv), task: publicTask(task) });
}

// POST /api/cv/parse   try again (for example after the agent was down)
export async function reparseCv(req, res) {
  requireAgent();
  const cv = await Cv.findOneAndUpdate({ user: req.userId, size: { $gt: 0 } }, { status: "processing", error: "" }, { new: true });
  if (!cv) throw new AppError(404, "Upload a CV first");
  res.status(202).json({ cv: publicCv(cv), task: publicTask(await start(req.userId, cv.version)) });
}

// PUT /api/cv/profile   the user corrects what was found
export async function updateProfile(req, res) {
  const profile = validateProfileEdit(req.body);
  const cv = await Cv.findOneAndUpdate({ user: req.userId, status: "ready" }, { profile, profileEdited: true }, { new: true }).lean();
  if (!cv) throw new AppError(404, "Upload a CV first");
  res.json({ cv: publicCv(cv) });
}

// GET /api/cv/file   download your own file
export async function downloadCv(req, res) {
  const cv = await Cv.findOne({ user: req.userId }).select("+file");
  if (!cv?.file?.length) throw new AppError(404, "No CV file");
  res.setHeader("Content-Type", MIME[cv.fileType]);
  res.setHeader("Content-Disposition", `attachment; filename="cv.${cv.fileType}"; filename*=UTF-8''${encodeURIComponent(cv.fileName)}`);
  res.send(cv.file);
}

// DELETE /api/cv   file, text, profile, matches and prepared forms are removed for good
export async function deleteCv(req, res) {
  const { deletedCount } = await Cv.deleteOne({ user: req.userId });
  if (!deletedCount) throw new AppError(404, "No CV to delete");
  const waiting = await Application.find({ user: req.userId, status: { $in: ["preparing", "awaiting_approval"] } }).select("threadId").lean();
  for (const a of waiting) agent.applyResume({ threadId: a.threadId, approved: false }).catch(() => {}); // the agent forgets the answers too
  await Promise.all([Match.deleteMany({ user: req.userId }), Application.deleteMany({ user: req.userId })]);
  res.json({ message: "CV deleted" });
}
