/** Spreadsheet text, as Excel, Google Sheets and LibreOffice read and write it. */
export function writeCsv(rows: readonly (readonly string[])[]): string {
  const cell = (text: string) => /[",;\t\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  // The mark at the start makes Excel read accents and é correctly.
  return `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

/** Reads commas, semicolons or tabs, whichever the first line uses. */
export function readCsv(text: string): string[][] {
  const source = text.replace(/^\ufeff/, "");
  const first = source.slice(0, source.search(/\r?\n/) < 0 ? undefined : source.search(/\r?\n/));
  const separator = [",", ";", "\t"].map((mark) => [mark, first.split(mark).length] as const)
    .reduce((best, one) => one[1] > best[1] ? one : best)[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const endRow = () => { row.push(cell); cell = ""; if (row.length > 1 || row[0]) rows.push(row); row = []; };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === separator) { row.push(cell); cell = ""; }
    else if (char === "\n") endRow();
    else if (char !== "\r") cell += char;
  }
  if (quoted) throw new Error("A quotation mark is never closed, so the rows after it cannot be told apart.");
  if (cell || row.length) endRow();
  return rows;
}
