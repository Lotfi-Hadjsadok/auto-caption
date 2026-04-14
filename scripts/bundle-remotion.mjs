import { bundle } from "@remotion/bundler";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const entryPoint = path.join(root, "remotion", "index.jsx");
const outDir = path.join(root, "remotion-bundle");

fs.mkdirSync(outDir, { recursive: true });

const bundleLocation = await bundle({
  entryPoint,
  outDir,
  enableCaching: false,
});

console.log("Remotion bundle:", bundleLocation);
