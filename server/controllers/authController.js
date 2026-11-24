import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Session from "../models/Session.js";
import { createSandbox } from "../demo/sandbox.js";
import { AppError } from "../utils/AppError.js";
import { openSession, rotateSession, closeSession, closeOtherSessions, clearCookie, signAccess } from "../services/tokens.js";
import { validateRegister, validateLogin, validatePasswordChange, validateProfile, validateSettings } from "../utils/validators.js";

const COST = 10;
// compared when the email is unknown, so both cases take the same time
const DUMMY_HASH = bcrypt.hashSync("no such user", COST);

const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  createdAt: u.createdAt,
  settings: { autoSubmit: u.settings?.autoSubmit === true },
  ...(u.isDemo && { isDemo: true, demoExpiresAt: u.expiresAt }),
});

const EMAIL_TAKEN = new AppError(400, "An account with this email already exists", { email: "An account with this email already exists" });

// POST /api/auth/register
export async function register(req, res) {
  const { name, email, password } = validateRegister(req.body);
  if (await User.exists({ email })) throw EMAIL_TAKEN;

  let user;
  try {
    user = await User.create({ name, email, password: await bcrypt.hash(password, COST) });
  } catch (err) {
    if (err.code === 11000) throw EMAIL_TAKEN; // two requests at the same moment
    throw err;
  }
  res.status(201).json({ token: await openSession(req, res, user), user: publicUser(user) });
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = validateLogin(req.body);
  const user = await User.findOne({ email });
  const ok = await bcrypt.compare(password, user?.password || DUMMY_HASH);
  if (!user || !ok) throw new AppError(400, "Wrong email or password");
  res.json({ token: await openSession(req, res, user), user: publicUser(user) });
}

// POST /api/auth/demo  (private throwaway account with sample data)
export async function demo(req, res) {
  const user = await createSandbox();
  res.status(201).json({ token: await openSession(req, res, user), user: publicUser(user) });
}

// POST /api/auth/refresh  (uses the httpOnly cookie, gives a new access token)
export async function refresh(req, res) {
  const session = await rotateSession(req, res);
  const user = await User.findById(session.user);
  if (!user) {
    await Session.deleteOne({ _id: session._id });
    clearCookie(res);
    throw new AppError(401, "Session expired. Please log in again");
  }
  res.json({ token: signAccess(user, session._id), user: publicUser(user) });
}

// POST /api/auth/logout
export async function logout(req, res) {
  await closeSession(req, res);
  res.json({ message: "Logged out" });
}

// GET /api/auth/me
export async function me(req, res) {
  const user = await User.findById(req.userId).select("-password");
  if (!user) throw new AppError(404, "User not found");
  res.json({ user: publicUser(user) });
}

// PUT /api/auth/me  (change name)
export async function updateProfile(req, res) {
  const { name } = validateProfile(req.body);
  const user = await User.findByIdAndUpdate(req.userId, { name }, { new: true }).select("-password");
  if (!user) throw new AppError(404, "User not found");
  res.json({ user: publicUser(user) });
}

// PUT /api/auth/settings
export async function updateSettings(req, res) {
  const { autoSubmit } = validateSettings(req.body);
  const user = await User.findByIdAndUpdate(req.userId, { "settings.autoSubmit": autoSubmit }, { new: true }).select("-password");
  if (!user) throw new AppError(404, "User not found");
  res.json({ user: publicUser(user) });
}

// PUT /api/auth/password  (also logs out every other device)
export async function changePassword(req, res) {
  const user = await User.findById(req.userId);
  if (!user) throw new AppError(404, "User not found");
  const { currentPassword, newPassword } = validatePasswordChange(req.body, user);
  if (!(await bcrypt.compare(currentPassword, user.password))) throw new AppError(400, "Current password is wrong");

  user.password = await bcrypt.hash(newPassword, COST);
  await user.save();
  await closeOtherSessions(user._id, req.sessionId);
  res.json({ message: "Password updated" });
}
