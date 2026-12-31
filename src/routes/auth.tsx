import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFirstAdmin, isSetupRequired, signIn } from "@/lib/auth.functions";
import { getRecoveryOptions, requestPasswordReset } from "@/lib/password-reset.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Purchase Ledger" },
      { name: "description", content: "Sign in to your team's purchase ledger." },
      { property: "og:title", content: "Sign in — Purchase Ledger" },
      { property: "og:description", content: "Sign in to your team's purchase ledger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  // On a brand-new installation the first person to open this page creates the administrator.
  const setup = useQuery({ queryKey: ["setup-required"], queryFn: () => isSetupRequired() });
  const recovery = useQuery({
    queryKey: ["recovery-options"],
    queryFn: () => getRecoveryOptions(),
  });
  const [forgot, setForgot] = useState(false);
  const mode = setup.data ? "setup" : forgot ? "forgot" : "in";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (mode === "forgot") {
        await requestPasswordReset({ data: { email } });
        setMessage("If an account exists for this email, a password reset link has been sent.");
      } else {
        await (mode === "setup" ? createFirstAdmin : signIn)({ data: { email, password } });
        qc.clear();
        navigate({ to: "/purchases" });
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Unable to continue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-lg border bg-card p-8 shadow-card">
        <h1 className="text-4xl">
          {mode === "in"
            ? "Welcome back"
            : mode === "forgot"
              ? "Forgot password"
              : "Create administrator"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Purchase Ledger</p>
        {setup.isError && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            The database cannot be reached. Check DATABASE_URL and the server log.
          </p>
        )}
        {mode === "setup" && (
          <p className="mt-4 text-sm">
            No accounts exist yet. The account you create here becomes the administrator.
          </p>
        )}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <Label htmlFor="pw">Password</Label>
              <Input
                id="pw"
                type="password"
                autoComplete={mode === "in" ? "current-password" : "new-password"}
                required
                minLength={mode === "setup" ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          )}
          {mode === "forgot" && recovery.data?.email === false && (
            <p className="text-sm">
              Reset emails are not set up. Ask an administrator to set a new password for you on the
              Users page.
            </p>
          )}
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
          <Button
            type="submit"
            className="w-full"
            disabled={busy || setup.isPending || (mode === "forgot" && !recovery.data?.email)}
          >
            {busy
              ? "Please wait…"
              : mode === "in"
                ? "Sign in"
                : mode === "forgot"
                  ? "Send reset link"
                  : "Create account"}
          </Button>
        </form>
        {mode === "in" && (
          <Button
            variant="link"
            className="mt-2 w-full"
            disabled={busy}
            onClick={() => {
              setForgot(true);
              setMessage("");
            }}
          >
            Forgot password?
          </Button>
        )}
        {mode === "forgot" && (
          <Button
            variant="ghost"
            className="mt-2 w-full"
            disabled={busy}
            onClick={() => {
              setForgot(false);
              setMessage("");
            }}
          >
            Back to sign in
          </Button>
        )}
        {mode === "in" && (
          <p className="mt-3 text-center text-xs text-muted-foreground">
            New accounts are created by an administrator.
          </p>
        )}
      </div>
    </main>
  );
}
