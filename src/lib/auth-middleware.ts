import { createMiddleware } from "@tanstack/react-start";
import { canManageAccounts, canManagePurchases } from "@/lib/access";

/** Requires a signed-in user (even a suspended one) and provides it as `context.user`. */
export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { getSessionUser } = await import("@/server/auth.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Please sign in again.");
  return next({ context: { user } });
});

/** Requires an account that is not suspended. Everything touching purchases or files uses this. */
export const requireActive = createMiddleware({ type: "function" })
  .middleware([requireAuth])
  .server(async ({ next, context }) => {
    if (!canManagePurchases(context.user.suspended)) throw new Error("Your account is suspended.");
    return next();
  });

/** Requires an active administrator. */
export const requireAdmin = createMiddleware({ type: "function" })
  .middleware([requireAuth])
  .server(async ({ next, context }) => {
    if (!canManageAccounts(context.user.role, context.user.suspended))
      throw new Error("Administrator access required.");
    return next();
  });
