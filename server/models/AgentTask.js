import mongoose from "mongoose";

// One background job. Lives in MongoDB, so a restart (or a sleeping free host) never loses it.
// Never put CV text or other personal content in payload, result or error.
const taskSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }, // null = shared work (job feeds)
    status: { type: String, enum: ["queued", "running", "done", "failed"], default: "queued" },
    active: { type: Boolean }, // true while queued or running, removed afterwards (for the unique index below)
    dedupeKey: { type: String }, // only one active task per key
    payload: { type: Object, default: {} },
    progress: { done: { type: Number, default: 0 }, total: { type: Number, default: 0 }, note: { type: String, default: "" } },
    result: { type: Object, default: null },
    error: { type: String, default: "" }, // safe to show
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    runAt: { type: Date, default: Date.now },
    lockedUntil: { type: Date },
    expiresAt: { type: Date }, // finished tasks are deleted after a day
  },
  { timestamps: true, minimize: false }
);

taskSchema.index({ status: 1, runAt: 1 });
taskSchema.index({ user: 1, active: 1 });
taskSchema.index({ dedupeKey: 1 }, { unique: true, partialFilterExpression: { active: true, dedupeKey: { $type: "string" } } });
taskSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("AgentTask", taskSchema);
