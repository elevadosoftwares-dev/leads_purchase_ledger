import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { checkResetToken, resetPassword } from "@/lib/password-reset.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — Purchase Ledger" },
      { name: "description", content: "Set a new password using your secure recovery link." },
      { property: "og:title", content: "Reset password — Purchase Ledger" },
      {
        property: "og:description",
        content: "Set a new password using your secure recovery link.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});
function ResetPassword() {
  const [state, setState] = useState<"checking" | "ready" | "invalid" | "done">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [token, setToken] = useState("");
  useEffect(() => {
    // The emailed link carries the token after "#", so it never reaches server logs.
    const value = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    if (!value) {
      setState("invalid");
      return;
    }
    setToken(value);
    let active = true;
    checkResetToken({ data: { token: value } }).then(
      ({ valid }) => {
        if (active) setState(valid ? "ready" : "invalid");
      },
      () => {
        if (active) setState("invalid");
      },
    );
    return () => {
      active = false;
    };
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setMessage("Passwords do not match.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await resetPassword({ data: { token, password } });
      await qc.cancelQueries();
      qc.clear();
      setState("done");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to reset password.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-sm rounded-lg border bg-card p-8 shadow-card">
        <p className="mb-3 text-sm text-primary">Purchase Ledger</p>
        <h1 className="text-4xl">Reset password</h1>
        {state === "checking" && (
          <p className="mt-5" role="status">
            Checking recovery link…
          </p>
        )}
        {state === "invalid" && (
          <>
            <p className="mt-5" role="alert">
              This recovery link is missing or expired. Request a new link.
            </p>
            <Button asChild variant="outline" className="mt-5">
              <Link to="/auth">Back to sign in</Link>
            </Button>
          </>
        )}
        {state === "done" && (
          <>
            <p className="mt-5" role="status">
              Your password has been reset.
            </p>
            <Button className="mt-5" onClick={() => navigate({ to: "/auth", replace: true })}>
              Sign in
            </Button>
          </>
        )}
        {state === "ready" && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reset-new">New password</Label>
              <Input
                id="reset-new"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reset-confirm">Confirm new password</Label>
              <Input
                id="reset-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
            {message && (
              <p role="alert" className="text-sm text-destructive">
                {message}
              </p>
            )}
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Saving…" : "Reset password"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
