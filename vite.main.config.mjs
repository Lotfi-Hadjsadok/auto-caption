import { defineConfig } from "vite";
import { builtinModules } from "module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const prismaClientIndex = path.resolve(
  __dirname,
  "generated/prisma-client/index.js",
);

export default defineConfig({
  build: {
    lib: {
      entry: "src/main/index.js",
      fileName: () => "main.js",
      formats: ["cjs"],
    },
    rollupOptions: {
      external: [
        "electron",
        "@prisma/client",
        ".prisma/client",
        prismaClientIndex,
        (id) =>
          id === prismaClientIndex || /generated[/\\]prisma-client/.test(id),
        "ffmpeg-static",
        "@ffmpeg-installer/ffmpeg",
        "@deepgram/sdk",
        "@remotion/bundler",
        "@remotion/renderer",
        "remotion",
        "electron-squirrel-startup",
        ...builtinModules,
        ...builtinModules.map((m) => `node:${m}`),
      ],
    },
  },
});
