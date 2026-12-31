import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth-middleware";
import { emailSchema, newPasswordSchema } from "@/lib/auth.functions";
import { validateAccessChange, type AccountRole } from "@/lib/access";
import { parseInput } from "@/lib/validate";

const PAGE_SIZE = 50;
const roleSchema = z.enum(["admin", "user"]);

export type Account = { id: string; email: string; role: AccountRole; suspended: boolean };

export const listAccounts = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .validator((page: number) => parseInput(z.number().int().min(1).max(100_000), page))
  .handler(async ({ data: page }): Promise<{ users: Account[]; hasMore: boolean }> => {
    const { request, sql, lowerId } = await import("@/server/db.server");
    const { recordset } = await (
      await request()
    )
      .input("offset", sql.Int, (page - 1) * PAGE_SIZE)
      .input("take", sql.Int, PAGE_SIZE + 1)
      .query<Account>(
        `SELECT id, email, role, suspended FROM purchase_ledger.users
          ORDER BY created_at, id OFFSET @offset ROWS FETCH NEXT @take ROWS ONLY`,
      );
    return {
      hasMore: recordset.length > PAGE_SIZE,
      users: recordset.slice(0, PAGE_SIZE).map((u) => ({ ...u, id: lowerId(u.id) })),
    };
  });

export const createAccount = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((d: { email: string; password: string; role: AccountRole }) =>
    parseInput(z.object({ email: emailSchema, password: newPasswordSchema, role: roleSchema }), d),
  )
  .handler(async ({ data }) => {
    const { request, sql, isDuplicateKeyError } = await import("@/server/db.server");
    const { hashPassword } = await import("@/server/crypto.server");
    try {
      await (
        await request()
      )
        .input("email", sql.NVarChar(320), data.email)
        .input("password_hash", sql.NVarChar(256), await hashPassword(data.password))
        .input("role", sql.NVarChar(10), data.role)
        .query(
          `INSERT INTO purchase_ledger.users (email, password_hash, role)
           VALUES (@email, @password_hash, @role)`,
        );
    } catch (error) {
      if (isDuplicateKeyError(error)) throw new Error("This email address already has an account.");
      throw error;
    }
    return { ok: true };
  });

export const changeAccountAccess = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((d: { userId: string; role: AccountRole; suspended: boolean }) =>
    parseInput(
      z.object({ userId: z.string().uuid(), role: roleSchema, suspended: z.boolean() }),
      d,
    ),
  )
  .handler(async ({ context, data }) => {
    const actor = context.user.userId;
    validateAccessChange(actor, data.userId.toLowerCase(), data.role, data.suspended);
    const { request, sql } = await import("@/server/db.server");
    // The exclusive table lock serializes changes, and the caller is re-checked under it, so two
    // administrators demoting each other at the same moment cannot leave the app without one.
    const { rowsAffected } = await (
      await request()
    )
      .input("actor", sql.UniqueIdentifier, actor)
      .input("id", sql.UniqueIdentifier, data.userId)
      .input("role", sql.NVarChar(10), data.role)
      .input("suspended", sql.Bit, data.suspended)
      .query(
        `UPDATE target SET role = @role, suspended = @suspended
           FROM purchase_ledger.users AS target WITH (TABLOCKX)
          WHERE target.id = @id
            AND EXISTS (SELECT 1 FROM purchase_ledger.users AS a WITH (TABLOCKX)
                         WHERE a.id = @actor AND a.role = N'admin' AND a.suspended = 0)`,
      );
    if (!rowsAffected[0]) throw new Error("Account not found.");
    return { ok: true };
  });

/** An administrator sets a new password for someone else, who is then signed out everywhere. */
export const setAccountPassword = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((d: { userId: string; password: string }) =>
    parseInput(z.object({ userId: z.string().uuid(), password: newPasswordSchema }), d),
  )
  .handler(async ({ context, data }) => {
    if (data.userId.toLowerCase() === context.user.userId)
      throw new Error("Change your own password on the Account page.");
    const { request } = await import("@/server/db.server");
    const { hashPassword } = await import("@/server/crypto.server");
    const { setPassword } = await import("@/server/password-reset.server");
    await setPassword(await request(), data.userId, await hashPassword(data.password));
    return { ok: true };
  });
