import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { getCurrentUser } from "@/lib/auth.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Purchase Ledger — team purchasing helper" },
      {
        name: "description",
        content: "Record purchases, suppliers, quotations, invoices and get reorder reminders.",
      },
      { property: "og:title", content: "Purchase Ledger — team purchasing helper" },
      {
        property: "og:description",
        content: "Record purchases, suppliers, quotations, invoices and get reorder reminders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const { data: signedIn } = useQuery({ queryKey: ["session"], queryFn: () => getCurrentUser() });
  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground">
          Purchase Ledger
        </p>
        <h1 className="mt-4 max-w-3xl text-5xl leading-[1.05] text-foreground md:text-7xl">
          Every item, supplier and <em className="text-primary">reorder date</em> — in one ledger.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Attach photos, quotations and invoices. Get an email and calendar reminder 7 days before
          it's time to reorder.
        </p>
        <div className="mt-10 flex gap-3">
          <Button asChild size="lg">
            <Link to="/purchases">Open ledger</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            {signedIn ? <Link to="/account">Account</Link> : <Link to="/auth">Sign in</Link>}
          </Button>
        </div>
      </div>
    </main>
  );
}
