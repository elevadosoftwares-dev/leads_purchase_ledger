import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireActive, requireAdmin } from "@/lib/auth-middleware";
import { parseInput } from "@/lib/validate";

// The table name is placed in the SQL text, so it must only ever come from this list.
const tableSchema = z.enum(["categories", "sub_categories", "departments", "requestors"]);

export type MasterTable = z.infer<typeof tableSchema>;
export type MasterRow = { id: string; name: string; category_id: string | null };

export const listMaster = createServerFn({ method: "GET" })
  .middleware([requireActive])
  .validator((table: MasterTable) => parseInput(tableSchema, table))
  .handler(async ({ data: table }): Promise<MasterRow[]> => {
    const { request, lowerId } = await import("@/server/db.server");
    const category = table === "sub_categories" ? "category_id" : "NULL AS category_id";
    const { recordset } = await (
      await request()
    ).query<MasterRow>(`SELECT id, name, ${category} FROM purchase_ledger.${table} ORDER BY name`);
    return recordset.map((r) => ({
      ...r,
      id: lowerId(r.id),
      category_id: lowerId(r.category_id),
    }));
  });

const addSchema = z
  .object({
    table: tableSchema,
    name: z.string().trim().min(1, "Enter a name.").max(200),
    categoryId: z.string().uuid().optional(),
  })
  .refine((d) => (d.table === "sub_categories") === !!d.categoryId, "Choose a master category.");

export const addMaster = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((d: z.input<typeof addSchema>) => parseInput(addSchema, d))
  .handler(async ({ data }) => {
    const { request, sql, isDuplicateKeyError } = await import("@/server/db.server");
    const req = (await request()).input("name", sql.NVarChar(200), data.name);
    try {
      if (data.table === "sub_categories")
        await req
          .input("category_id", sql.UniqueIdentifier, data.categoryId)
          .query(
            `INSERT INTO purchase_ledger.sub_categories (category_id, name) VALUES (@category_id, @name)`,
          );
      else await req.query(`INSERT INTO purchase_ledger.${data.table} (name) VALUES (@name)`);
    } catch (error) {
      if (isDuplicateKeyError(error))
        throw new Error(
          data.table === "sub_categories" ? "Already exists under this category" : "Already exists",
        );
      throw error;
    }
    return { ok: true };
  });

export const removeMaster = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((d: { table: MasterTable; id: string }) =>
    parseInput(z.object({ table: tableSchema, id: z.string().uuid() }), d),
  )
  .handler(async ({ data }) => {
    const { request, sql, isConstraintError } = await import("@/server/db.server");
    try {
      await (
        await request()
      )
        .input("id", sql.UniqueIdentifier, data.id)
        .query(`DELETE FROM purchase_ledger.${data.table} WHERE id = @id`);
    } catch (error) {
      if (isConstraintError(error))
        throw new Error("Cannot be removed: a sub category is still used by a purchase.");
      throw error;
    }
    return { ok: true };
  });
