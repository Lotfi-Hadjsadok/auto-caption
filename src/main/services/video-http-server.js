import http from "node:http";
import fs from "node:fs";
import path from "node:path";

/**
 * Serves a single local video over http://127.0.0.1 — Remotion's Chromium cannot
 * use file:// URLs for <Video> (net::ERR_UNKNOWN_URL_SCHEME).
 */
export function startVideoHttpServer(absoluteVideoPath) {
  return new Promise((resolve, reject) => {
    const resolved = path.resolve(absoluteVideoPath);
    if (!fs.existsSync(resolved)) {
      reject(new Error(`Video not found: ${resolved}`));
      return;
    }

    const server = http.createServer((req, res) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405);
        res.end();
        return;
      }

      const stat = fs.statSync(resolved);
      const fileSize = stat.size;
      const range = req.headers.range;

      if (range) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!m) {
          res.writeHead(416);
          res.end();
          return;
        }
        let start = m[1] ? parseInt(m[1], 10) : 0;
        let end = m[2] ? parseInt(m[2], 10) : fileSize - 1;
        if (Number.isNaN(start)) start = 0;
        if (Number.isNaN(end) || end >= fileSize) end = fileSize - 1;
        if (start > end) {
          res.writeHead(416);
          res.end();
          return;
        }
        const chunkSize = end - start + 1;
        res.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunkSize,
          "Content-Type": "video/mp4",
          "Cache-Control": "no-store",
        });
        if (req.method === "HEAD") {
          res.end();
          return;
        }
        fs.createReadStream(resolved, { start, end }).pipe(res);
      } else {
        res.writeHead(200, {
          "Content-Length": fileSize,
          "Content-Type": "video/mp4",
          "Accept-Ranges": "bytes",
          "Cache-Control": "no-store",
        });
        if (req.method === "HEAD") {
          res.end();
          return;
        }
        fs.createReadStream(resolved).pipe(res);
      }
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      const url = `http://127.0.0.1:${port}/source.mp4`;
      resolve({ server, url });
    });
  });
}

export function stopVideoHttpServer(server) {
  return new Promise((resolve) => {
    if (!server) {
      resolve();
      return;
    }
    server.close(() => resolve());
  });
}
