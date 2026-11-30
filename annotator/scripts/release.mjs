/**
 * Publish the built single-file app inside the repository, so people can download
 * `annotator/annotator.html` without building anything.
 *
 *   node scripts/release.mjs          copy dist/index.html to annotator.html
 *   node scripts/release.mjs --check  fail if annotator.html differs from dist/index.html
 *
 * Run after `vite build` (see `build:release` in package.json and `pnpm annotator:check` in the
 * repository root). The build is deterministic: same sources, same bytes, no timestamps.
 */
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const built = join(here, "dist", "index.html");
const released = join(here, "annotator.html");

if (!existsSync(built)) {
  console.error("annotator/dist/index.html is missing; run the build first.");
  process.exit(1);
}

if (process.argv.includes("--check")) {
  const same = existsSync(released) && readFileSync(released).equals(readFileSync(built));
  if (!same) {
    console.error(
      "annotator/annotator.html is out of date with the sources.\n" +
        "Run `pnpm annotator:release` and commit the result.",
    );
    process.exit(1);
  }
  console.log("annotator/annotator.html is up to date.");
} else {
  copyFileSync(built, released);
  console.log("wrote annotator/annotator.html");
}
