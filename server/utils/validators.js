import { z } from "zod";
import { AppError } from "./AppError.js";
import { STATUSES, JOB_TYPES, PRIORITIES, SOURCES, INTERVIEW_MODES } from "./constants.js";
import { passwordProblem } from "./passwords.js";

const URL_RX = /^https?:\/\/\S+$/i;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (v) => EMAIL_RX.test(String(v || ""));

// run a schema; on failure throw one 400 with a message per field
function check(schema, value) {
  const result = schema.safeParse(value && typeof value === "object" && !Array.isArray(value) ? value : {});
  if (result.success) return result.data;
  const errors = {};
  for (const issue of result.error.issues) errors[issue.path.join(".") || "form"] ??= issue.message;
  throw new AppError(400, Object.values(errors)[0], errors);
}

// ---------------------------------------------------------------- building blocks
// null counts as empty. Objects and arrays are refused, so { "$gt": "" } can never reach a query.
const text = (label, max) =>
  z.union([z.string(), z.number(), z.null()], { error: `${label} is not valid` })
    .transform((v) => (v === null ? "" : String(v).trim()))
    .pipe(z.string().max(max, `${label} is too long (max ${max} characters)`));

const filled = (label, max) => text(label, max).pipe(z.string().min(1, `${label} is required`));
// like filled, but a missing field also says "X is required"
const required = (label, max) => text(label, max).default("").pipe(z.string().min(1, `${label} is required`));

const oneOf = (list, message) => z.enum(list, { error: message });

const toDate = (message) => (v, ctx) => {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) {
    ctx.addIssue({ code: "custom", message });
    return z.NEVER;
  }
  return d;
};
const date = (message) => z.union([z.string().min(1), z.number(), z.date()], { error: message }).transform(toDate(message));
const clearableDate = (message) =>
  z.union([z.string(), z.number(), z.date(), z.null()], { error: message })
    .transform((v, ctx) => (v === "" || v === null ? null : toDate(message)(v, ctx)));

const salary = z.union([z.string(), z.number(), z.null()], { error: "Salary must be a positive number" }).transform((v, ctx) => {
  if (v === "" || v === null) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) {
    ctx.addIssue({ code: "custom", message: "Salary must be a positive number" });
    return z.NEVER;
  }
  return Math.round(n);
});

const id = z.union([z.string(), z.null()]).transform((v) => v || undefined).optional();

// ---------------------------------------------------------------- job
const contact = z.object({
  _id: id,
  name: required("Contact name", 100),
  role: text("Contact role", 100).optional(),
  email: text("Contact email", 200).transform((v) => v.toLowerCase()).refine((v) => !v || isEmail(v), "Contact email is not valid").optional(),
  phone: text("Contact phone", 40).optional(),
});

const interview = z.object({
  _id: id,
  title: text("Interview title", 120).transform((v) => v || "Interview").optional(),
  date: date("Interview date is required"),
  mode: z.enum(INTERVIEW_MODES).catch("Online"),
  location: text("Interview location", 300).optional(),
  notes: text("Interview notes", 1000).optional(),
});

const jobFields = {
  company: filled("Company", 120),
  role: filled("Role", 120),
  location: text("Location", 120),
  notes: text("Notes", 5000),
  description: text("Job description", 20000),
  link: text("Link", 500).refine((v) => !v || URL_RX.test(v), "Link must start with http:// or https://"),
  status: oneOf(STATUSES, "Invalid status"),
  jobType: oneOf(["", ...JOB_TYPES], "Invalid job type"),
  priority: oneOf(PRIORITIES, "Invalid priority"),
  source: oneOf(["", ...SOURCES], "Invalid source"),
  starred: z.boolean({ error: "Invalid star value" }),
  appliedDate: date("Invalid applied date"),
  followUpDate: clearableDate("Invalid follow-up date"),
  salaryMin: salary,
  salaryMax: salary,
  salaryCurrency: text("Currency", 5).transform((v) => v.toUpperCase() || "PKR"),
  contacts: z.array(contact, { error: "Invalid contacts" }).max(20, "You can save up to 20 contacts per job"),
  interviews: z.array(interview, { error: "Invalid interviews" }).max(20, "You can save up to 20 interviews per job"),
};

const checkSalary = (job, ctx) => {
  if (job.salaryMin != null && job.salaryMax != null && job.salaryMin > job.salaryMax)
    ctx.addIssue({ code: "custom", path: ["salaryMax"], message: "Max salary must be more than min salary" });
};

const partialJob = z.object(jobFields).partial();
const jobUpdate = partialJob.superRefine(checkSalary);
const jobCreate = partialJob
  .extend({ company: required("Company", 120), role: required("Role", 120) })
  .superRefine(checkSalary);

