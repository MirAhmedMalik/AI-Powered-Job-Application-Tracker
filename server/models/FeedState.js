import mongoose from "mongoose";

// When each feed was last read and when it may be read again
const feedSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    source: { type: String, required: true },
    label: { type: String, required: true },
    credit: { name: String, home: String },
    lastRunAt: { type: Date, default: null },
    nextAt: { type: Date, default: () => new Date(0) },
    count: { type: Number, default: 0 },
    error: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("FeedState", feedSchema);
