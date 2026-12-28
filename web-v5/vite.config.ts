import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  server: {
    host: "0.0.0.0",
    port: 5175,
  },
  preview: {
    host: "0.0.0.0",
    port: 4175,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom"],
          "calendar-vendor": ["lunar-javascript", "iztro"],
          "ui-icons": ["lucide-react"],
        },
      },
    },
  },
});