// returns only known fields that were sent, cleaned. isCreate = company and role required.
export function validateJob(body, { isCreate = false } = {}) {
  const out = check(isCreate ? jobCreate : jobUpdate, body);
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

// ---------------------------------------------------------------- list, board, calendar queries
// unknown filter values are ignored, so an old bookmark never breaks the page
const pick = (list) => z.enum(list).optional().catch(undefined);
const optionalDate = z.coerce.date().optional().catch(undefined);
const filterFields = {
  search: z.string().optional().catch("").transform((v) => (v || "").trim().slice(0, 100)),
  status: pick(STATUSES),
  jobType: pick(JOB_TYPES),
  priority: pick(PRIORITIES),
  source: pick(SOURCES),
  starred: z.literal("true").optional().catch(undefined),
  from: optionalDate,
  to: optionalDate,
};
const int = (min, max, fallback) => z.coerce.number().int().min(min).max(max).catch(fallback);

const filterQuery = z.object(filterFields);
const listQuery = z.object({
  ...filterFields,
  sort: z.enum(["newest", "oldest", "company", "updated", "added"]).catch("newest"),
  page: int(1, 100000, 1),
  limit: int(1, 50, 15),
});
const boardQuery = z.object({ ...filterFields, limit: int(1, 200, 25) });
const eventsQuery = z
  .object({
    from: z.coerce.date({ error: "from must be a date" }),
    to: z.coerce.date({ error: "to must be a date" }),
    overdue: z.literal("1").optional().catch(undefined),
  })
  .refine((q) => q.to >= q.from && q.to - q.from <= 100 * 24 * 60 * 60 * 1000, { path: ["to"], message: "Choose a range of up to 100 days" });

export const parseListQuery = (q) => check(listQuery, q);
export const parseFilterQuery = (q) => check(filterQuery, q);
export const parseBoardQuery = (q) => check(boardQuery, q);
export const parseEventsQuery = (q) => check(eventsQuery, q);

const postingQuery = z.object({
  search: filterFields.search,
  source: pick(SOURCES),
  jobType: pick(JOB_TYPES),
  days: z.coerce.number().int().min(1).max(365).optional().catch(undefined),
  page: int(1, 100000, 1),
  limit: int(1, 50, 20),
});
export const parsePostingQuery = (q) => check(postingQuery, q);

const matchQuery = z.object({
  search: filterFields.search,
  source: pick(SOURCES),
  jobType: pick(JOB_TYPES),
  minScore: int(0, 100, 0),
  page: int(1, 1000, 1),
  limit: int(1, 50, 20),
});
export const parseMatchQuery = (q) => check(matchQuery, q);

const answer = z.union([z.string().max(4000, "This answer is too long"), z.array(z.string().max(200)).max(50)], { error: "Invalid answer" });
const approvalSchema = z.object({
  formHash: z.string({ error: "Reload the page and check the form again" }).min(8).max(64),
  // a list, not an object: field names come from other sites and may hold dots or $
  answers: z.array(z.object({ key: z.string().min(1).max(200), value: answer })).max(150).default([]),
});
export function validateApproval(body) {
  const { formHash, answers } = check(approvalSchema, body);
  return { formHash, answers: new Map(answers.map((a) => [a.key, a.value])) };
}

const settingsSchema = z.object({ autoSubmit: z.boolean({ error: "Choose on or off" }) });
export const validateSettings = (body) => check(settingsSchema, body);

const linkSchema = z.object({ url: z.string({ error: "Paste a link" }).trim().max(500, "This link is too long").regex(URL_RX, "Enter a full link that starts with https://") });
export const validateLink = (body) => check(linkSchema, body);

// ---------------------------------------------------------------- account
const email = text("Email", 200).transform((v) => v.toLowerCase());
const passwordText = z.string({ error: "Password is required" });

const registerSchema = z
  .object({
    name: required("Name", 60),
    email: email.refine(isEmail, "Enter a valid email"),
    password: passwordText,
  })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password, v);
    if (problem) ctx.addIssue({ code: "custom", path: ["password"], message: problem });
  });

export const validateRegister = (body) => check(registerSchema, body);

const loginSchema = z.object({ email, password: passwordText });
export function validateLogin(body) {
  const result = loginSchema.safeParse(body ?? {});
  if (!result.success || !result.data.email || !result.data.password) throw new AppError(400, "Email and password required");
  if (result.data.password.length > 200) throw new AppError(400, "Wrong email or password"); // no bcrypt work on huge input
  return result.data;
}

const profileSchema = z.object({ name: required("Name", 60) });
export const validateProfile = (body) => check(profileSchema, body);

const changeSchema = z.object({
  currentPassword: z.string({ error: "Enter your current password" }).min(1, "Enter your current password").max(200, "Current password is wrong"),
  newPassword: z.string({ error: "Enter a new password" }),
});
export function validatePasswordChange(body, user) {
  const { currentPassword, newPassword } = check(changeSchema, body);
  const problem = passwordProblem(newPassword, user) || (newPassword === currentPassword ? "New password must be different" : "");
  if (problem) throw new AppError(400, problem, { newPassword: problem });
  return { currentPassword, newPassword };
}
