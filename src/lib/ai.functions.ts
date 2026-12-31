import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireActive } from "@/lib/auth-middleware";
import { CURRENCIES, ORDER_MODES } from "@/lib/purchasing";

const ROLE =
  "You are a purchasing assistant for an industrial team (NDT inspection supplies). Today is ";

export const askAssistant = createServerFn({ method: "POST" })
  .middleware([requireActive])
  .validator((d: { question: string }) => {
    const question = String(d?.question ?? "")
      .trim()
      .slice(0, 1000);
    if (!question) throw new Error("Please type a question.");
    return { question };
  })
  .handler(async ({ data }) => {
    const { purchasesForAi } = await import("@/server/purchases.server");
    const rows = await purchasesForAi(500);
    const { aiObject } = await import("@/server/ai.server");
    return aiObject(
      `${ROLE}${new Date().toISOString().slice(0, 10)}. Answer questions using only the purchase records provided as JSON. Be concise and practical; use short bullet lists when helpful. If the data does not contain the answer, say so. List matching item descriptions in relatedIds by their id (max 10).`,
      `Purchase records:\n${JSON.stringify(rows)}\n\nQuestion: ${data.question}`,
      z.object({ answer: z.string(), relatedIds: z.array(z.string()) }),
    );
  });

export const extractPurchase = createServerFn({ method: "POST" })
  .middleware([requireActive])
  .validator((d: { text: string }) => {
    const text = String(d?.text ?? "")
      .trim()
      .slice(0, 15000);
    if (text.length < 5) throw new Error("Paste a description, quotation or email first.");
    return { text };
  })
  .handler(async ({ data }) => {
    const { aiObject } = await import("@/server/ai.server");
    const s = z.string().nullable();
    return aiObject(
      `Extract purchase details from the pasted text (quotation, invoice, email or a description). Use null when a value is not stated; never invent values. currency must be one of ${CURRENCIES.join(", ")} or null. order_mode must be one of ${ORDER_MODES.join(", ")} or null. supplier_price is a number per unit without currency symbols.`,
      data.text,
      z.object({
        item: s,
        brand: s,
        model: s,
        supplier_price: z.number().nullable(),
        currency: z.enum(CURRENCIES).nullable(),
        supplier_name: s,
        supplier_address: s,
        contact_person: s,
        supplier_email: s,
        contact_no: s,
        order_mode: z.enum(ORDER_MODES).nullable(),
        order_portal: s,
        payment_terms: s,
        payment_mode: s,
      }),
    );
  });

export const reviewPurchase = createServerFn({ method: "POST" })
  .middleware([requireActive])
  .validator((d: { id: string }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d?.id ?? "")) throw new Error("Invalid purchase.");
    return d;
  })
  .handler(async ({ data }) => {
    const { getPurchase, purchasesForAi } = await import("@/server/purchases.server");
    const p = await getPurchase(data.id);
    if (!p) throw new Error("Purchase not found.");
    const similar = (await purchasesForAi(300)).filter((x) => x.id !== p.id);
    const { aiObject } = await import("@/server/ai.server");
    return aiObject(
      `${ROLE}${new Date().toISOString().slice(0, 10)}. Review one purchase record. missing: important empty fields worth completing (plain-language labels). risks: concerns such as single supplier, no payment terms, unusual price. comparison: compare price and supplier with similar items from the other records (or say none found). orderMessage: a polite, ready-to-send order request to the supplier suitable for the order mode, signed "Purchasing team". Keep each list under 6 items.`,
      `Purchase:\n${JSON.stringify(p)}\n\nOther records:\n${JSON.stringify(similar)}`,
      z.object({
        summary: z.string(),
        missing: z.array(z.string()),
        risks: z.array(z.string()),
        comparison: z.string(),
        orderMessage: z.string(),
      }),
    );
  });
