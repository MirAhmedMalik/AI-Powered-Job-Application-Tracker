// Password rules (same idea as NIST): length matters, symbols are not forced,
// but well-known and personal passwords are refused.

const COMMON = new Set(
  `password password1 password12 password123 passw0rd p@ssword p@ssw0rd 12345678 123456789 1234567890 0123456789
  87654321 987654321 11111111 00000000 12341234 11223344 123123123 1q2w3e4r 1qaz2wsx qwertyui qwerty12 qwerty123
  qwertyuiop asdfghjk asdfghjkl zxcvbnm1 iloveyou iloveyou1 sunshine princess football baseball superman
  batman123 trustno1 welcome1 welcome123 admin123 admin1234 administrator letmein1 letmein123 abc12345 abcd1234
  a1b2c3d4 aa123456 pakistan pakistan1 pakistan123 karachi123 lahore123 islamabad changeme changeme123 whatever
  master123 dragon123 monkey123 computer internet starwars michael1 jennifer jobtracker jobtracker1 jobtracker123`.split(/\s+/)
);

// returns a message when the password is not allowed, or "" when it is fine
export function passwordProblem(password, { name = "", email = "" } = {}) {
  if (password.length < 8) return "Password must be at least 8 characters";
  if (Buffer.byteLength(password) > 72) return "Password is too long (max 72 characters)"; // bcrypt ignores the rest
  const lower = password.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(lower)) return "This password is too common. Choose another one";
  const personal = [email, email.split("@")[0], name, name.replace(/\s+/g, "")]
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 4);
  if (personal.includes(lower)) return "Password must not be your name or email";
  return "";
}
