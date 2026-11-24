import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // send /api calls to the backend in development (no CORS problems)
    proxy: { "/api": "http://localhost:5000" },
  },
  build: {
    rollupOptions: {
      output: {
        // keep the big chart library in its own file
        manualChunks: { charts: ["recharts"], vendor: ["react", "react-dom", "react-router-dom", "axios"] },
      },
    },
  },
});
