// Packs the package and points the platform at the new tarball:
// `npm run vendor:platform` after bumping `version`. The platform installs a
// tarball rather than linking the source so Vercel builds it from
// `platform/` alone, with one copy of React.
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const tarball = `mrzen-precap-${version}.tgz`;
const vendor = new URL("platform/vendor/", root);

for (const file of readdirSync(vendor)) {
  if (/^mrzen-precap-.*\.tgz$/.test(file)) {
    rmSync(new URL(file, vendor));
  }
}
copyFileSync(new URL(`.packs/${tarball}`, root), new URL(tarball, vendor));

const platformJson = new URL("platform/package.json", root);
const platform = JSON.parse(readFileSync(platformJson, "utf8"));
platform.dependencies["@mrzen/precap"] = `file:vendor/${tarball}`;
writeFileSync(platformJson, `${JSON.stringify(platform, null, 2)}\n`);

// The lockfile pins the tarball's hash, so a repacked version needs a clean copy.
rmSync(new URL("platform/node_modules/@mrzen", root), { recursive: true, force: true });
execFileSync("npm", ["install", `@mrzen/precap@file:vendor/${tarball}`], {
  cwd: new URL("platform/", root),
  stdio: "inherit",
});
console.log(`platform now uses ${tarball}`);
