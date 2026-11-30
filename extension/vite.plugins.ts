import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

/**
 * `import text from "x.json?raw"` for a JSON array of flat records: instead of the file as it is
 * (every record repeats every key and every constant field), give a string with the keys once and
 * the records as arrays of values, `{"k":["id","variant",...],"r":[["v0001","ཡོ་རེ",...],...]}`.
 * It is about half the size, which is what the content script has to scan on every page load.
 * `decodeTable` in src/data.ts is the inverse, and test/data.test.ts checks the round trip against
 * the original data. The result is still just a string: nothing is parsed before `JSON.parse`.
 */
export function packedJsonRaw(): Plugin {
  return {
    name: "ct-packed-json-raw",
    enforce: "pre",
    load(id) {
      if (!/\.json\?raw$/.test(id)) return null;
      const file = id.replace(/\?raw$/, "");
      const rows: unknown = JSON.parse(readFileSync(file, "utf8"));
      if (!Array.isArray(rows)) throw new Error(`${file}: expected a JSON array of records`);
      const keys: string[] = [];
      for (const row of rows as Record<string, unknown>[]) {
        for (const [key, value] of Object.entries(row)) {
          if (value === null) throw new Error(`${file}: null values are not supported`);
          if (!keys.includes(key)) keys.push(key);
        }
      }
      const packed = {
        k: keys,
        r: (rows as Record<string, unknown>[]).map((row) => keys.map((key) => row[key] ?? null)),
      };
      return `export default ${JSON.stringify(JSON.stringify(packed))};`;
    },
  };
}
