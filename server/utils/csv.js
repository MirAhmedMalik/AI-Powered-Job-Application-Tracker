// Escape one CSV cell. Also blocks "CSV injection" (cells starting with = + - @
// are treated as formulas by Excel), by putting a ' in front.
export function csvCell(value) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// columns: [ [header, (row) => value], ... ]
export function toCsv(columns, rows) {
  const header = columns.map(([h]) => csvCell(h)).join(",");
  const lines = rows.map((row) => columns.map(([, get]) => csvCell(get(row))).join(","));
  return [header, ...lines].join("\r\n");
}
