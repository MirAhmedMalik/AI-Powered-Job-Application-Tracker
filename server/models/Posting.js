import mongoose from "mongoose";

// A job ad from a public feed. Shared by all users: it holds nothing personal.
const postingSchema = new mongoose.Schema(
  {
    source: { type: String, required: true },
    externalId: { type: String, required: true },
    feed: { type: String, required: true }, // e.g. "greenhouse:gitlab"
    board: { type: String, default: "" },
    url: { type: String, required: true }, // link back to the source, always shown
    applyUrl: { type: String, required: true },
    company: { type: String, required: true },
    title: { type: String, required: true },
    location: { type: String, default: "" },
    jobType: { type: String, default: "" },
    employment: { type: String, default: "" },
    category: { type: String, default: "" },
    tags: { type: [String], default: [] },
    salary: { type: String, default: "" },
    description: { type: String, default: "" },
    postedAt: { type: Date, default: null },
    lastSeenAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true }, // deleted a few days after it leaves the feed
  },
  { timestamps: true }
);

postingSchema.index({ source: 1, externalId: 1 }, { unique: true });
postingSchema.index({ postedAt: -1, _id: -1 });
postingSchema.index({ source: 1, postedAt: -1, _id: -1 });
postingSchema.index({ jobType: 1, postedAt: -1, _id: -1 });
postingSchema.index({ feed: 1, lastSeenAt: 1 });
postingSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("Posting", postingSchema);
