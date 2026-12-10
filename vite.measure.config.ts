import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "/tmp/measure",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          const m = id.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
          return m ? `pkg-${m[1].replace(/[@/]/g, "_")}` : undefined;
        },
      },
    },
  },
});
