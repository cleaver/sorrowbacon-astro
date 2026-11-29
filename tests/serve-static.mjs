import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distRoot = path.join(projectRoot, "dist");
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

createServer(async (request, response) => {
  let requestedPath;
  try {
    requestedPath = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }

  const normalizedPath = path.normalize(requestedPath).replace(/^([/\\]*\.\.[/\\])+/, "");
  const basePath = path.resolve(distRoot, `.${normalizedPath}`);
  if (!basePath.startsWith(`${distRoot}${path.sep}`) && basePath !== distRoot) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  let filePath = basePath;
  try {
    if ((await stat(filePath)).isDirectory()) filePath = path.join(filePath, "index.html");
    const content = await readFile(filePath);
    response.writeHead(200, { "content-type": mimeTypes[path.extname(filePath)] ?? "application/octet-stream" });
    response.end(content);
  } catch {
    const notFoundPath = path.join(distRoot, "404.html");
    response.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    response.end(await readFile(notFoundPath).catch(() => "Not found"));
  }
}).listen(4322, "127.0.0.1");
