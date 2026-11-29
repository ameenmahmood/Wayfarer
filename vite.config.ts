import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { configDefaults } from "vitest/config";
export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [react()],
  test: {
    exclude: [...configDefaults.exclude, "**/archive/**"],
    environment: "node",
    env: {
      VITE_SUPABASE_URL: "",
      VITE_SUPABASE_ANON_KEY: "",
      VITE_GOOGLE_MAPS_BROWSER_KEY: "",
    },
  },
} as any);
