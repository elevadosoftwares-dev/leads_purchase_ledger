import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Wand2, ClipboardCheck, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { askAssistant, extractPurchase, reviewPurchase } from "@/lib/ai.functions";
import type { PurchaseInput } from "@/lib/purchasing";

const box = "rounded-xl border bg-card p-6 shadow-card";
const msg = (e: unknown) => (e instanceof Error ? e.message : "AI request failed.");

export function AiAssistant() {
  const ask = useServerFn(askAssistant);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ answer: string; relatedIds: string[] } | null>(null);
  const [err, setErr] = useState("");
  async function run(question: string) {
    setBusy(true);
    setErr("");
    setRes(null);
    try {
      setRes(await ask({ data: { question } }));
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(false);
    }
  }
  const examples = [
    "Which items are due for reorder this month?",
    "Which supplier do we buy from most?",
    "Which items have no backup supplier?",
  ];
  return (
    <section className={box + " mt-6"}>
      <h2 className="mb-1 flex items-center gap-2 text-2xl">
        <Bot className="h-5 w-5 text-primary" /> Ask the purchasing assistant
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Ask anything about your purchases, suppliers, prices or reorders.
      </p>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) run(q);
        }}
      >
        <Textarea
          rows={2}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. What is our cheapest PT supplier?"
          className="flex-1"
        />
        <Button type="submit" disabled={busy || !q.trim()}>
          {busy ? "Thinking…" : "Ask"}
        </Button>
      </form>
      <div className="mt-2 flex flex-wrap gap-2">
        {examples.map((x) => (
          <Button
            key={x}
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setQ(x);
              run(x);
            }}
          >
            {x}
          </Button>
        ))}
      </div>
      {err && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {err}
        </p>
      )}
      {res && (
        <div className="mt-4 space-y-3">
          <p className="whitespace-pre-wrap text-sm">{res.answer}</p>
          {res.relatedIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {res.relatedIds.map((id) => (
                <Link
                  key={id}
                  to="/purchases/$id"
                  params={{ id }}
                  className="text-xs text-primary underline"
                >
                  Open item
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function AiSmartFill({ onFill }: { onFill: (v: Partial<PurchaseInput>) => void }) {
  const extract = useServerFn(extractPurchase);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const r = await extract({ data: { text } });
      const filled = Object.fromEntries(
        Object.entries(r).filter(([, v]) => v !== null && v !== ""),
      ) as Partial<PurchaseInput>;
      onFill(filled);
      toast.success(`Filled ${Object.keys(filled).length} fields — please check before saving.`);
    } catch (e) {
      toast.error(msg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={box}>
      <h2 className="mb-1 flex items-center gap-2 text-2xl">
        <Wand2 className="h-5 w-5 text-primary" /> Smart fill
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Paste a quotation, invoice, supplier email or a short description, and AI fills in the
        matching fields.
      </p>
      <Textarea
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste text here…"
      />
      <Button
        type="button"
        className="mt-3"
        variant="outline"
        disabled={busy || text.trim().length < 5}
        onClick={run}
      >
        {busy ? "Reading…" : "Fill the form"}
      </Button>
    </section>
  );
}

type Review = {
  summary: string;
  missing: string[];
  risks: string[];
  comparison: string;
  orderMessage: string;
};
export function AiReview({ id }: { id: string }) {
  const review = useServerFn(reviewPurchase);
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<Review | null>(null);
  const [err, setErr] = useState("");
  const list = (t: string, xs: string[]) =>
    xs.length > 0 && (
      <div>
        <h3 className="text-sm font-medium">{t}</h3>
        <ul className="ml-5 list-disc text-sm">
          {xs.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
    );
  return (
    <section className={box}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-2xl">
          <ClipboardCheck className="h-5 w-5 text-primary" /> AI review
        </h2>
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr("");
            try {
              setR(await review({ data: { id } }));
            } catch (e) {
              setErr(msg(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Reviewing…" : r ? "Review again" : "Review this purchase"}
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Checks missing details, compares suppliers and drafts an order message.
      </p>
      {err && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {err}
        </p>
      )}
      {r && (
        <div className="mt-4 space-y-4">
          <p className="text-sm">{r.summary}</p>
          {list("Missing details", r.missing)}
          {list("Things to watch", r.risks)}
          <div>
            <h3 className="text-sm font-medium">Supplier comparison</h3>
            <p className="text-sm">{r.comparison}</p>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Draft order message</h3>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  navigator.clipboard.writeText(r.orderMessage);
                  toast.success("Copied");
                }}
              >
                <Copy className="h-4 w-4" /> Copy
              </Button>
            </div>
            <p className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{r.orderMessage}</p>
          </div>
        </div>
      )}
    </section>
  );
}
