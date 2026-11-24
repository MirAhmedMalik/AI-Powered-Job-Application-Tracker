import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Button } from "../ui";
import { errorMessage } from "../../lib/format";

// opens a private demo account (no sign-up), then goes to the dashboard
export default function TryDemoButton({ children = "Try demo", ...props }) {
  const { startDemo } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  // free hosting sleeps: tell people why the first click can be slow
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => toast.info("The server is waking up. This can take up to a minute."), 4000);
    return () => clearTimeout(t);
  }, [busy, toast]);

  const open = async () => {
    setBusy(true);
    try {
      await startDemo();
      navigate("/dashboard");
    } catch (err) {
      toast.error(errorMessage(err, "Could not open the demo"));
      setBusy(false);
    }
  };

  return (
    <Button onClick={open} loading={busy} {...props}>
      {busy ? "Opening demo" : children}
    </Button>
  );
}
