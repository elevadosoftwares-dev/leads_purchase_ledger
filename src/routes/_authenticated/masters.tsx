import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { addMaster, listMaster, removeMaster, type MasterTable } from "@/lib/masters.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAccountAccess } from "@/hooks/use-account-access";
import { canManageAccounts } from "@/lib/access";

export const Route = createFileRoute("/_authenticated/masters")({
  head: () => ({
    meta: [
      { title: "Master lists — Purchase Ledger" },
      {
        name: "description",
        content: "Manage categories, sub categories, departments and requestors.",
      },
      { property: "og:title", content: "Master lists — Purchase Ledger" },
      {
        property: "og:description",
        content: "Manage categories, sub categories, departments and requestors.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Masters,
});

const selectCls =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

function MasterCard({ table, title }: { table: MasterTable; title: string }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const { data = [] } = useQuery({
    queryKey: ["master", table],
    queryFn: () => listMaster({ data: table }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["master", table] });

  return (
    <div className="rounded-xl border bg-card p-6 shadow-card">
      <h2 className="text-2xl">{title}</h2>
      <form
        className="mt-4 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          try {
            await addMaster({ data: { table, name } });
          } catch (error) {
            return void toast.error((error as Error).message);
          }
          setName("");
          refresh();
        }}
      >
        <Input placeholder="Add new…" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit">Add</Button>
      </form>
      <ul className="mt-4 divide-y">
        {data.map((r) => (
          <li key={r.id} className="flex items-center justify-between py-2 text-sm">
            {r.name}
            <button
              aria-label={`Remove ${r.name}`}
              className="text-muted-foreground hover:text-destructive"
              onClick={async () => {
                try {
                  await removeMaster({ data: { table, id: r.id } });
                } catch (error) {
                  return void toast.error((error as Error).message);
                }
                refresh();
                // Removing a category also removes its sub categories.
                if (table === "categories")
                  qc.invalidateQueries({ queryKey: ["master", "sub_categories"] });
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
        {data.length === 0 && <li className="py-2 text-sm text-muted-foreground">Nothing yet.</li>}
      </ul>
    </div>
  );
}

function SubCategoryCard() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const { data: categories = [] } = useQuery({
    queryKey: ["master", "categories"],
    queryFn: () => listMaster({ data: "categories" }),
  });
  const { data: subs = [] } = useQuery({
    queryKey: ["master", "sub_categories"],
    queryFn: () => listMaster({ data: "sub_categories" }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["master", "sub_categories"] });
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "";

  return (
    <div className="rounded-xl border bg-card p-6 shadow-card">
      <h2 className="text-2xl">Sub categories</h2>
      <form
        className="mt-4 flex flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !categoryId) return;
          try {
            await addMaster({ data: { table: "sub_categories", name, categoryId } });
          } catch (error) {
            return void toast.error((error as Error).message);
          }
          setName("");
          refresh();
        }}
      >
        <select
          className={selectCls}
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">— Master category —</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <Input placeholder="Add new…" value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit">Add</Button>
        </div>
      </form>
      <ul className="mt-4 divide-y">
        {subs.map((r) => (
          <li key={r.id} className="flex items-center justify-between py-2 text-sm">
            <span>
              {r.name}
              <span className="ml-2 text-xs text-muted-foreground">
                {catName(r.category_id ?? "")}
              </span>
            </span>
            <button
              aria-label={`Remove ${r.name}`}
              className="text-muted-foreground hover:text-destructive"
              onClick={async () => {
                try {
                  await removeMaster({ data: { table: "sub_categories", id: r.id } });
                } catch (error) {
                  return void toast.error((error as Error).message);
                }
                refresh();
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
        {subs.length === 0 && <li className="py-2 text-sm text-muted-foreground">Nothing yet.</li>}
      </ul>
    </div>
  );
}

function Masters() {
  const { data: access } = useAccountAccess();
  if (!access || !canManageAccounts(access.role, access.suspended))
    return <p role="alert">Administrator access required.</p>;
  return (
    <div>
      <h1 className="text-5xl">Master lists</h1>
      <p className="text-muted-foreground">Options shown in the purchase form dropdowns.</p>
      <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <MasterCard table="categories" title="Categories" />
        <SubCategoryCard />
        <MasterCard table="departments" title="Leads departments" />
        <MasterCard table="requestors" title="Purchase requestors" />
      </div>
    </div>
  );
}
