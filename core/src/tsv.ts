/** A malformed data file. The message starts with `file:line:`; callers print it without a stack. */
export class DataFileError extends Error {
  constructor(
    readonly file: string,
    readonly line: number,
    detail: string,
  ) {
    super(`${file}:${line}: ${detail}`);
    this.name = "DataFileError";
  }
}

/**
 * Minimal TSV reader/writer for the data files. No quoting: fields must not contain
 * tabs or newlines. Lines starting with "#" and blank lines are ignored. `file` is the name used
 * in error messages. A row with a different number of fields than the header throws a
 * `DataFileError` naming the file and the 1-based line.
 */
export function parseTsv(text: string, file = "<tsv>"): Record<string, string>[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const rows: Record<string, string>[] = [];
  let header: string[] | null = null;
  for (const [i, raw] of lines.entries()) {
    if (raw.trim() === "" || raw.startsWith("#")) continue;
    const cells = raw.split("\t");
    if (!header) {
      header = cells.map((c) => c.trim());
      continue;
    }
    if (cells.length !== header.length) {
      const shown = raw.length > 80 ? `${raw.slice(0, 80)}...` : raw;
      throw new DataFileError(
        file,
        i + 1,
        `expected ${header.length} tab-separated fields (${header.join(", ")}), got ${cells.length}: ${JSON.stringify(shown)}`,
      );
    }
    const row: Record<string, string> = {};
    header.forEach((h, j) => (row[h] = (cells[j] ?? "").trim()));
    rows.push(row);
  }
  return rows;
}

export function formatTsv(header: readonly string[], rows: Record<string, string>[]): string {
  const out = [header.join("\t")];
  for (const row of rows) {
    out.push(
      header
        .map((h) => {
          const v = row[h] ?? "";
          if (/[\t\n]/.test(v)) throw new Error(`TSV field ${h} contains tab/newline: ${v}`);
          return v;
        })
        .join("\t"),
    );
  }
  return out.join("\n") + "\n";
}
