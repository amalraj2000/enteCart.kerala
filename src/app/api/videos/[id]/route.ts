import { db } from "@/lib/db";
import { parseId } from "@/lib/validate";

export const dynamic = "force-dynamic";
const H = { "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes" };

/**
 * Serves an uploaded product video (public). Supports Range requests, which Safari/iOS need to play video.
 * Videos live in the database, so a naive version downloaded the WHOLE file from the database for every little range request (seconds each, on a
 * phone). Now: a range request reads only the slice it needs (in pieces of at most CHUNK bytes, so playback starts at once), and the full file is
 * loaded into a small in-memory cache in the background, so repeat plays are instant.
 */
const CHUNK = 1_000_000;
const MAX_CACHED = 6;
const cache = new Map<number, { mime: string; buf: Buffer }>();
const loading = new Set<number>();

function warm(id: number) { // background: keep the whole video in memory for the next requests
  if (cache.has(id) || loading.has(id)) return;
  loading.add(id);
  db().then((c) => c.execute({ sql: "SELECT mime, data FROM product_videos WHERE id = ?", args: [id] })).then((r) => {
    const row = r.rows[0];
    if (!row) return;
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as number);
    cache.set(id, { mime: String(row.mime), buf: Buffer.from(row.data as ArrayBuffer) });
  }).catch(() => {}).finally(() => loading.delete(id));
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return new Response("Not found", { status: 404 });
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  const hasRange = !!range && !!(range[1] || range[2]);

  let mime: string, size: number, read: (start: number, end: number) => Promise<Buffer>;
  const hit = cache.get(id);
  if (hit) { mime = hit.mime; size = hit.buf.length; read = async (s, e) => hit.buf.subarray(s, e + 1) as Buffer; }
  else if (!hasRange) { // a plain request for the whole file
    const row = (await (await db()).execute({ sql: "SELECT mime, data FROM product_videos WHERE id = ?", args: [id] })).rows[0];
    if (!row) return new Response("Not found", { status: 404 });
    const buf = Buffer.from(row.data as ArrayBuffer);
    return new Response(new Uint8Array(buf), { headers: { ...H, "Content-Type": String(row.mime), "Content-Length": String(buf.length) } });
  } else {
    const c = await db();
    const meta = (await c.execute({ sql: "SELECT mime, length(data) AS n FROM product_videos WHERE id = ?", args: [id] })).rows[0];
    if (!meta) return new Response("Not found", { status: 404 });
    mime = String(meta.mime); size = Number(meta.n);
    read = async (s, e) => Buffer.from((await c.execute({ sql: "SELECT substr(data, ?, ?) AS d FROM product_videos WHERE id = ?", args: [s + 1, e - s + 1, id] })).rows[0].d as ArrayBuffer);
    warm(id);
  }

  if (!hasRange) return new Response(new Uint8Array(await read(0, size - 1)), { headers: { ...H, "Content-Type": mime, "Content-Length": String(size) } });
  const start = range![1] ? Number(range![1]) : Math.max(0, size - Number(range![2]));
  let end = range![1] && range![2] ? Number(range![2]) : size - 1;
  end = Math.min(end, size - 1, start + CHUNK - 1); // open-ended ("0-") requests get one piece; the player asks for the next one
  if (start > end || start >= size) return new Response(null, { status: 416, headers: { ...H, "Content-Range": `bytes */${size}` } });
  const body = await read(start, end);
  return new Response(new Uint8Array(body), { status: 206, headers: { ...H, "Content-Type": mime, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(body.length) } });
}
