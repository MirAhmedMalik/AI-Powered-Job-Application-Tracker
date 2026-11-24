import cron from "node-cron";
import Job from "../models/Job.js";
import { sendMail, mailEnabled } from "../services/mailer.js";
import { env } from "../config/env.js";
import { log } from "./logger.js";

const HOUR = 60 * 60 * 1000;
const fmt = (d) =>
  new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" });

// Each reminder is claimed in the database before the email goes out, so two server
// instances (or an overlapping run) can not send it twice. A failed email gives the claim back.

const followUpFilter = () => ({
  expiresAt: null, // never email demo accounts
  followUpDate: { $lte: new Date() },
  reminderSent: false,
  status: { $in: ["Applied", "Interview"] },
});

// 1) follow-up reminders: follow-up date has come
async function sendFollowUps(send) {
  const ids = await Job.find(followUpFilter()).select("_id").limit(500).lean();
  for (const { _id } of ids) {
    const job = await Job.findOneAndUpdate({ _id, ...followUpFilter() }, { reminderSent: true }, { timestamps: false })
      .populate("user", "name email")
      .lean();
    if (!job?.user) continue; // claimed by another instance, or owner deleted
    try {
      await send({
        to: job.user.email,
        subject: `Follow up: ${job.role} at ${job.company}`,
        text:
          `Hi ${job.user.name},\n\n` +
          `Time to follow up on your application.\n\n` +
          `Company: ${job.company}\nRole: ${job.role}\nStatus: ${job.status}\n` +
          (job.contacts?.[0]?.email ? `Contact: ${job.contacts[0].name} <${job.contacts[0].email}>\n` : "") +
          (job.notes ? `Notes: ${job.notes}\n` : "") +
          `\nGood luck!\nJobTracker`,
      });
      log.info("Follow-up reminder sent", { job: String(_id) });
    } catch (err) {
      await Job.updateOne({ _id }, { reminderSent: false }, { timestamps: false });
      log.warn("Follow-up email failed", { job: String(_id), error: err.message });
    }
  }
}

// 2) interview reminders: interview in the next 24 hours
async function sendInterviewReminders(send) {
  const now = new Date();
  const soon = new Date(now.getTime() + 24 * HOUR);
  const jobs = await Job.find({
    expiresAt: null, // never email demo accounts
    interviews: { $elemMatch: { date: { $gte: now, $lte: soon }, reminderSent: false } },
  })
    .populate("user", "name email")
    .limit(500)
    .lean();

  for (const job of jobs) {
    if (!job.user) continue;
    for (const iv of job.interviews) {
      if (iv.reminderSent || iv.date < now || iv.date > soon) continue;
      const claim = await Job.updateOne(
        { _id: job._id, interviews: { $elemMatch: { _id: iv._id, reminderSent: false } } },
        { $set: { "interviews.$.reminderSent": true } },
        { timestamps: false }
      );
      if (!claim.modifiedCount) continue;
      try {
        await send({
          to: job.user.email,
          subject: `Interview soon: ${job.role} at ${job.company}`,
          text:
            `Hi ${job.user.name},\n\n` +
            `You have an interview coming up.\n\n` +
            `Company: ${job.company}\nRole: ${job.role}\n` +
            `Round: ${iv.title}\nWhen: ${fmt(iv.date)} (Karachi time)\nMode: ${iv.mode}\n` +
            (iv.location ? `Where / link: ${iv.location}\n` : "") +
            (iv.notes ? `Notes: ${iv.notes}\n` : "") +
            `\nYou've got this!\nJobTracker`,
        });
        log.info("Interview reminder sent", { job: String(job._id) });
      } catch (err) {
        await Job.updateOne({ _id: job._id, "interviews._id": iv._id }, { $set: { "interviews.$.reminderSent": false } }, { timestamps: false });
        log.warn("Interview email failed", { job: String(job._id), error: err.message });
      }
    }
  }
}

export async function runReminders(send) {
  await sendFollowUps(send);
  await sendInterviewReminders(send);
}

export async function sendReminders() {
  if (!mailEnabled()) return log.info("Reminders skipped: EMAIL_USER / EMAIL_PASS not set");
  try {
    await runReminders(sendMail);
  } catch (err) {
    log.error("Reminder job failed", { error: err.message });
  }
}

let task = null;

// run every day at 9:00 AM Karachi time (change with REMINDER_CRON in .env)
export function startReminders() {
  const wanted = env.REMINDER_CRON || "0 9 * * *";
  const schedule = cron.validate(wanted) ? wanted : "0 9 * * *";
  task = cron.schedule(schedule, sendReminders, { timezone: "Asia/Karachi" });
  log.info(`Reminders scheduled: ${schedule} (Karachi time)`);
}

export const stopReminders = () => task?.stop();
