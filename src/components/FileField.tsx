import { useState } from "react";
import { toast } from "sonner";
import { Paperclip, X } from "lucide-react";
import { fileUrl, type FileRef } from "@/lib/purchasing";
import { uploadFile } from "@/lib/purchases.functions";

export function FileField({
  label,
  value,
  onChange,
  accept,
  images,
}: {
  label: string;
  value: FileRef[];
  onChange: (v: FileRef[]) => void;
  accept?: string;
  images?: boolean;
}) {
  const [busy, setBusy] = useState(false);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const added: FileRef[] = [];
    try {
      for (const file of Array.from(files)) {
        const body = new FormData();
        body.set("file", file);
        added.push(await uploadFile({ data: body }));
      }
    } catch (e) {
      toast.error("Upload failed: " + (e as Error).message);
    } finally {
      if (added.length) onChange([...value, ...added]);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <div className={images ? "flex flex-wrap gap-2" : "space-y-1"}>
        {value.map((p) =>
          images ? (
            <div
              key={p.id}
              className="relative h-20 w-20 overflow-hidden rounded-md border bg-muted"
            >
              <a href={fileUrl(p)} target="_blank" rel="noreferrer">
                <img src={fileUrl(p)} alt={p.name} className="h-full w-full object-cover" />
              </a>
              <button
                type="button"
                aria-label="Remove"
                onClick={() => onChange(value.filter((x) => x.id !== p.id))}
                className="absolute right-0.5 top-0.5 rounded-full bg-card p-0.5 text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div key={p.id} className="flex items-center gap-2 text-sm">
              <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
              <a
                href={fileUrl(p)}
                target="_blank"
                rel="noreferrer"
                className="truncate text-primary underline-offset-2 hover:underline"
              >
                {p.name}
              </a>
              <button
                type="button"
                aria-label="Remove"
                onClick={() => onChange(value.filter((x) => x.id !== p.id))}
              >
                <X className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </div>
          ),
        )}
      </div>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
        <Paperclip className="h-4 w-4" />{" "}
        {busy ? "Uploading…" : images ? "Add photos" : "Attach files"}
        <input
          type="file"
          multiple
          hidden
          disabled={busy}
          accept={accept}
          onChange={(e) => {
            const input = e.target;
            void add(input.files).finally(() => {
              input.value = "";
            });
          }}
        />
      </label>
    </div>
  );
}
