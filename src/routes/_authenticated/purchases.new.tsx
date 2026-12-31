import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { savePurchase } from "@/lib/purchases.functions";
import { PurchaseForm } from "@/components/PurchaseForm";

export const Route = createFileRoute("/_authenticated/purchases/new")({
  head: () => ({
    meta: [
      { title: "New purchase — Purchase Ledger" },
      { name: "description", content: "Record a new purchase." },
      { property: "og:title", content: "New purchase — Purchase Ledger" },
      { property: "og:description", content: "Record a new purchase." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewPurchase,
});

function NewPurchase() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-5xl">New purchase</h1>
      <PurchaseForm
        submitLabel="Save purchase"
        initial={{
          item: "",
          currency: "SGD",
          reminder_email: user.email,
          photos: [],
          quotation_files: [],
          invoice_files: [],
        }}
        onSubmit={async (v) => {
          let id: string;
          try {
            ({ id } = await savePurchase({ data: { values: v } }));
          } catch (error) {
            return void toast.error((error as Error).message);
          }
          qc.invalidateQueries({ queryKey: ["purchases"] });
          toast.success("Purchase saved");
          navigate({ to: "/purchases/$id", params: { id } });
        }}
      />
    </div>
  );
}
