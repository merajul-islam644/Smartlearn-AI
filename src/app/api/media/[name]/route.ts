import { loadFeedMedia, mediaContentType } from "@/lib/files";
import { apiError, withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ name: string }> };

/** Stream a feed video to any signed-in user. Supports HTTP Range requests
 * so seeking works without downloading the whole file. */
export async function GET(req: Request, { params }: Params) {
  return withUser(async () => {
    const { name } = await params;
    const buffer = loadFeedMedia(name);
    if (!buffer) return apiError(404, "Media not found.", undefined, "not_found");

    const type = mediaContentType(name);
    const range = req.headers.get("range");
    const total = buffer.length;

    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/);
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(parseInt(m[2], 10), total - 1) : Math.min(start + 1_500_000, total - 1);
        if (start <= end && start < total) {
          const chunk = buffer.subarray(start, end + 1);
          return new Response(new Uint8Array(chunk), {
            status: 206,
            headers: {
              "Content-Type": type,
              "Content-Length": String(chunk.length),
              "Content-Range": `bytes ${start}-${end}/${total}`,
              "Accept-Ranges": "bytes",
              "Cache-Control": "private, max-age=3600",
            },
          });
        }
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${total}` },
        });
      }
    }

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": type,
        "Content-Length": String(total),
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=3600",
      },
    });
  });
}
