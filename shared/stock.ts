import type { Bill } from './bill.ts';
import { lineAmount } from './check.ts';

/** `code` is null for a line that becomes a new product. */
export type StockEntry = { code: string | null; name: string; quantity: number; unitCost: number; amount: number };

/** The line with its chosen product: a product, "new", or null while nobody has chosen. */
export type Choice = { code: string; name: string } | 'new' | null;

export function stockEntries(bill: Bill, choices: Choice[]): StockEntry[] {
  return bill.lines.flatMap((line, i) => {
    const choice = choices[i] ?? null;
    const amount = lineAmount(line);
    if (!choice || !line.quantity || amount === null) return [];
    return [{
      code: choice === 'new' ? null : choice.code,
      name: choice === 'new' ? line.description : choice.name,
      quantity: line.quantity,
      unitCost: Math.round((amount / line.quantity) * 100) / 100,
      amount,
    }];
  });
}

/** One CSV cell. A leading = + - @ would run as a formula in Excel, so it is made plain text. */
function cell(value: string | number | null): string {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(bill: Bill, entries: StockEntry[]): string {
  const rows = [
    ['Code', 'Product', 'Quantity', 'Unit cost', 'Amount', 'Supplier', 'Bill number', 'Bill date'],
    ...entries.map((e) => [e.code ?? 'NEW', e.name, e.quantity, e.unitCost, e.amount, bill.supplier, bill.billNumber, bill.billDate]),
  ];
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
