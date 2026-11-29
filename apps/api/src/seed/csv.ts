export function parseCsv(text: string): Record<string, string>[] {
  const normalized = text.replace(/^\uFEFF/, '');
  const rows: { line: number; cells: string[] }[] = [];

  const lines = normalized.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === '') {
      continue;
    }
    rows.push({ line: index + 1, cells: line.split(';').map((cell) => cell.trim()) });
  }

  if (rows.length === 0) {
    return [];
  }

  const header = rows[0].cells;
  const result: Record<string, string>[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    let cells = row.cells;
    if (cells.length > header.length) {
      // The provided files are not quoted; a free-text column (the one before
      // the final column) may contain the separator. Join the surplus back
      // into that column and keep the final column separate.
      const mergeIndex = header.length - 2;
      const merged = cells.slice(mergeIndex, cells.length - 1).join(';');
      cells = [...cells.slice(0, mergeIndex), merged, cells[cells.length - 1]];
    }
    if (cells.length !== header.length) {
      throw new Error(`Řádek ${row.line}: očekáváno ${header.length} buněk, nalezeno ${row.cells.length}.`);
    }
    const record: Record<string, string> = {};
    for (let column = 0; column < header.length; column += 1) {
      record[header[column]] = cells[column];
    }
    result.push(record);
  }
  return result;
}
