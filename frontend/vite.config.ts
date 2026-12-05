import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The API is proxied so the browser sees one origin and the HttpOnly cookies work.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: { "/api": "http://127.0.0.1:5000" } },
});
