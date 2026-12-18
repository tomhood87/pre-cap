// TypeScript rewrites `./x.ts` imports to `./x.js` in the emitted JavaScript
// (`rewriteRelativeImportExtensions`) but not in declaration files. Rewrite
// them too, so consumers resolve types the same way they resolve code.

import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const walk = async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])),
  );
  return files.flat();
};

const files = (await walk("dist")).filter((file) => file.endsWith(".d.ts"));
await Promise.all(
  files.map(async (file) => {
    const text = await readFile(file, "utf8");
    const fixed = text.replace(/(from\s+["']\.{1,2}\/[^"']+?)\.tsx?(["'])/g, "$1.js$2").replace(/(import\(["']\.{1,2}\/[^"']+?)\.tsx?(["']\))/g, "$1.js$2");
    if (fixed !== text) {
      await writeFile(file, fixed);
    }
  }),
);
