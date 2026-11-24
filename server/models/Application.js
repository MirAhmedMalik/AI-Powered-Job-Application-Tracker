import mongoose from "mongoose";

// One prepared application form. The path is fixed:
// preparing -> awaiting_approval -> approved -> opened -> submitted
//                               \-> rejected          (any step) -> failed
export const APPLICATION_STEPS = ["preparing", "awaiting_approval", "approved", "opened", "submitted", "rejected", "failed"];

const applicationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", required: true }, // tracker entry
    posting: { type: mongoose.Schema.Types.ObjectId, ref: "Posting" },
    source: { type: String, required: true },
    company: { type: String, required: true },
    title: { type: String, required: true },
    applyUrl: { type: String, required: true },
    status: { type: String, enum: APPLICATION_STEPS, default: "preparing" },
    threadId: { type: String, required: true }, // LangGraph thread that waits for the decision
    fields: { type: [Object], default: [] }, // the plan; after approval the approved values
    formHash: { type: String, default: "" }, // the approval is valid for exactly this form
    screenshot: { type: Buffer, select: false },
    result: { type: Object, default: null },
    error: { type: String, default: "" },
    approvedAt: { type: Date },
    expiresAt: { type: Date, required: true }, // form answers are personal: deleted after 30 days
  },
  { timestamps: true, minimize: false }
);

applicationSchema.index({ user: 1, createdAt: -1 });
applicationSchema.index({ user: 1, job: 1 });
applicationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("Application", applicationSchema);
