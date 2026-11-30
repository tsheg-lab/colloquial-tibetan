/**
 * Minimal TSV reader/writer for the data files. No quoting: fields must not contain
 * tabs or newlines. Lines starting with "#" and blank lines are ignored.
 */
export function parseTsv(text: string): Record<string, string>[] {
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
      throw new Error(
        `TSV line ${i + 1}: expected ${header.length} fields, got ${cells.length}: ${raw}`,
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
