import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Trash2, CalendarPlus } from "lucide-react";
import { deletePurchase, getPurchase } from "@/lib/purchases.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  downloadIcs,
  googleCalUrl,
  fileUrl,
  intervalLabel,
  REMINDER_DAYS_BEFORE,
  type FileRef,
} from "@/lib/purchasing";
import { AiReview } from "@/components/AiTools";
import { type ReactNode } from "react";

export const Route = createFileRoute("/_authenticated/purchases/$id")({
  head: () => ({
    meta: [
      { title: "Purchase details — Purchase Ledger" },
      { name: "description", content: "View a purchase." },
      { property: "og:title", content: "Purchase details — Purchase Ledger" },
      { property: "og:description", content: "View a purchase." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ViewPurchase,
});

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm sm:col-span-2">{children || "—"}</dd>
    </div>
  );
}

function FileLinks({ files, images }: { files: FileRef[]; images?: boolean }) {
  if (files.length === 0) return <>—</>;
  return (
    <div className="flex flex-wrap gap-3">
      {files.map((p) =>
        images ? (
          <a key={p.id} href={fileUrl(p)} target="_blank" rel="noreferrer">
            <img
              src={fileUrl(p)}
              alt={p.name}
              className="h-20 w-20 rounded-md border object-cover"
            />
          </a>
        ) : (
          <a
            key={p.id}
            href={fileUrl(p)}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline underline-offset-2"
          >
            {p.name}
          </a>
        ),
      )}
    </div>
  );
}

function ViewPurchase() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: p, isLoading } = useQuery({
    queryKey: ["purchase", id],
    queryFn: () => getPurchase({ data: { id } }),
  });
  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!p) return <p className="text-muted-foreground">Purchase not found.</p>;

  const due = p.reorder_date && p.reorder_date <= new Date().toISOString().slice(0, 10);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl">{p.item}</h1>
          <p className="text-muted-foreground">
            {[p.brand, p.model].filter(Boolean).join(" · ") || "Purchase details"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild>
            <Link to="/purchases/$id/edit" params={{ id }}>
              <Pencil className="h-4 w-4" /> Edit
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={async () => {
              if (!confirm("Delete this purchase?")) return;
              try {
                await deletePurchase({ data: { id } });
              } catch (error) {
                return void toast.error((error as Error).message);
              }
              qc.invalidateQueries({ queryKey: ["purchases"] });
              navigate({ to: "/purchases" });
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete
          </Button>
        </div>
      </div>

      <AiReview id={id} />

      <section className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-2xl">Item Description</h2>
        <dl className="divide-y">
          <Row label="Master category">{p.category_name}</Row>
          <Row label="Sub category">{p.sub_category_name}</Row>
          <Row label="Brand">{p.brand}</Row>
          <Row label="Model">{p.model}</Row>
          <Row label="Supplier price">
            {p.supplier_price != null
              ? `${p.currency ?? ""} ${Number(p.supplier_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
              : ""}
          </Row>
          <Row label="Photos">
            <FileLinks files={p.photos} images />
          </Row>
        </dl>
      </section>

      <section className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-2xl">Documents</h2>
        <dl className="divide-y">
          <Row label="Quotation">
            <FileLinks files={p.quotation_files} />
          </Row>
          <Row label="Invoice attachment">
            <FileLinks files={p.invoice_files} />
          </Row>
        </dl>
      </section>

      <section className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-2xl">Reorder reminder</h2>
        <dl className="divide-y">
          <Row label="Repeats">{intervalLabel(p.reorder_interval)}</Row>
          <Row label="Next reorder date">
            {p.reorder_date ? (
              <Badge variant={due ? "destructive" : "secondary"}>{p.reorder_date}</Badge>
            ) : (
              ""
            )}
          </Row>
          <Row label="Reminder email">{p.reminder_email}</Row>
        </dl>
        {p.reorder_date && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => downloadIcs(p)}>
              <CalendarPlus className="h-4 w-4" /> Add to calendar (.ics)
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <a target="_blank" rel="noreferrer" href={googleCalUrl(p)}>
                Google Calendar
              </a>
            </Button>
            <p className="w-full text-sm text-muted-foreground">
              Email reminder goes out {REMINDER_DAYS_BEFORE} days before the reorder date.
            </p>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-2xl">Supplier</h2>
        <dl className="divide-y">
          <Row label="Supplier name">{p.supplier_name}</Row>
          <Row label="Contact person">{p.contact_person}</Row>
          <Row label="Address">{p.supplier_address}</Row>
          <Row label="Email address">{p.supplier_email}</Row>
          <Row label="Contact no.">{p.contact_no}</Row>
          <Row label="Mode of ordering">{p.order_mode}</Row>
          <Row label="Portal to order">
            {p.order_portal ? (
              <a
                className="text-primary underline underline-offset-2"
                href={p.order_portal}
                target="_blank"
                rel="noreferrer"
              >
                {p.order_portal}
              </a>
            ) : (
              ""
            )}
          </Row>
          <Row label="Reason for choosing the supplier">{p.supplier_reason}</Row>
        </dl>
      </section>

      <section className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-2xl">Request & payment</h2>
        <dl className="divide-y">
          <Row label="Leads department">{p.department_name}</Row>
          <Row label="Purchase requestor">{p.requestor_name}</Row>
          <Row label="Payment terms">{p.payment_terms}</Row>
          <Row label="Payment mode">{p.payment_mode}</Row>
        </dl>
      </section>

      <section className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-2xl">Secondary supplier</h2>
        <dl className="divide-y">
          <Row label="Secondary supplier name">{p.secondary_supplier_name}</Row>
          <Row label="Contact details">{p.secondary_contact_details}</Row>
        </dl>
      </section>
    </div>
  );
}
