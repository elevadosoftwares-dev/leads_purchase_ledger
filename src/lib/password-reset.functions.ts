import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { emailSchema, newPasswordSchema } from "@/lib/auth.functions";
import { parseInput } from "@/lib/validate";

const tokenSchema = z.string().min(20).max(200);

/** Whether reset links can be emailed (SMTP configured); otherwise users ask an administrator. */
export const getRecoveryOptions = createServerFn({ method: "GET" }).handler(async () => {
  const { emailResetEnabled } = await import("@/server/password-reset.server");
  return { email: emailResetEnabled() };
});

export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator((d: { email: string }) => parseInput(z.object({ email: emailSchema }), d))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { requestPasswordReset: send } = await import("@/server/password-reset.server");
    // APP_URL is the site's public address. Set it in production so links never depend on the
    // request's Host header.
    const origin = process.env["APP_URL"] || new URL(getRequest().url).origin;
    await send(data.email, origin);
    return { ok: true };
  });

export const checkResetToken = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => parseInput(z.object({ token: tokenSchema }), d))
  .handler(async ({ data }) => {
    const { isResetTokenValid } = await import("@/server/password-reset.server");
    return { valid: await isResetTokenValid(data.token) };
  });

export const resetPassword = createServerFn({ method: "POST" })
  .validator((d: { token: string; password: string }) =>
    parseInput(z.object({ token: tokenSchema, password: newPasswordSchema }), d),
  )
  .handler(async ({ data }) => {
    const { resetPasswordWithToken } = await import("@/server/password-reset.server");
    await resetPasswordWithToken(data.token, data.password);
    return { ok: true };
  });
