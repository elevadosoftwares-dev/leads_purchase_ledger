import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  changeAccountAccess,
  createAccount,
  listAccounts,
  setAccountPassword,
} from "@/lib/admin.functions";
import { Route as AccountLayout } from "./route";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({
    meta: [
      { title: "User access — Purchase Ledger" },
      { name: "description", content: "Manage team account roles and access." },
      { property: "og:title", content: "User access — Purchase Ledger" },
      { property: "og:description", content: "Manage team account roles and access." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Users,
});

function AddAccount() {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "user">("user");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await createAccount({ data: { email, password, role } });
      setEmail("");
      setPassword("");
      setRole("user");
      await qc.invalidateQueries({ queryKey: ["accounts"] });
      toast.success(
        "Account created. Share the password with the user; they can change it on the Account page.",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to create the account.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-6 shadow-card"
    >
      <h2 className="w-full text-2xl">Add a user</h2>
      <Input
        type="email"
        aria-label="Email"
        placeholder="Email"
        autoComplete="off"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="flex-1 basis-48"
      />
      <Input
        type="password"
        aria-label="Initial password"
        placeholder="Initial password (min. 8 characters)"
        autoComplete="new-password"
        minLength={8}
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="flex-1 basis-48"
      />
      <select
        aria-label="Role"
        className="h-9 rounded-md border bg-background px-3 text-sm"
        value={role}
        onChange={(e) => setRole(e.target.value === "admin" ? "admin" : "user")}
      >
        <option value="user">User</option>
        <option value="admin">Admin</option>
      </select>
      <Button type="submit" disabled={busy}>
        {busy ? "Adding…" : "Add user"}
      </Button>
    </form>
  );
}

function SetPassword({ id, email }: { id: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open)
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        Set password
      </Button>
    );
  const close = () => {
    setOpen(false);
    setPassword("");
  };
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await setAccountPassword({ data: { userId: id, password } });
          toast.success(`Password changed for ${email}. They need to sign in again.`);
          close();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Unable to set the password.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <Input
        type="password"
        autoFocus
        aria-label={`New password for ${email}`}
        placeholder="New password"
        autoComplete="new-password"
        minLength={8}
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-44"
      />
      <Button type="submit" disabled={busy}>
        Save
      </Button>
      <Button type="button" variant="ghost" onClick={close}>
        Cancel
      </Button>
    </form>
  );
}

function Users() {
  const { user } = AccountLayout.useRouteContext();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const qc = useQueryClient();
  const { data, error, isPending } = useQuery({
    queryKey: ["accounts", page],
    queryFn: () => listAccounts({ data: page }),
  });
  async function update(id: string, role: "admin" | "user", suspended: boolean) {
    if (
      !window.confirm(
        suspended
          ? "Suspend this account’s access to purchases and files?"
          : "Update this account’s access?",
      )
    )
      return;
    setBusy(id);
    try {
      await changeAccountAccess({ data: { userId: id, role, suspended } });
      await qc.invalidateQueries({ queryKey: ["accounts"] });
      toast.success("Account access updated.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to update account.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <section>
      <h1 className="text-5xl">User access</h1>
      <AddAccount />
      {isPending && <p className="mt-6 text-muted-foreground">Loading accounts…</p>}
      {error && (
        <p role="alert" className="mt-6 text-destructive">
          {error.message}
        </p>
      )}
      <div className="mt-6 divide-y border-y">
        {data?.users.map((account) => (
          <div key={account.id} className="flex flex-wrap items-center gap-3 py-4">
            <div className="min-w-0 flex-1 basis-48">
              <p className="break-all font-medium">{account.email}</p>
              <p className="text-sm text-muted-foreground">
                {account.suspended ? "Suspended" : "Active"}
                {account.id === user.id ? " · You" : ""}
              </p>
            </div>
            <select
              aria-label={`Role for ${account.email}`}
              className="h-9 rounded-md border bg-background px-3 text-sm"
              value={account.role}
              disabled={account.id === user.id || busy !== null}
              onChange={(e) =>
                update(account.id, e.target.value === "admin" ? "admin" : "user", account.suspended)
              }
            >
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
            <Button
              variant={account.suspended ? "outline" : "ghost"}
              disabled={account.id === user.id || busy !== null}
              onClick={() => update(account.id, account.role, !account.suspended)}
            >
              {account.suspended ? "Restore access" : "Suspend"}
            </Button>
            {account.id !== user.id && <SetPassword id={account.id} email={account.email} />}
          </div>
        ))}
      </div>
      {data && (
        <div className="mt-4 flex items-center justify-end gap-3">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-sm">Page {page}</span>
          <Button variant="outline" disabled={!data.hasMore} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
