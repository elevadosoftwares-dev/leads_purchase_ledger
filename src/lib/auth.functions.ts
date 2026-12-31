import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-middleware";
import { parseInput } from "@/lib/validate";
import type { AccountRole } from "@/lib/access";

export type CurrentUser = { id: string; email: string; role: AccountRole; suspended: boolean };

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(320);
export const newPasswordSchema = z.string().min(8, "Use at least 8 characters.").max(200);

/** The signed-in user, or null. */
export const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async (): Promise<CurrentUser | null> => {
    const { getSessionUser } = await import("@/server/auth.server");
    const user = await getSessionUser();
    return (
      user && { id: user.userId, email: user.email, role: user.role, suspended: user.suspended }
    );
  },
);

const signInSchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(320),
  password: z.string().min(1).max(200),
});

export const signIn = createServerFn({ method: "POST" })
  .validator((d: { email: string; password: string }) => parseInput(signInSchema, d))
  .handler(async ({ data }) => {
    const { request, sql } = await import("@/server/db.server");
    const { verifyPassword, getDummyHash } = await import("@/server/crypto.server");
    const { createSession } = await import("@/server/auth.server");

    const { recordset } = await (
      await request()
    )
      .input("email", sql.NVarChar(320), data.email)
      .query<{
        id: string;
        password_hash: string;
      }>(`SELECT id, password_hash FROM purchase_ledger.users WHERE email = @email`);
    const user = recordset[0];
    const ok = await verifyPassword(data.password, user?.password_hash ?? (await getDummyHash()));
    if (!user || !ok) throw new Error("Incorrect email or password.");

    await createSession(user.id);
    return { ok: true };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { destroySession } = await import("@/server/auth.server");
  await destroySession();
  return { ok: true };
});

/** True while the app has no accounts, so the first administrator can be created. */
export const isSetupRequired = createServerFn({ method: "GET" }).handler(async () => {
  const { request } = await import("@/server/db.server");
  const { recordset } = await (
    await request()
  ).query(`SELECT TOP 1 1 AS found FROM purchase_ledger.users`);
  return recordset.length === 0;
});

const credentialsSchema = z.object({ email: emailSchema, password: newPasswordSchema });

/** Creates the very first account as administrator and signs it in. Refused once any user exists. */
export const createFirstAdmin = createServerFn({ method: "POST" })
  .validator((d: { email: string; password: string }) => parseInput(credentialsSchema, d))
  .handler(async ({ data }) => {
    const { request, sql } = await import("@/server/db.server");
    const { hashPassword } = await import("@/server/crypto.server");
    const { createSession } = await import("@/server/auth.server");
    // The lock hints make the "no users yet" check and the insert atomic.
    const { recordset } = await (
      await request()
    )
      .input("email", sql.NVarChar(320), data.email)
      .input("password_hash", sql.NVarChar(256), await hashPassword(data.password))
      .query<{ id: string }>(
        `INSERT INTO purchase_ledger.users (email, password_hash, role)
         OUTPUT inserted.id
         SELECT @email, @password_hash, N'admin'
          WHERE NOT EXISTS (SELECT 1 FROM purchase_ledger.users WITH (TABLOCKX, HOLDLOCK))`,
      );
    const id = recordset[0]?.id;
    if (!id) throw new Error("An account already exists. Please sign in instead.");
    await createSession(id);
    return { ok: true };
  });

const changePasswordSchema = z.object({
  current: z.string().min(1).max(200),
  password: newPasswordSchema,
});

/** Changes the signed-in user's own password. Other devices are signed out; this one stays in. */
export const changePassword = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((d: { current: string; password: string }) => parseInput(changePasswordSchema, d))
  .handler(async ({ context, data }) => {
    const { request, sql } = await import("@/server/db.server");
    const { hashPassword, verifyPassword } = await import("@/server/crypto.server");
    const { createSession } = await import("@/server/auth.server");
    const { setPassword } = await import("@/server/password-reset.server");
    const { recordset } = await (
      await request()
    )
      .input("id", sql.UniqueIdentifier, context.user.userId)
      .query<{
        password_hash: string;
      }>(`SELECT password_hash FROM purchase_ledger.users WHERE id = @id`);
    if (!recordset[0] || !(await verifyPassword(data.current, recordset[0].password_hash)))
      throw new Error("Current password is incorrect.");
    await setPassword(await request(), context.user.userId, await hashPassword(data.password));
    await createSession(context.user.userId);
    return { ok: true };
  });
