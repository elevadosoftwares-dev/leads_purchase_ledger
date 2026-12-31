import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireActive } from "@/lib/auth-middleware";
import { MAX_FILE_MB, ORDER_MODES, type PurchaseInput } from "@/lib/purchasing";
import { parseInput } from "@/lib/validate";

const idSchema = z.object({ id: z.string().uuid() });
const text = (max: number) => z.string().trim().max(max).nullish();
const uuid = z.string().uuid().nullish();
const files = z
  .array(z.object({ id: z.string().uuid(), name: z.string() }))
  .max(100)
  .default([]);

// Lengths match the columns in database/schema.sql.
const purchaseSchema = z.object({
  item: z.string().trim().min(1, "Enter an item description.").max(500),
  category_id: uuid,
  sub_category_id: uuid,
  brand: text(200),
  model: text(200),
  supplier_price: z.number().min(0).max(999_999_999_999.99).nullish(),
  currency: text(10),
  reorder_interval: z.enum(["30_days", "3_months", "6_months", "yearly"]).nullish(),
  reorder_date: z.string().date().nullish(),
  reminder_email: text(320),
  supplier_name: text(300),
  supplier_address: text(1000),
  contact_person: text(200),
  supplier_email: text(320),
  contact_no: text(100),
  order_mode: z.enum(ORDER_MODES).nullish(),
  order_portal: text(1000),
  department_id: uuid,
  requestor_id: uuid,
  payment_terms: text(300),
  payment_mode: text(300),
  supplier_reason: text(2000),
  secondary_supplier_name: text(300),
  secondary_contact_details: text(1000),
  photos: files,
  quotation_files: files,
  invoice_files: files,
});

export type PurchaseValues = z.output<typeof purchaseSchema>;

export const listPurchases = createServerFn({ method: "GET" })
  .middleware([requireActive])
  .handler(async () => {
    const { listPurchases: list } = await import("@/server/purchases.server");
    return list();
  });

export const getPurchase = createServerFn({ method: "GET" })
  .middleware([requireActive])
  .validator((d: { id: string }) => parseInput(idSchema, d))
  .handler(async ({ data }) => {
    const { getPurchase: get } = await import("@/server/purchases.server");
    return get(data.id);
  });

/** Creates a purchase, or updates it when `id` is given. */
export const savePurchase = createServerFn({ method: "POST" })
  .middleware([requireActive])
  .validator((d: { id?: string; values: PurchaseInput }) =>
    parseInput(z.object({ id: z.string().uuid().optional(), values: purchaseSchema }), d),
  )
  .handler(async ({ context, data }) => {
    const { savePurchase: save } = await import("@/server/purchases.server");
    return { id: await save(data.id, data.values, context.user.userId) };
  });

export const deletePurchase = createServerFn({ method: "POST" })
  .middleware([requireActive])
  .validator((d: { id: string }) => parseInput(idSchema, d))
  .handler(async ({ data }) => {
    const { deletePurchase: remove } = await import("@/server/purchases.server");
    await remove(data.id);
    return { ok: true };
  });

/** Stores one uploaded file. It is attached to a purchase when the form is saved. */
export const uploadFile = createServerFn({ method: "POST" })
  .middleware([requireActive])
  .validator((d: FormData) => {
    const file = d instanceof FormData ? d.get("file") : null;
    if (!(file instanceof File)) throw new Error("Choose a file.");
    if (file.size === 0) throw new Error(`${file.name} is empty.`);
    if (file.size > MAX_FILE_MB * 1024 * 1024)
      throw new Error(`${file.name} is larger than ${MAX_FILE_MB} MB.`);
    return file;
  })
  .handler(async ({ context, data: file }) => {
    const { storeFile } = await import("@/server/purchases.server");
    return storeFile(file, context.user.userId);
  });
