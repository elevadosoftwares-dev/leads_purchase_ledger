import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { listPurchases } from "@/lib/purchases.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AiAssistant } from "@/components/AiTools";

export const Route = createFileRoute("/_authenticated/purchases/")({
  head: () => ({
    meta: [
      { title: "Purchases — Purchase Ledger" },
      { name: "description", content: "All team purchases." },
      { property: "og:title", content: "Purchases — Purchase Ledger" },
      { property: "og:description", content: "All team purchases." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: List,
});

function List() {
  const [q, setQ] = useState("");
  const { data = [], isLoading } = useQuery({
    queryKey: ["purchases"],
    queryFn: () => listPurchases(),
  });
  const today = new Date().toISOString().slice(0, 10);
  const rows = data.filter((r) =>
    [r.item, r.brand, r.model, r.supplier_name, r.category_name, r.sub_category_name]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl">Purchases</h1>
          <p className="text-muted-foreground">{data.length} items in the ledger</p>
        </div>
        <Button asChild>
          <Link to="/purchases/new">
            <Plus className="h-4 w-4" /> New purchase
          </Link>
        </Button>
      </div>
      <AiAssistant />
      <div className="relative mt-6 max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search item description, brand, supplier…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="mt-6 overflow-hidden rounded-xl border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Item Description</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3">Reorder</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  Loading…
                </td>
              </tr>
            )}
            {!isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                  No purchases yet. Add your first one.
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const due = r.reorder_date && r.reorder_date <= today;
              return (
                <tr key={r.id} className="border-t hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <Link
                      to="/purchases/$id"
                      params={{ id: r.id }}
                      className="font-medium text-foreground hover:text-primary"
                    >
                      {r.item}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {[r.brand, r.model].filter(Boolean).join(" · ")}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {r.category_name ?? "—"}
                    {r.sub_category_name && (
                      <div className="text-xs text-muted-foreground">{r.sub_category_name}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">{r.supplier_name ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {r.supplier_price != null
                      ? `${r.currency ?? ""} ${Number(r.supplier_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {r.reorder_date ? (
                      <Badge variant={due ? "destructive" : "secondary"}>{r.reorder_date}</Badge>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
