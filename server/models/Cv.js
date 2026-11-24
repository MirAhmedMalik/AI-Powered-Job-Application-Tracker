import mongoose from "mongoose";

// One CV per user. The file and its text are never selected by accident (select: false) and never logged.
const cvSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    version: { type: String, required: true }, // changes with every upload, so a slow old task can't overwrite a new file
    status: { type: String, enum: ["processing", "ready", "failed"], default: "processing" },
    fileName: { type: String, required: true, maxlength: 140 },
    fileType: { type: String, enum: ["pdf", "docx"], required: true },
    size: { type: Number, required: true },
    file: { type: Buffer, select: false },
    text: { type: String, default: "", select: false },
    profile: { type: Object, default: null }, // skills, education, projects, ... (the user can edit it)
    profileEdited: { type: Boolean, default: false },
    pages: { type: Number, default: 0 },
    error: { type: String, default: "" },
    expiresAt: { type: Date }, // demo only
  },
  { timestamps: true, minimize: false }
);

cvSchema.index({ user: 1 }, { unique: true });
cvSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("Cv", cvSchema);
