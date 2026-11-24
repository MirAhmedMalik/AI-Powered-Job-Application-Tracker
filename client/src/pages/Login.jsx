import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/layout/AuthLayout";
import TryDemoButton from "../components/demo/TryDemoButton";
import { Alert, Button, Input, PasswordInput } from "../components/ui";
import { errorMessage } from "../lib/format";

export default function Login() {
  const { login, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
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
    if (!form.email.trim()) local.email = "Enter your email";
    if (!form.password) local.password = "Enter your password";
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      await login(form.email.trim(), form.password);
      navigate(location.state?.from || "/dashboard", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Log in" subtitle="Pick up where you left off.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {notice && !error && <Alert tone="info">{notice}</Alert>}
        <Alert>{error}</Alert>
        <Input label="Email" name="email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={onChange} error={errors.email} autoFocus />
        <PasswordInput label="Password" name="password" autoComplete="current-password" value={form.password} onChange={onChange} error={errors.password} />
        <Button type="submit" size="lg" className="w-full" loading={busy}>Log in</Button>
        <TryDemoButton variant="secondary" size="lg" className="w-full">Try the demo instead</TryDemoButton>
      </form>
      <p className="text-sm text-muted mt-6">
        New here? <Link to="/register" state={location.state} className="link">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
