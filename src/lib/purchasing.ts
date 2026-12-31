/** An uploaded file attached to a purchase; its content is served by /api/files/:id. */
export type FileRef = { id: string; name: string };
export type OrderMode = (typeof ORDER_MODES)[number];

/** What the purchase form edits. */
export interface PurchaseInput {
  item: string;
  category_id?: string | null;
  sub_category_id?: string | null;
  brand?: string | null;
  model?: string | null;
  supplier_price?: number | null;
  currency?: string | null;
  reorder_interval?: ReorderInterval | null;
  reorder_date?: string | null;
  reminder_email?: string | null;
  supplier_name?: string | null;
  supplier_address?: string | null;
  contact_person?: string | null;
  supplier_email?: string | null;
  contact_no?: string | null;
  order_mode?: OrderMode | null;
  order_portal?: string | null;
  department_id?: string | null;
  requestor_id?: string | null;
  payment_terms?: string | null;
  payment_mode?: string | null;
  supplier_reason?: string | null;
  secondary_supplier_name?: string | null;
  secondary_contact_details?: string | null;
  photos: FileRef[];
  quotation_files: FileRef[];
  invoice_files: FileRef[];
}

/** A saved purchase, with the names of the master-list rows it points to. */
export type Purchase = Required<PurchaseInput> & {
  id: string;
  updated_at: string;
  category_name: string | null;
  sub_category_name: string | null;
  department_name: string | null;
  requestor_name: string | null;
};

export type PurchaseSummary = Pick<
  Purchase,
  | "id"
  | "item"
  | "brand"
  | "model"
  | "supplier_name"
  | "supplier_price"
  | "currency"
  | "reorder_date"
  | "category_name"
  | "sub_category_name"
>;

export const MAX_FILE_MB = 20;
export const ORDER_MODES = ["Email", "Phone", "WhatsApp", "Web portal"] as const;
export const CURRENCIES = ["SGD", "USD", "EUR", "GBP", "MYR", "INR", "CNY", "JPY", "AUD"] as const;
export const REMINDER_DAYS_BEFORE = 7;

export type ReorderInterval = "30_days" | "3_months" | "6_months" | "yearly";
export const REORDER_INTERVALS: { value: ReorderInterval; label: string }[] = [
  { value: "30_days", label: "Every 30 days" },
  { value: "3_months", label: "Every 3 months" },
  { value: "6_months", label: "Every 6 months" },
  { value: "yearly", label: "Yearly" },
];

export function intervalLabel(v: string | null | undefined) {
  return REORDER_INTERVALS.find((i) => i.value === v)?.label ?? "";
}

/** Next reorder due date (YYYY-MM-DD) for a recurring interval, counted from `from` (default today). */
export function nextReorderDate(interval: ReorderInterval, from?: string) {
  const d = from ? new Date(from + "T00:00:00Z") : new Date();
  if (from === undefined) d.setUTCHours(0, 0, 0, 0);
  if (interval === "30_days") {
    d.setUTCDate(d.getUTCDate() + 30);
  } else {
    const months = interval === "3_months" ? 3 : interval === "6_months" ? 6 : 12;
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
  }
  return d.toISOString().slice(0, 10);
}

/** iCalendar recurrence rule for a reorder interval. */
export function intervalRrule(interval: string | null | undefined) {
  switch (interval) {
    case "30_days":
      return "FREQ=DAILY;INTERVAL=30";
    case "3_months":
      return "FREQ=MONTHLY;INTERVAL=3";
    case "6_months":
      return "FREQ=MONTHLY;INTERVAL=6";
    case "yearly":
      return "FREQ=YEARLY";
    default:
      return "";
  }
}

export const fileUrl = (file: FileRef) => `/api/files/${file.id}`;

/** Date (YYYY-MM-DD) on which the reorder reminder is due. */
export function reminderDueDate(reorderDate: string) {
  const d = new Date(reorderDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - REMINDER_DAYS_BEFORE);
  return d.toISOString().slice(0, 10);
}

function icsEscape(s: string) {
  return s.replace(/[\\,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
}

export function buildIcs(
  p: Pick<
    Purchase,
    "id" | "item" | "reorder_date" | "reorder_interval" | "supplier_name" | "brand" | "model"
  >,
) {
  if (!p.reorder_date) return "";
  const rrule = intervalRrule(p.reorder_interval);
  const start = p.reorder_date.replace(/-/g, "");
  const endD = new Date(p.reorder_date + "T00:00:00Z");
  endD.setUTCDate(endD.getUTCDate() + 1);
  const end = endD.toISOString().slice(0, 10).replace(/-/g, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const desc = [p.brand, p.model, p.supplier_name && `Supplier: ${p.supplier_name}`]
    .filter(Boolean)
    .join(" · ");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Purchase Ledger//EN",
    "BEGIN:VEVENT",
    `UID:${p.id}@purchase-ledger`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    ...(rrule ? [`RRULE:${rrule}`] : []),
    `SUMMARY:${icsEscape("Reorder: " + p.item)}`,
    `DESCRIPTION:${icsEscape(desc)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape("Reorder " + p.item)}`,
    `TRIGGER:-P${REMINDER_DAYS_BEFORE}D`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function downloadIcs(p: Parameters<typeof buildIcs>[0]) {
  const blob = new Blob([buildIcs(p)], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `reorder-${p.item.replace(/\W+/g, "-")}.ics`;
  a.click();
}

export function googleCalUrl(p: Parameters<typeof buildIcs>[0]) {
  if (!p.reorder_date) return "";
  const s = p.reorder_date.replace(/-/g, "");
  const e = new Date(p.reorder_date + "T00:00:00Z");
  e.setUTCDate(e.getUTCDate() + 1);
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: "Reorder: " + p.item,
    dates: `${s}/${e.toISOString().slice(0, 10).replace(/-/g, "")}`,
    details: [p.brand, p.model, p.supplier_name].filter(Boolean).join(" · "),
  });
  const rrule = intervalRrule(p.reorder_interval);
  if (rrule) q.set("recur", "RRULE:" + rrule);
  return "https://calendar.google.com/calendar/render?" + q.toString();
}
