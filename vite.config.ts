import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// Managed by MahirGPT. Relative base + src/lib/mahirgpt-router.tsx: the same build works in a
// subfolder (https://name.mahirgpt.com/site/) and on a custom domain.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  // Games bundle Phaser (~1.5 MB): no size warning for that.
  build: { chunkSizeWarningLimit: 4000 },
  resolve: {
    alias: [
      { find: /^react-router-dom$/, replacement: fileURLToPath(new URL("./src/lib/mahirgpt-router.tsx", import.meta.url)) },
      { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
    ],
  },
});
