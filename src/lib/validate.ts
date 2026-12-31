import type { z } from "zod";

/** Parses input with a zod schema; failures carry one readable sentence instead of zod's JSON. */
export function parseInput<S extends z.ZodTypeAny>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.join(".").replace(/_/g, " ");
  throw new Error([field, issue?.message ?? "Invalid input"].filter(Boolean).join(": "));
}
