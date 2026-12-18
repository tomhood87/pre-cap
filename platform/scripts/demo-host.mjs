// Serves demo/index.html on http://localhost:5050: a stand-in tenant site on
// its own origin, so the loader, iframe and messages run cross-origin as they
// will on a real site. Point it at another deployment with PRECAP_APP_URL.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const PORT = Number(process.env.PORT) || 5050;
const APP = (process.env.PRECAP_APP_URL || "http://localhost:3100").replace(/\/+$/, "");
const page = new URL("../demo/index.html", import.meta.url);

createServer(async (request, response) => {
  if (!request.url?.startsWith("/tours/")) {
    response.writeHead(302, { Location: "/tours/fjords-and-glaciers" }).end();
    return;
  }

  const html = (await readFile(page, "utf8")).replaceAll("{{APP}}", APP);
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
}).listen(PORT, () => console.log(`Demo host on http://localhost:${PORT} using ${APP}`));
