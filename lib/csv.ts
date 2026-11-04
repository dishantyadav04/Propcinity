// CSV helpers shared by every admin export.
//
// Spreadsheet applications execute cells that start with =, +, -, @, tab or a
// carriage return, so those values are prefixed with an apostrophe before the
// normal quote escaping. The result is always a single quoted field.

export function csvCell(value: unknown): string {
  let s = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

export function csvRow(cells: unknown[]): string {
  return cells.map(csvCell).join(',')
}
