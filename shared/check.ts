import type { Bill, Line } from './bill.ts';

// Plain arithmetic. The AI only copies what is on the paper; whether the numbers agree is
// decided here, because code does not make mistakes when it adds.

export type Problem = {
  level: 'error' | 'warning';
  message: string;
  /** Index of the line the problem is on, if it is on one line. */
  line?: number;
};

/** Shops round to whole rupees, so a difference of up to one rupee is not a mistake. */
const TOLERANCE = 1;
const differs = (a: number, b: number) => Math.abs(a - b) > TOLERANCE + 1e-9;
const rupees = (n: number) => `Rs ${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** The amount a line should have, or null when the quantity or the rate is missing. */
export function workedOutAmount(line: Line): number | null {
  if (line.quantity === null || line.rate === null) return null;
  return round(line.quantity * line.rate - (line.discount ?? 0));
}

/** The amount used for a line: what is written, else what we worked out. */
export const lineAmount = (line: Line): number | null => line.amount ?? workedOutAmount(line);

export function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

export function checkBill(bill: Bill, today = new Date()): Problem[] {
  if (!bill.isBill) return [{ level: 'error', message: 'This does not look like a bill.' }];

  const problems: Problem[] = [];
  const error = (message: string, line?: number) => problems.push({ level: 'error', message, line });
  const warn = (message: string, line?: number) => problems.push({ level: 'warning', message, line });

  if (bill.lines.length === 0) error('No items were found on this bill.');

  bill.lines.forEach((line, i) => {
    const expected = workedOutAmount(line);
    if (line.quantity === null) error('The quantity is missing.', i);
    else if (line.quantity <= 0) error('The quantity must be more than zero.', i);
    if (lineAmount(line) === null) error('The amount is missing.', i);
    if (expected !== null && line.amount !== null && differs(expected, line.amount)) {
      const discount = line.discount ? ` less ${rupees(line.discount)}` : '';
      error(
        `${line.quantity} x ${rupees(line.rate!)}${discount} is ${rupees(expected)}, but the bill says ${rupees(line.amount)}.`,
        i,
      );
    }
  });

  const amounts = bill.lines.map(lineAmount);
  if (amounts.length > 0 && amounts.every((a) => a !== null)) {
    const sum = round(amounts.reduce<number>((a, b) => a + b!, 0));
    if (bill.subtotal !== null && differs(sum, bill.subtotal)) {
      error(`The items add up to ${rupees(sum)}, but the subtotal says ${rupees(bill.subtotal)}.`);
    }
    const expected = round(
      (bill.subtotal ?? sum) - (bill.discount ?? 0) + (bill.tax ?? 0) + (bill.otherCharges ?? 0),
    );
    if (bill.total === null) warn(`No total is written. The items come to ${rupees(expected)}.`);
    else if (differs(expected, bill.total)) {
      error(`The total should be ${rupees(expected)}, but the bill says ${rupees(bill.total)}.`);
    }
  }

  if (bill.total !== null && bill.amountDue !== null) {
    const due = round(bill.total + (bill.previousBalance ?? 0));
    if (differs(due, bill.amountDue)) {
      warn(`Total plus previous balance is ${rupees(due)}, but the bill says ${rupees(bill.amountDue)}.`);
    }
  }

  if (bill.billDate === null) warn('No date was found.');
  else if (!isRealDate(bill.billDate)) error(`"${bill.billDate}" is not a real date.`);
  else if (new Date(`${bill.billDate}T00:00:00Z`).getTime() > today.getTime() + 86_400_000) {
    warn('The date is in the future.');
  }
  if (!bill.supplier) warn('No supplier name was found.');
  for (const place of bill.unclear) warn(`Hard to read: ${place}`);
  return problems;
}

export const errorsIn = (problems: Problem[]) => problems.filter((p) => p.level === 'error');
