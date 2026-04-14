import http from "http";
import fs from "fs";
import path from "path";

/**
 * Serves a single video file over http://127.0.0.1 so Remotion's headless Chrome
 * can load it from an http(s) page. file:// src from an http bundle often hangs (delayRender never clears).
 */
export function startVideoHttpServer(absoluteVideoPath) {
  const resolved = path.resolve(absoluteVideoPath);
  const dir = path.dirname(resolved);
  const base = path.basename(resolved);

  if (!fs.existsSync(resolved)) {
    throw new Error(`Video not found: ${resolved}`);
  }

  const server = http.createServer((req, res) => {
    const raw = (req.url || "").split("?")[0];
    const urlPath = decodeURIComponent(raw);
    const allowed = `/${encodeURIComponent(base)}`;
    if (urlPath !== allowed && urlPath !== `/${base}`) {
      res.writeHead(404).end();
      return;
    }

    const stat = fs.statSync(resolved);
    const size = stat.size;
    const type = "video/mp4";

    if (req.method === "HEAD") {
      res.writeHead(200, {
        "Content-Length": size,
        "Content-Type": type,
        "Accept-Ranges": "bytes",
      });
      res.end();
      return;
    }

    if (req.method !== "GET") {
      res.writeHead(405).end();
      return;
    }

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? parseInt(match[2], 10) : size - 1;
        const safeStart = Math.min(Math.max(0, start), size - 1);
        const safeEnd = Math.min(Math.max(safeStart, end), size - 1);
        const chunk = safeEnd - safeStart + 1;
        res.writeHead(206, {
          "Content-Range": `bytes ${safeStart}-${safeEnd}/${size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunk,
          "Content-Type": type,
        });
        fs.createReadStream(resolved, { start: safeStart, end: safeEnd }).pipe(
          res,
        );
        return;
      }
    }

    res.writeHead(200, {
      "Content-Length": size,
      "Content-Type": type,
      "Accept-Ranges": "bytes",
    });
    fs.createReadStream(resolved).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      const url = `http://127.0.0.1:${port}/${encodeURIComponent(base)}`;
      resolve({
        url,
        close: () =>
          new Promise((res) => {
            server.close(() => res());
          }),
      });
    });
  });
}
