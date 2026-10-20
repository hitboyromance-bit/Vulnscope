import { cp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const standaloneDir = resolve(".next/standalone");
const standaloneNextDir = resolve(standaloneDir, ".next");

await mkdir(standaloneNextDir, { recursive: true });
await cp(resolve(".next/static"), resolve(standaloneNextDir, "static"), {
  recursive: true,
  force: true,
});
await cp(resolve("public"), resolve(standaloneDir, "public"), {
  recursive: true,
  force: true,
});
