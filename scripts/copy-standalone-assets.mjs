import { cp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const distDir = process.env.NEXT_DIST_DIR || ".next";
const standaloneDir = resolve(distDir, "standalone");
const standaloneNextDir = resolve(standaloneDir, distDir);

await mkdir(standaloneNextDir, { recursive: true });
await cp(resolve(distDir, "static"), resolve(standaloneNextDir, "static"), {
  recursive: true,
  force: true,
});
await cp(resolve("public"), resolve(standaloneDir, "public"), {
  recursive: true,
  force: true,
});
