// CSV helpers shared by every admin export.
//
// Spreadsheet applications execute cells that start with =, +, -, @, tab or a
// carriage return, so those values are prefixed with an apostrophe before the
// normal quote escaping. The result is always a single quoted field.

export function csvCell(value: unknown): string {
  let s = String(value ?? '')
  if (/^\s*[=+\-@]|^[\t\r\n]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

export function csvRow(cells: unknown[]): string {
  return cells.map(csvCell).join(',')
}
