// Inject proxy: serves a host site with the Bolo snippet added, without
// modifying the host site's code. It plays the role of a customer pasting our
// <script> tag into their HTML.
//
//   browser → :PORT (this proxy) → TARGET (the untouched host site)
//
// HTML responses get SNIPPET inserted before </body>. Everything else, including
// WebSocket upgrades (Vite HMR), is passed through as-is.
//
// Env:
//   TARGET   host site origin             default http://localhost:3011
//   PORT     port to listen on            default 3001
//   SNIPPET  tag to inject                default the local Bolo build on :5181

import http from "node:http";
import net from "node:net";

const TARGET = new URL(process.env.TARGET ?? "http://localhost:3011");
const PORT = Number(process.env.PORT ?? 3001);
const SNIPPET =
  process.env.SNIPPET ??
  '<script src="http://localhost:5181/z2d.js" data-project="demo" async></script>';

function inject(html) {
  const i = html.lastIndexOf("</body>");
  return i === -1 ? html + SNIPPET : html.slice(0, i) + SNIPPET + html.slice(i);
}

const server = http.createServer((req, res) => {
  const headers = { ...req.headers, host: TARGET.host };
  // Ask for an uncompressed body so HTML can be rewritten.
  headers["accept-encoding"] = "identity";

  const upstream = http.request(
    { hostname: TARGET.hostname, port: TARGET.port, path: req.url, method: req.method, headers },
    (up) => {
      const isHtml = (up.headers["content-type"] ?? "").includes("text/html");
      if (!isHtml) {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
        return;
      }
      const chunks = [];
      up.on("data", (c) => chunks.push(c));
      up.on("end", () => {
        const body = inject(Buffer.concat(chunks).toString("utf8"));
        const out = { ...up.headers };
        delete out["content-length"];
        delete out["content-encoding"];
        res.writeHead(up.statusCode ?? 200, out);
        res.end(body);
      });
    },
  );
  upstream.on("error", (err) => {
    res.writeHead(502, { "content-type": "text/plain" });
    res.end(`inject-proxy: cannot reach ${TARGET.origin} (${err.code ?? err.message})`);
  });
  req.pipe(upstream);
});

// WebSocket upgrades: replay the request to the target and splice the sockets.
server.on("upgrade", (req, socket, head) => {
  const up = net.connect(Number(TARGET.port), TARGET.hostname, () => {
    const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const [k, v] = [req.rawHeaders[i], req.rawHeaders[i + 1]];
      lines.push(`${k}: ${k.toLowerCase() === "host" ? TARGET.host : v}`);
    }
    up.write(lines.join("\r\n") + "\r\n\r\n");
    if (head?.length) up.write(head);
    up.pipe(socket).pipe(up);
  });
  const close = () => {
    up.destroy();
    socket.destroy();
  };
  up.on("error", close);
  socket.on("error", close);
});

server.listen(PORT, () => {
  console.log(`inject-proxy: http://localhost:${PORT} → ${TARGET.origin}, injecting Bolo snippet`);
});
