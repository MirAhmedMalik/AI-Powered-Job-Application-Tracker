import mongoose from "mongoose";
import { STATUSES, JOB_TYPES, PRIORITIES, SOURCES, INTERVIEW_MODES, APPLICATION_STATUSES } from "../utils/constants.js";

const contactSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  role: { type: String, trim: true, default: "", maxlength: 100 }, // e.g. HR, Tech Lead
  email: { type: String, trim: true, lowercase: true, default: "", maxlength: 200 },
  phone: { type: String, trim: true, default: "", maxlength: 40 },
});

const interviewSchema = new mongoose.Schema({
  title: { type: String, trim: true, default: "Interview", maxlength: 120 }, // e.g. "Technical round"
  date: { type: Date, required: true },
  mode: { type: String, enum: INTERVIEW_MODES, default: "Online" },
  location: { type: String, trim: true, default: "", maxlength: 300 }, // address or meeting link
  notes: { type: String, trim: true, default: "", maxlength: 1000 },
  reminderSent: { type: Boolean, default: false },
});

const historySchema = new mongoose.Schema(
  { status: { type: String, enum: STATUSES }, date: { type: Date, default: Date.now } },
  { _id: false }
);

// job shape in database
const jobSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, // owner
    company: { type: String, required: true, trim: true, maxlength: 120 },
    role: { type: String, required: true, trim: true, maxlength: 120 },
    link: { type: String, trim: true, default: "" },
    appliedDate: { type: Date, default: Date.now },
    status: { type: String, enum: STATUSES, default: "Applied" },
    notes: { type: String, trim: true, default: "" },
    followUpDate: { type: Date }, // when to remind me
    reminderSent: { type: Boolean, default: false }, // email already sent?

    // v2 fields (all optional, so old jobs keep working)
    location: { type: String, trim: true, default: "" },
    jobType: { type: String, enum: ["", ...JOB_TYPES], default: "" },
    salaryMin: { type: Number, min: 0, default: null },
    salaryMax: { type: Number, min: 0, default: null },
    salaryCurrency: { type: String, trim: true, default: "PKR", maxlength: 5 },
    priority: { type: String, enum: PRIORITIES, default: "Medium" },
    source: { type: String, enum: ["", ...SOURCES], default: "" },
    description: { type: String, trim: true, default: "" }, // job description (used by AI tools)
    starred: { type: Boolean, default: false },
    contacts: { type: [contactSchema], default: [] },
    interviews: { type: [interviewSchema], default: [] },
    statusHistory: { type: [historySchema], default: [] },

    // job agent (set by the server only, never from a form)
    externalId: { type: String, default: "" }, // id at the source, e.g. "gitlab:8940982002"
    applyUrl: { type: String, default: "" },
    matchScore: { type: Number, min: 0, max: 100, default: null },
    applicationStatus: { type: String, enum: APPLICATION_STATUSES, default: "" },

    expiresAt: { type: Date }, // demo jobs only: MongoDB deletes them when this passes
  },
  { timestamps: true }
);

// Every list query starts with "user", then one equality filter, then the sort.
export const COLLATION = { locale: "en", strength: 2 }; // a and A sort together
jobSchema.index({ user: 1, appliedDate: -1, _id: -1 });
jobSchema.index({ user: 1, status: 1, appliedDate: -1, _id: -1 }); // board columns
jobSchema.index({ user: 1, updatedAt: -1, _id: -1 });
jobSchema.index({ user: 1, createdAt: -1, _id: -1 });
jobSchema.index({ user: 1, company: 1, _id: 1 }, { collation: COLLATION });
jobSchema.index({ user: 1, followUpDate: 1 }); // calendar
jobSchema.index({ user: 1, "interviews.date": 1 }); // calendar
// reminder emails (all users)
jobSchema.index({ followUpDate: 1, reminderSent: 1 });
jobSchema.index({ "interviews.date": 1 });
// one tracker entry per ad and user
jobSchema.index({ user: 1, source: 1, externalId: 1 }, { unique: true, partialFilterExpression: { externalId: { $gt: "" } } });
jobSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// keep a timeline of status changes
jobSchema.pre("save", function (next) {
  if (this.isNew) {
    if (!this.statusHistory.length) this.statusHistory.push({ status: this.status, date: this.appliedDate || new Date() });
  } else if (this.isModified("status")) {
    // a saved job that you now applied to: the applied date is today, unless you set one
    if (this.status === "Applied" && this.statusHistory.at(-1)?.status === "Saved" && !this.isModified("appliedDate")) this.appliedDate = new Date();
    this.statusHistory.push({ status: this.status, date: new Date() });
  }
  next();
});

export default mongoose.model("Job", jobSchema);
