import { z } from "zod";
import { AppError } from "./AppError.js";

// The structured CV. The same schema cleans the agent's answer and checks the user's edits.
const s = (max) => z.string().trim().max(max, `Keep this under ${max} characters`).default("");
const link = z.string().trim().max(300).regex(/^https?:\/\/\S+$/i, "Links must start with http:// or https://");

const profileSchema = z.object({
  name: s(80),
  email: s(200),
  phone: s(40),
  links: z.array(link).max(10).default([]),
  summary: s(1000),
  skills: z.array(z.string().trim().min(1).max(60)).max(80, "Up to 80 skills").default([])
    .transform((list) => list.filter((v, i) => list.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === i)),
  education: z.array(z.object({ degree: s(160), school: s(160), years: s(40) })).max(12).default([]),
  projects: z.array(z.object({ title: s(120), description: s(800), skills: z.array(z.string().max(60)).max(20).default([]) })).max(20).default([]),
  experience: z.array(z.object({ title: s(120), company: s(120), years: s(40), description: s(1000) })).max(20).default([]),
  certifications: z.array(z.string().trim().max(160)).max(20).default([]),
  experienceMonths: z.number().int().min(0).max(720).default(0),
  warnings: z.array(z.string().max(200)).max(10).default([]),
});

// agent answer: anything odd becomes empty instead of failing the whole CV
export function cleanProfile(raw) {
  const out = {};
  for (const [key, field] of Object.entries(profileSchema.shape)) {
    const r = field.safeParse(raw?.[key]);
    out[key] = r.success ? r.data : field.parse(undefined);
  }
  return out;
}

// user edit: clear errors
export function validateProfileEdit(body) {
  const r = profileSchema.omit({ warnings: true }).safeParse(body && typeof body === "object" ? body : {});
  if (r.success) return { ...r.data, warnings: [] };
  const errors = {};
  for (const i of r.error.issues) errors[i.path.join(".") || "form"] ??= i.message;
  throw new AppError(400, Object.values(errors)[0], errors);
}
