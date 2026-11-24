import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AuthLayout from "../components/layout/AuthLayout";
import { Alert, Button, Input, PasswordInput } from "../components/ui";
import { errorMessage } from "../lib/format";

// 0-4 password strength (length + variety)
function strength(pw) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}
const LABELS = ["Too short", "Weak", "Okay", "Good", "Strong"];
const COLORS = ["bg-danger", "bg-danger", "bg-warning", "bg-success", "bg-success"];

function StrengthMeter({ password }) {
  if (!password) return null;
  const s = password.length < 8 ? 0 : strength(password);
  return (
    <div className="mt-2 flex items-center gap-3" aria-live="polite">
      <div className="flex-1 grid grid-cols-4 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-1 rounded-full transition-colors ${i <= Math.max(s, 1) ? COLORS[s] : "bg-border"}`} />
        ))}
      </div>
      <span className="text-xs text-muted w-16 text-right">{LABELS[s]}</span>
    </div>
  );
}

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: "" });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const local = {};
    if (!form.name.trim()) local.name = "Enter your name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) local.email = "Enter a valid email, like name@example.com";
    if (form.password.length < 8) local.password = "Use at least 8 characters";
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      await register(form.name.trim(), form.email.trim(), form.password);
      toast.success("Account created");
      navigate(location.state?.from || "/dashboard", { replace: true });
    } catch (err) {
      const fields = err.response?.data?.errors || {};
      setErrors(fields);
      if (!Object.keys(fields).length) setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Create your account" subtitle="Free to use. You can export your data at any time.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Alert>{error}</Alert>
        <Input label="Full name" name="name" autoComplete="name" value={form.name} onChange={onChange} error={errors.name} autoFocus />
        <Input label="Email" name="email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={onChange} error={errors.email} />
        <div>
          <PasswordInput
            label="Password"
            name="password"
            autoComplete="new-password"
            value={form.password}
            onChange={onChange}
            error={errors.password}
            hint={form.password ? "" : "At least 8 characters"}
          />
          <StrengthMeter password={form.password} />
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Create account</Button>
      </form>
      <p className="text-sm text-muted mt-6">
        Already have an account? <Link to="/login" state={location.state} className="link">Log in</Link>
      </p>
    </AuthLayout>
  );
}
