import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// The bearer token is injected by the Vite *server* proxy only. Never expose
// ESSENTIALS_BROWSER_TOKEN via a VITE_ client environment variable.
const token = process.env.ESSENTIALS_BROWSER_TOKEN;

/** What turns the ordinary build into the web app: its manifest, and a service worker for offline use. */
function webApp(outDir: string): Plugin {
  return {
    name: "essentials-web-app",
    transformIndexHtml: (html) => html
      .replace(/<link rel="icon"[^>]*>/, [
        '<link rel="icon" type="image/png" href="%BASE_URL%icon-192.png" />',
        '<link rel="apple-touch-icon" href="%BASE_URL%apple-touch-icon.png" />',
        '<link rel="manifest" href="%BASE_URL%manifest.webmanifest" />',
      ].join("\n    ").replaceAll("%BASE_URL%", process.env.WEB_BASE ?? "/")),
    closeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name !== "sw.js")
        .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
        .sort();
      const hash = createHash("sha256");
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      writeFileSync(join(outDir, "sw.js"), readFileSync("src/web/service-worker.js", "utf8")
        .replace("__VERSION__", hash.digest("hex").slice(0, 16))
        .replace('"__FILES__"', JSON.stringify(files.filter((file) => file !== "index.html"))));
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const web = mode === "web";
  return {
    base: web ? process.env.WEB_BASE ?? "/" : "/",
    plugins: [react(), ...(web && command === "build" ? [webApp("dist-web")] : [])],
    publicDir: web ? "web-public" : "public",
    define: {
      "import.meta.env.VITE_APP_VERSION": JSON.stringify(JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).version),
      ...(web ? { "import.meta.env.VITE_WEB_APP": JSON.stringify("1") } : {}),
    },
    worker: { format: "es" as const },
    build: {
      target: web ? "es2022" : "chrome74",
      outDir: web ? "dist-web" : "dist",
    },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      ...(token ? {
        proxy: {
          "/api/browser": {
            target: "http://127.0.0.1:5174",
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/api\/browser/, ""),
            configure: (proxy) => {
              proxy.on("proxyReq", (request) => {
                request.setHeader("Authorization", "Bearer " + token);
              });
            },
          },
        },
      } : {}),
    },
    preview: { host: "127.0.0.1", port: 5173, strictPort: true },
  };
});
