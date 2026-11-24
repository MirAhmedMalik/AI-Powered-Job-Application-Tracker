import { useState } from "react";
import { Sun, Moon, Monitor, Download, LogOut, UserRound, Lock, Palette, Database } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import { useConfirm } from "../context/ConfirmContext";
import { Alert, Input, PageHeader, PasswordInput, Spinner } from "../components/ui";
import { jobsApi } from "../services/jobs";
import { errorMessage, fmtDate, cn } from "../lib/format";

function Section({ icon: Icon, title, text, children }) {
  return (
    <section className="card p-5 sm:p-6 grid md:grid-cols-3 gap-4 md:gap-8">
      <div>
        <h2 className="font-bold flex items-center gap-2"><Icon className="size-4 text-primary" aria-hidden /> {title}</h2>
        <p className="text-sm text-muted mt-1">{text}</p>
      </div>
      <div className="md:col-span-2">{children}</div>
    </section>
  );
}

export default function Settings() {
  const { user, updateProfile, changePassword, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();

  const [name, setName] = useState(user?.name || "");
  const [savingName, setSavingName] = useState(false);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [pwError, setPwError] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [exporting, setExporting] = useState(false);

  const saveName = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Name can't be empty");
    setSavingName(true);
    try {
      await updateProfile({ name: name.trim() });
      toast.success("Name updated");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    setSavingName(false);
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwError("");
    if (pw.newPassword.length < 8) return setPwError("New password must be at least 8 characters");
    if (pw.newPassword !== pw.confirm) return setPwError("Passwords don't match");
    setSavingPw(true);
    try {
      await changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
      toast.success("Password changed");
    } catch (err) {
      setPwError(errorMessage(err));
    }
    setSavingPw(false);
  };

  const exportAll = async () => {
    setExporting(true);
    try {
      await jobsApi.exportCsv();
      toast.success("CSV downloaded");
    } catch (err) {
      toast.error(errorMessage(err, "Export failed"));
    }
    setExporting(false);
  };

  const onPw = (e) => setPw({ ...pw, [e.target.name]: e.target.value });

  const THEMES = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your profile, security and preferences." />

      {user?.isDemo && (
        <Alert tone="info" className="mb-6 max-w-4xl">Name and password can't be changed in the demo. Theme and export work as usual.</Alert>
      )}

      <div className="space-y-4 sm:space-y-6 max-w-4xl">
        <Section icon={UserRound} title="Profile" text="This name appears in your dashboard and reminder emails.">
          <form onSubmit={saveName} className="space-y-4">
            <Input label="Full name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required disabled={user?.isDemo} />
            <Input label="Email" value={user?.isDemo ? "Demo account" : user?.email || ""} disabled hint={user?.createdAt ? `Member since ${fmtDate(user.createdAt)}` : undefined} />
            <button className="btn btn-primary" disabled={user?.isDemo || savingName || name.trim() === user?.name}>
              {savingName && <Spinner />} Save name
            </button>
          </form>
        </Section>

        <Section icon={Lock} title="Password" text="Use at least 8 characters. A mix of letters, numbers and symbols is best.">
          <form onSubmit={savePassword} className="space-y-4" noValidate>
            {pwError && <p role="alert" className="rounded-md border border-danger/25 bg-danger-soft text-danger text-sm px-3 py-2.5">{pwError}</p>}
            <PasswordInput label="Current password" name="currentPassword" autoComplete="current-password" value={pw.currentPassword} onChange={onPw} required />
            <div className="grid sm:grid-cols-2 gap-4">
              <PasswordInput label="New password" name="newPassword" autoComplete="new-password" value={pw.newPassword} onChange={onPw} required />
              <PasswordInput label="Confirm new password" name="confirm" autoComplete="new-password" value={pw.confirm} onChange={onPw} required />
            </div>
            <button className="btn btn-primary" disabled={user?.isDemo || savingPw || !pw.currentPassword || !pw.newPassword}>
              {savingPw && <Spinner />} Change password
            </button>
          </form>
        </Section>

        <Section icon={Palette} title="Appearance" text="Pick a theme. System follows your device setting.">
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-3">
            {THEMES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                role="radio"
                aria-checked={theme === value}
                onClick={() => setTheme(value)}
                className={cn(
                  "rounded-2xl border-2 p-4 flex flex-col items-center gap-2 text-sm font-semibold transition-colors",
                  theme === value ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-surface-2"
                )}
              >
                <Icon className="size-5" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </Section>

        <Section icon={Database} title="Your data" text="Download every application as a CSV file (opens in Excel or Google Sheets).">
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-secondary" onClick={exportAll} disabled={exporting}>
              {exporting ? <Spinner /> : <Download className="size-4" aria-hidden />} Export all jobs
            </button>
            <button
              className="btn btn-secondary hover:text-rose-600"
              onClick={async () => {
                if (await confirm({ title: user?.isDemo ? "Leave the demo?" : "Log out?", message: user?.isDemo ? "Your changes in this demo will be lost." : "You'll need to log in again.", confirmText: user?.isDemo ? "Leave demo" : "Log out", danger: false })) logout(user?.isDemo ? "/" : "/login");
              }}
            >
              <LogOut className="size-4" aria-hidden /> {user?.isDemo ? "Leave demo" : "Log out"}
            </button>
          </div>
        </Section>
      </div>
    </>
  );
}
