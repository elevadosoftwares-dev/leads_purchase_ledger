import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getPurchase, savePurchase } from "@/lib/purchases.functions";
import { PurchaseForm } from "@/components/PurchaseForm";

export const Route = createFileRoute("/_authenticated/purchases/$id_/edit")({
  head: () => ({
    meta: [
      { title: "Edit purchase — Purchase Ledger" },
      { name: "description", content: "Edit purchase details." },
      { property: "og:title", content: "Edit purchase — Purchase Ledger" },
      { property: "og:description", content: "Edit purchase details." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EditPurchase,
});

function EditPurchase() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["purchase", id],
    queryFn: () => getPurchase({ data: { id } }),
  });
  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!data) return <p className="text-muted-foreground">Purchase not found.</p>;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-5xl">Edit: {data.item}</h1>
      <PurchaseForm
        key={data.updated_at}
        id={id}
        submitLabel="Save changes"
        initial={data}
        onSubmit={async (v) => {
          try {
            await savePurchase({ data: { id, values: v } });
          } catch (error) {
            return void toast.error((error as Error).message);
          }
          qc.invalidateQueries({ queryKey: ["purchases"] });
          qc.invalidateQueries({ queryKey: ["purchase", id] });
          toast.success("Saved");
          navigate({ to: "/purchases/$id", params: { id } });
        }}
      />
    </div>
  );
}
