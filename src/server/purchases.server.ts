// Purchases and their files in SQL Server. Callers must check access first (requireActive).
import type { PurchaseValues } from "@/lib/purchases.functions";
import type { FileRef, Purchase, PurchaseSummary } from "@/lib/purchasing";
import { isConstraintError, lowerId, request, sql, withTransaction } from "./db.server";

const JOINS = `FROM purchase_ledger.purchases p
  LEFT JOIN purchase_ledger.categories c ON c.id = p.category_id
  LEFT JOIN purchase_ledger.sub_categories s ON s.id = p.sub_category_id
  LEFT JOIN purchase_ledger.departments d ON d.id = p.department_id
  LEFT JOIN purchase_ledger.requestors r ON r.id = p.requestor_id`;
const NAMES = `c.name AS category_name, s.name AS sub_category_name, d.name AS department_name, r.name AS requestor_name`;
// Style 23 is YYYY-MM-DD: dates stay plain strings, so no time zone can shift them.
const REORDER_DATE = `CONVERT(CHAR(10), p.reorder_date, 23) AS reorder_date`;

export async function listPurchases(): Promise<PurchaseSummary[]> {
  const { recordset } = await (
    await request()
  ).query<PurchaseSummary>(
    `SELECT p.id, p.item, p.brand, p.model, p.supplier_name, p.supplier_price, p.currency,
            ${REORDER_DATE}, c.name AS category_name, s.name AS sub_category_name
       ${JOINS} ORDER BY p.created_at DESC, p.id`,
  );
  return recordset.map((p) => ({ ...p, id: lowerId(p.id) }));
}

type FileKind = "photo" | "quotation" | "invoice";
type PurchaseRow = Omit<Purchase, "updated_at" | "photos" | "quotation_files" | "invoice_files"> & {
  updated_at: Date;
};

export async function getPurchase(id: string): Promise<Purchase | null> {
  const { recordsets } = (await (await request()).input("id", sql.UniqueIdentifier, id).query(
    `SELECT p.id, p.item, p.category_id, p.sub_category_id, p.brand, p.model, p.supplier_price,
            p.currency, p.reorder_interval, ${REORDER_DATE}, p.reminder_email, p.supplier_name,
            p.supplier_address, p.contact_person, p.supplier_email, p.contact_no, p.order_mode,
            p.order_portal, p.department_id, p.requestor_id, p.payment_terms, p.payment_mode,
            p.supplier_reason, p.secondary_supplier_name, p.secondary_contact_details,
            p.updated_at, ${NAMES}
       ${JOINS} WHERE p.id = @id;
     SELECT id, file_name, kind FROM purchase_ledger.purchase_files
      WHERE purchase_id = @id ORDER BY sort_order;`,
  )) as unknown as {
    recordsets: [PurchaseRow[], { id: string; file_name: string; kind: FileKind }[]];
  };
  const row = recordsets[0][0];
  if (!row) return null;
  const files = (kind: FileKind): FileRef[] =>
    recordsets[1]
      .filter((f) => f.kind === kind)
      .map((f) => ({ id: lowerId(f.id), name: f.file_name }));
  return {
    ...row,
    id: lowerId(row.id),
    category_id: lowerId(row.category_id),
    sub_category_id: lowerId(row.sub_category_id),
    department_id: lowerId(row.department_id),
    requestor_id: lowerId(row.requestor_id),
    updated_at: row.updated_at.toISOString(),
    photos: files("photo"),
    quotation_files: files("quotation"),
    invoice_files: files("invoice"),
  };
}

// Every editable column and its SQL type; INSERT and UPDATE are both generated from this list.
const COLUMNS = {
  item: sql.NVarChar(500),
  category_id: sql.UniqueIdentifier,
  sub_category_id: sql.UniqueIdentifier,
  brand: sql.NVarChar(200),
  model: sql.NVarChar(200),
  supplier_price: sql.Decimal(14, 2),
  currency: sql.NVarChar(10),
  reorder_interval: sql.NVarChar(20),
  reorder_date: sql.VarChar(10),
  reminder_email: sql.NVarChar(320),
  supplier_name: sql.NVarChar(300),
  supplier_address: sql.NVarChar(1000),
  contact_person: sql.NVarChar(200),
  supplier_email: sql.NVarChar(320),
  contact_no: sql.NVarChar(100),
  order_mode: sql.NVarChar(20),
  order_portal: sql.NVarChar(1000),
  department_id: sql.UniqueIdentifier,
  requestor_id: sql.UniqueIdentifier,
  payment_terms: sql.NVarChar(300),
  payment_mode: sql.NVarChar(300),
  supplier_reason: sql.NVarChar(2000),
  secondary_supplier_name: sql.NVarChar(300),
  secondary_contact_details: sql.NVarChar(1000),
} as const;
const COLUMN_NAMES = Object.keys(COLUMNS) as (keyof typeof COLUMNS)[];

