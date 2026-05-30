import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

function getWorkspaceRoot() {
  return path.resolve(process.cwd(), "workspace");
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  await params;
  const url = new URL(request.url);
  const rawPath = url.searchParams.get("path");

  if (!rawPath) {
    return NextResponse.json({ ok: false, error: "Missing path" }, { status: 400 });
  }

  const fullPath = path.resolve(rawPath);
  const root = getWorkspaceRoot();

  if (!fullPath.startsWith(root)) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const stat = await fsPromises.stat(fullPath).catch(() => null);
  if (!stat || !stat.isFile()) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType =
    ext === ".mp4"
      ? "video/mp4"
      : ext === ".vtt"
        ? "text/vtt; charset=utf-8"
        : ext === ".json"
          ? "application/json; charset=utf-8"
          : ext === ".ass"
            ? "text/plain; charset=utf-8"
          : ext === ".wav"
            ? "audio/wav"
            : "application/octet-stream";

  const rangeHeader = request.headers.get("range");
  const size = stat.size;

  if (ext === ".mp4" && rangeHeader) {
    const m = rangeHeader.match(/^bytes=(\d+)-(\d+)?$/);
    if (m) {
      const start = Number(m[1]);
      const end = m[2] ? Number(m[2]) : size - 1;
      const safeStart = Math.max(0, Math.min(size - 1, start));
      const safeEnd = Math.max(safeStart, Math.min(size - 1, end));

      const nodeStream = fs.createReadStream(fullPath, {
        start: safeStart,
        end: safeEnd,
      });

      const webStream = new ReadableStream({
        start(controller) {
          nodeStream.on("data", (chunk) => {
            const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
            controller.enqueue(new Uint8Array(buf));
          });
          nodeStream.on("end", () => controller.close());
          nodeStream.on("error", (err) => controller.error(err));
        },
        cancel() {
          nodeStream.destroy();
        },
      });

      return new Response(webStream, {
        status: 206,
        headers: {
          "content-type": contentType,
          "content-length": String(safeEnd - safeStart + 1),
          "content-range": `bytes ${safeStart}-${safeEnd}/${size}`,
          "accept-ranges": "bytes",
          "cache-control": "private, max-age=3600",
        },
      });
    }
  }

  const nodeStream = fs.createReadStream(fullPath);
  const webStream = new ReadableStream({
    start(controller) {
      nodeStream.on("data", (chunk) => {
        const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
        controller.enqueue(new Uint8Array(buf));
      });
      nodeStream.on("end", () => controller.close());
      nodeStream.on("error", (err) => controller.error(err));
    },
    cancel() {
      nodeStream.destroy();
    },
  });

  return new Response(webStream, {
    headers: {
      "content-type": contentType,
      "content-length": String(size),
      "accept-ranges": ext === ".mp4" ? "bytes" : "none",
      "cache-control": "private, max-age=3600",
    },
  });
}

