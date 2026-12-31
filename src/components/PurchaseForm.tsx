import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FileField } from "@/components/FileField";
import { AiSmartFill } from "@/components/AiTools";
import {
  CURRENCIES,
  ORDER_MODES,
  REMINDER_DAYS_BEFORE,
  REORDER_INTERVALS,
  downloadIcs,
  googleCalUrl,
  nextReorderDate,
  type PurchaseInput,
  type ReorderInterval,
} from "@/lib/purchasing";
import { listMaster, type MasterTable } from "@/lib/masters.functions";

const selectCls =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-6 shadow-card">
      <h2 className="mb-5 text-2xl">{title}</h2>
      <div className="grid gap-5 md:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={"space-y-1.5" + (wide ? " md:col-span-2" : "")}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function MasterSelect({
  table,
  value,
  onChange,
  categoryId,
}: {
  table: MasterTable;
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  categoryId?: string | null | undefined;
}) {
  const { data = [] } = useQuery({
    queryKey: ["master", table],
    queryFn: () => listMaster({ data: table }),
  });
  const rows =
    table === "sub_categories" && categoryId
      ? data.filter((r) => r.category_id === categoryId)
      : data;
  return (
    <select
      className={selectCls}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">— Select —</option>
      {rows.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
    </select>
  );
}

export function PurchaseForm({
  initial,
  onSubmit,
  submitLabel,
  id,
}: {
  initial: PurchaseInput;
  onSubmit: (v: PurchaseInput) => Promise<void>;
  submitLabel: string;
  id?: string;
}) {
  const [v, setV] = useState<PurchaseInput>(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PurchaseInput>(k: K, val: PurchaseInput[K]) =>
    setV((s) => ({ ...s, [k]: val }));
  const txt = (k: keyof PurchaseInput) => ({
    value: (v[k] as string | null | undefined) ?? "",
    onChange: (e: { target: { value: string } }) => set(k, (e.target.value || null) as never),
  });

  return (
    <form
      className="space-y-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await onSubmit(v);
        } finally {
          setBusy(false);
        }
      }}
    >
      <AiSmartFill onFill={(x) => setV((s) => ({ ...s, ...x }))} />

      <Section title="Item Description">
        <Field label="Item Description *">
          <Input required {...txt("item")} />
        </Field>
        <Field label="Master category">
          <MasterSelect
            table="categories"
            value={v.category_id}
            onChange={(x) => setV((s) => ({ ...s, category_id: x, sub_category_id: null }))}
          />
        </Field>
        <Field label="Sub category">
          <MasterSelect
            table="sub_categories"
            categoryId={v.category_id}
            value={v.sub_category_id}
            onChange={(x) => set("sub_category_id", x)}
          />
        </Field>
        <Field label="Brand">
          <Input {...txt("brand")} />
        </Field>
        <Field label="Model">
          <Input {...txt("model")} />
        </Field>
        <Field label="Supplier price">
          <Input
            type="number"
            step="0.01"
            min="0"
            value={v.supplier_price ?? ""}
            onChange={(e) =>
              set("supplier_price", e.target.value === "" ? null : Number(e.target.value))
            }
          />
        </Field>
        <Field label="Currency">
          <select className={selectCls} {...txt("currency")}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <div className="md:col-span-2">
          <FileField
            label="Photos"
            images
            accept="image/*"
            value={v.photos}
            onChange={(x) => set("photos", x)}
          />
        </div>
      </Section>

      <Section title="Documents">
        <div>
          <FileField
            label="Quotation"
            value={v.quotation_files}
            onChange={(x) => set("quotation_files", x)}
          />
        </div>
        <FileField
          label="Invoice attachment"
          value={v.invoice_files}
          onChange={(x) => set("invoice_files", x)}
        />
      </Section>

      <Section title="Reorder reminder">
        <Field label="Reorder every">
          <select
            className={selectCls}
            value={v.reorder_interval ?? ""}
            onChange={(e) => {
              const interval = (e.target.value || null) as ReorderInterval | null;
              setV((s) => ({
                ...s,
                reorder_interval: interval,
                reorder_date: interval ? nextReorderDate(interval) : null,
              }));
            }}
          >
            <option value="">— No recurring reorder —</option>
            {REORDER_INTERVALS.map((i) => (
              <option key={i.value} value={i.value}>
                {i.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Send reminder email to">
          <Input type="email" {...txt("reminder_email")} />
        </Field>
        <p className="text-sm text-muted-foreground md:col-span-2">
          {v.reorder_date
            ? `Next reorder is due on ${v.reorder_date}. An email reminder is sent ${REMINDER_DAYS_BEFORE} days before, and the calendar event repeats on this schedule.`
            : "Choose how often this item is reordered to get reminders."}
        </p>
        {v.reorder_date && (
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                downloadIcs({
                  id: id ?? "new",
                  item: v.item || "Item",
                  reorder_date: v.reorder_date!,
                  reorder_interval: v.reorder_interval ?? null,
                  supplier_name: v.supplier_name ?? null,
                  brand: v.brand ?? null,
                  model: v.model ?? null,
                })
              }
            >
              <CalendarPlus className="h-4 w-4" /> Add to calendar (.ics)
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <a
                target="_blank"
                rel="noreferrer"
                href={googleCalUrl({
                  id: id ?? "new",
                  item: v.item || "Item",
                  reorder_date: v.reorder_date!,
                  reorder_interval: v.reorder_interval ?? null,
                  supplier_name: v.supplier_name ?? null,
                  brand: v.brand ?? null,
                  model: v.model ?? null,
                })}
              >
                Google Calendar
              </a>
            </Button>
          </div>
        )}
      </Section>

      <Section title="Supplier">
        <Field label="Supplier name">
          <Input {...txt("supplier_name")} />
        </Field>
        <Field label="Contact person">
          <Input {...txt("contact_person")} />
        </Field>
        <Field label="Address" wide>
          <Textarea rows={2} {...txt("supplier_address")} />
        </Field>
        <Field label="Email address">
          <Input type="email" {...txt("supplier_email")} />
        </Field>
        <Field label="Contact no.">
          <Input type="tel" {...txt("contact_no")} />
        </Field>
        <Field label="Mode of ordering">
          <select className={selectCls} {...txt("order_mode")}>
            <option value="">— Select —</option>
            {ORDER_MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label="Portal to order">
          <Input placeholder="https://" {...txt("order_portal")} />
        </Field>
        <Field label="Reason for choosing the supplier" wide>
          <Textarea rows={2} {...txt("supplier_reason")} />
        </Field>
      </Section>

      <Section title="Request & payment">
        <Field label="Leads department">
          <MasterSelect
            table="departments"
            value={v.department_id}
            onChange={(x) => set("department_id", x)}
          />
        </Field>
        <Field label="Purchase requestor">
          <MasterSelect
            table="requestors"
            value={v.requestor_id}
            onChange={(x) => set("requestor_id", x)}
          />
        </Field>
        <Field label="Payment terms">
          <Input placeholder="e.g. Net 30" {...txt("payment_terms")} />
        </Field>
        <Field label="Payment mode">
          <Input placeholder="e.g. Bank transfer" {...txt("payment_mode")} />
        </Field>
      </Section>

      <Section title="Secondary supplier">
        <Field label="Secondary supplier name">
          <Input {...txt("secondary_supplier_name")} />
        </Field>
        <Field label="Contact details">
          <Textarea rows={2} {...txt("secondary_contact_details")} />
        </Field>
      </Section>

      <div className="sticky bottom-4 flex justify-end">
        <Button type="submit" size="lg" disabled={busy} className="shadow-card">
          {busy ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
