import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: process.env.WEB_HOST || "https://sorrowbacon.com",
  output: "static",
  trailingSlash: "never",
  prefetch: {
    defaultStrategy: "hover",
    prefetchAll: false,
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
