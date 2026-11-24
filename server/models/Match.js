import mongoose from "mongoose";

// How well one job ad fits one user's CV
const matchSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    posting: { type: mongoose.Schema.Types.ObjectId, ref: "Posting", required: true },
    score: { type: Number, min: 0, max: 100, required: true },
    reason: { type: String, default: "" },
    matched: { type: [String], default: [] },
    missing: { type: [String], default: [] },
    flags: { type: [String], default: [] },
    parts: { type: Object, default: {} },
    explanation: { type: Object, default: null }, // optional, written by Claude when the user asks
    runId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, minimize: false }
);

matchSchema.index({ user: 1, posting: 1 }, { unique: true });
matchSchema.index({ user: 1, score: -1, _id: 1 });
matchSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("Match", matchSchema);