/** Inserts (no id) or updates a purchase together with its attached files. Returns its id. */
export async function savePurchase(
  id: string | undefined,
  values: PurchaseValues,
  userId: string,
): Promise<string> {
  try {
    return await withTransaction(async (tx) => {
      const req = new sql.Request(tx);
      for (const name of COLUMN_NAMES)
        req.input(name, COLUMNS[name], values[name] || (values[name] === 0 ? 0 : null));

      let query: string;
      if (id) {
        req.input("id", sql.UniqueIdentifier, id);
        // A new reorder date needs a new reminder, so the "sent" mark is cleared.
        query = `UPDATE purchase_ledger.purchases
          SET ${COLUMN_NAMES.map((n) => `${n} = @${n}`).join(", ")}, updated_at = SYSUTCDATETIME(),
              reminder_sent_at = CASE WHEN reorder_date = CONVERT(DATE, @reorder_date, 23) THEN reminder_sent_at END
          OUTPUT inserted.id WHERE id = @id`;
      } else {
        req.input("created_by", sql.UniqueIdentifier, userId);
        query = `INSERT INTO purchase_ledger.purchases (${COLUMN_NAMES.join(", ")}, created_by)
          OUTPUT inserted.id VALUES (${COLUMN_NAMES.map((n) => `@${n}`).join(", ")}, @created_by)`;
      }
      const { recordset } = await req.query<{ id: string }>(query);
      const savedId = recordset[0]?.id;
      if (!savedId) throw new Error("Purchase not found.");
      await attachFiles(tx, savedId, values);
      return lowerId(savedId);
    });
  } catch (error) {
    if (isConstraintError(error))
      throw new Error("A selected list option no longer exists. Reload the page and try again.");
    throw error;
  }
}

/** Makes the purchase's files exactly those listed: links new uploads and deletes removed ones. */
async function attachFiles(tx: sql.Transaction, purchaseId: string, values: PurchaseValues) {
  const wanted = (
    [
      ["photo", values.photos],
      ["quotation", values.quotation_files],
      ["invoice", values.invoice_files],
    ] as const
  ).flatMap(([kind, files]) => files.map((f, sort) => ({ id: f.id, kind, sort })));
  await new sql.Request(tx)
    .input("purchase_id", sql.UniqueIdentifier, purchaseId)
    .input("wanted", sql.NVarChar(sql.MAX), JSON.stringify(wanted))
    .query(
      `DECLARE @w TABLE (id UNIQUEIDENTIFIER, kind NVARCHAR(20), sort INT);
       INSERT INTO @w SELECT id, kind, sort FROM OPENJSON(@wanted)
         WITH (id UNIQUEIDENTIFIER, kind NVARCHAR(20), sort INT);
       DELETE FROM purchase_ledger.purchase_files
        WHERE purchase_id = @purchase_id AND id NOT IN (SELECT id FROM @w);
       UPDATE f SET purchase_id = @purchase_id, kind = w.kind, sort_order = w.sort
         FROM purchase_ledger.purchase_files f JOIN @w w ON w.id = f.id
        WHERE f.purchase_id IS NULL OR f.purchase_id = @purchase_id;`,
    );
}

export async function deletePurchase(id: string): Promise<void> {
  // Attached files are removed by ON DELETE CASCADE.
  await (
    await request()
  )
    .input("id", sql.UniqueIdentifier, id)
    .query(`DELETE FROM purchase_ledger.purchases WHERE id = @id`);
}

export async function storeFile(file: File, userId: string): Promise<FileRef> {
  const name = file.name.slice(-260);
  const { recordset } = await (
    await request()
  )
    .input("file_name", sql.NVarChar(260), name)
    .input("content_type", sql.NVarChar(200), file.type.slice(0, 200))
    .input("data", sql.VarBinary(sql.MAX), Buffer.from(await file.arrayBuffer()))
    .input("uploaded_by", sql.UniqueIdentifier, userId)
    .query<{ id: string }>(
      `DELETE FROM purchase_ledger.purchase_files
        WHERE purchase_id IS NULL AND created_at < DATEADD(DAY, -7, SYSUTCDATETIME());
       INSERT INTO purchase_ledger.purchase_files (file_name, content_type, data, uploaded_by)
       OUTPUT inserted.id VALUES (@file_name, @content_type, @data, @uploaded_by);`,
    );
  return { id: lowerId(recordset[0]!.id), name };
}

export async function readFile(id: string) {
  const { recordset } = await (await request()).input("id", sql.UniqueIdentifier, id).query<{
    file_name: string;
    content_type: string;
    data: Buffer;
  }>(`SELECT file_name, content_type, data FROM purchase_ledger.purchase_files WHERE id = @id`);
  return recordset[0] ?? null;
}

/** Purchase records as given to the AI assistant: readable names, no files or internal ids. */
export async function purchasesForAi(limit: number) {
  const { recordset } = await (
    await request()
  )
    .input("limit", sql.Int, limit)
    .query<{ id: string; item: string }>(
      `SELECT TOP (@limit) p.id, p.item, p.brand, p.model, p.supplier_price, p.currency,
              p.supplier_name, p.contact_person, p.supplier_email, p.contact_no, p.order_mode,
              p.order_portal, p.payment_terms, p.payment_mode, p.supplier_reason,
              p.secondary_supplier_name, p.secondary_contact_details, ${REORDER_DATE},
              p.reorder_interval, ${NAMES}
         ${JOINS} ORDER BY p.created_at DESC`,
    );
  return recordset.map((p) => ({ ...p, id: lowerId(p.id) }));
}
