// Preview proxy: forwards 0.0.0.0:18789 -> 127.0.0.1:18790 (gateway)
// Strips iframe-blocking headers so Arena LIVE PREVIEW can embed the Control UI.
import http from "node:http";
import net from "node:net";

const LISTEN_PORT = 18789;
const TARGET_HOST = "127.0.0.1";
const TARGET_PORT = 18790;

function relaxHeaders(headers) {
  // headers: object with lowercase keys (from http proxy response)
  delete headers["x-frame-options"];
  const csp = headers["content-security-policy"];
  if (typeof csp === "string") {
    headers["content-security-policy"] = csp.replace(
      /frame-ancestors\s+[^;]+/i,
      "frame-ancestors *"
    );
  }
  return headers;
}

const server = http.createServer((req, res) => {
  const proxyReq = http.request(
    {
      hostname: TARGET_HOST,
      port: TARGET_PORT,
      path: req.url,
      method: req.method,
      headers: req.headers,
    },
    (proxyRes) => {
      const headers = relaxHeaders({ ...proxyRes.headers });
      res.writeHead(proxyRes.statusCode || 502, headers);
      proxyRes.pipe(res);
    }
  );
  proxyReq.on("error", (err) => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" });
    res.end("Preview proxy: gateway not reachable: " + err.message);
  });
  req.pipe(proxyReq);
});

server.on("upgrade", (req, socket, head) => {
  const target = net.connect(TARGET_PORT, TARGET_HOST, () => {
    target.write(
      `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n` +
        Object.entries(req.headers)
          .map(([k, v]) => `${k}: ${v}`)
          .join("\r\n") +
        "\r\n\r\n"
    );
    if (head && head.length) target.write(head);
    target.pipe(socket);
    socket.pipe(target);
  });
  target.on("error", () => socket.destroy());
  socket.on("error", () => target.destroy());
});

server.listen(LISTEN_PORT, "0.0.0.0", () => {
  console.log(`preview-proxy listening on 0.0.0.0:${LISTEN_PORT} -> ${TARGET_HOST}:${TARGET_PORT}`);
});
