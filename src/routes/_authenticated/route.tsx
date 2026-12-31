import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { getCurrentUser, signOut as endSession } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";
import { useAccountAccess } from "@/hooks/use-account-access";
import { canManageAccounts } from "@/lib/access";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const user = await getCurrentUser();
    if (!user) throw redirect({ to: "/auth" });
    return { user };
  },
  component: Layout,
});

function Layout() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: access, isPending, error } = useAccountAccess();
  const admin = access && canManageAccounts(access.role, access.suspended);
  async function signOut() {
    await endSession();
    await qc.cancelQueries();
    qc.clear();
    navigate({ to: "/auth", replace: true });
  }
  const link = "rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground";
  const active = { className: "rounded-md px-3 py-1.5 text-sm bg-accent text-accent-foreground" };
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/60 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link to="/purchases" className="font-display text-2xl text-primary">
            Purchase Ledger
          </Link>
          <nav className="flex gap-1">
            <Link
              to="/purchases"
              className={link}
              activeProps={active}
              activeOptions={{ exact: true }}
            >
              Purchases
            </Link>
            {admin && (
              <Link to="/masters" className={link} activeProps={active}>
                Master lists
              </Link>
            )}
            {admin && (
              <Link to="/users" className={link} activeProps={active}>
                Users
              </Link>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">{user.email}</span>
            <Link to="/account" className={link} activeProps={active}>
              Account
            </Link>
            <Button size="sm" variant="ghost" onClick={signOut}>
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        {isPending ? (
          <p role="status">Checking account access…</p>
        ) : error ? (
          <p role="alert">Unable to check account access. Please sign out and try again.</p>
        ) : access?.suspended ? (
          <div>
            <h1 className="text-4xl">Account suspended</h1>
            <p className="mt-4 text-muted-foreground">
              Contact your administrator to restore access.
            </p>
          </div>
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}
