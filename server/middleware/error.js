import { AppError } from "../utils/AppError.js";
import { log } from "../utils/logger.js";

export const notFound = (req, res) => res.status(404).json({ message: "Route not found" });

// one place that turns every error into a clean JSON answer (no stack traces reach users)
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return res.destroy(); // a streamed download failed half way

  if (err instanceof AppError) {
    return res.status(err.status).json({ message: err.message, ...(err.details && { errors: err.details }) });
  }
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Invalid JSON body" });
  if (err.type === "entity.too.large") return res.status(413).json({ message: "Request is too large" });
  if (err.name === "ValidationError") return res.status(400).json({ message: "Invalid data" });
  if (err.name === "CastError") return res.status(400).json({ message: "Invalid id" });
  if (err.code === 11000) return res.status(409).json({ message: "This already exists" });

  log.error("Unhandled error", { req: req.id, path: req.path, error: err.stack || err.message });
  res.status(500).json({ message: "Something went wrong on our side. Try again", requestId: req.id });
};
