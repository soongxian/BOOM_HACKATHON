import scenarioCatalog from "../backend/BOOM_HACKATHON_BACKEND/BOOM_WebApi/Data/scenarios.json";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const target = env.VITE_API_TARGET || "http://127.0.0.1:5130";
  const httpProxy: ProxyOptions = {
    target,
    changeOrigin: true,
    headers: { "ngrok-skip-browser-warning": "1" },
    configure(proxy) {
      proxy.on("error", (error, _request, response) => {
        const code = (error as NodeJS.ErrnoException).code ?? "";
        if (
          "writeHead" in response &&
          !response.headersSent &&
          ["ECONNREFUSED", "ENOTFOUND", "EHOSTUNREACH", "ENETUNREACH"].includes(
            code,
          )
        ) {
          response.writeHead(503, {
            "Content-Type": "application/json",
            "X-BOOM-API-Unreachable": "1",
          });
          response.end(
            JSON.stringify({
              message: "The configured API target is unreachable.",
            }),
          );
        }
      });
    },
  };
  const proxy = {
    "/api": httpProxy,
    "/Parts": httpProxy,
    "/ws": { target, changeOrigin: true, ws: true },
  };

  return {
    define: {
      __BICYCLE_MATERIAL_PRICES__: JSON.stringify(
        scenarioCatalog.find((s) => s.scenario_id === "bicycle-custom")
          ?.material_prices ?? {},
      ),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: { proxy },
    preview: { proxy },
  };
});
