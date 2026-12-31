import { createFileRoute } from "@tanstack/react-router";

const INLINE_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "text/plain",
]);

// Sends an uploaded photo, quotation or invoice to a signed-in, active user.
export const Route = createFileRoute("/api/files/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getSessionUser } = await import("@/server/auth.server");
        const user = await getSessionUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        if (user.suspended) return new Response("Forbidden", { status: 403 });
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.id))
          return new Response("Not found", { status: 404 });

        const { readFile } = await import("@/server/purchases.server");
        const file = await readFile(params.id);
        if (!file) return new Response("Not found", { status: 404 });

        // Only open known-safe types in the browser; anything else (HTML, SVG, ...) could run
        // script on this origin, so it is sent as a plain download.
        const type = file.content_type.toLowerCase();
        const inline = INLINE_TYPES.has(type);
        return new Response(new Uint8Array(file.data), {
          headers: {
            "content-type": inline ? type : "application/octet-stream",
            "content-length": String(file.data.length),
            "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.file_name)}`,
            "x-content-type-options": "nosniff",
            "cache-control": "private, no-store",
          },
        });
      },
    },
  },
});
