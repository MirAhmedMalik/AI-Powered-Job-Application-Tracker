import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let transporter = null;

export const mailEnabled = () => Boolean(env.EMAIL_USER && env.EMAIL_PASS);

// one Gmail transporter, created on first use
export function getMailer() {
  if (!mailEnabled()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS },
    });
  }
  return transporter;
}

export async function sendMail({ to, subject, text }) {
  const mailer = getMailer();
  if (!mailer) return false;
  await mailer.sendMail({ from: `JobTracker <${env.EMAIL_USER}>`, to, subject, text });
  return true;
}
