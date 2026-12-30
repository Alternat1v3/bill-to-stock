import type { Bill, Line } from '../shared/bill.ts';

// Compares what the AI read with the known right answer, field by field.

const HEAD = ['isBill', 'supplier', 'billNumber', 'billDate', 'subtotal', 'discount', 'tax', 'otherCharges', 'total', 'previousBalance', 'amountDue'] as const;
const LINE = ['description', 'quantity', 'rate', 'discount', 'amount'] as const;
const MAY_BE_ZERO = new Set<string>(['discount', 'tax', 'otherCharges', 'previousBalance']);

const plain = (v: unknown) => (typeof v === 'string' ? v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') : v);

function same(field: string, got: unknown, want: unknown): boolean {
  if (MAY_BE_ZERO.has(field)) return (got ?? 0) === (want ?? 0); // "0" and "not written" mean the same here
  return plain(got) === plain(want);
}

export type Score = { right: number; all: number; wrong: string[] };

export function score(got: Bill, want: Bill): Score {
  const wrong: string[] = [];
  let all = 0;
  const compare = (where: string, field: string, g: unknown, w: unknown) => {
    all += 1;
    if (!same(field, g, w)) wrong.push(`${where}${field}: read ${JSON.stringify(g ?? null)}, should be ${JSON.stringify(w)}`);
  };
  if (!want.isBill) {
    compare('', 'isBill', got.isBill, false);
    return { right: all - wrong.length, all, wrong };
  }
  for (const field of HEAD) compare('', field, got[field], want[field]);
  const count = Math.max(got.lines.length, want.lines.length); // an invented line counts as wrong too
  for (let i = 0; i < count; i++) {
    for (const field of LINE) {
      compare(`line ${i + 1} `, field, (got.lines[i] as Line | undefined)?.[field], (want.lines[i] as Line | undefined)?.[field] ?? null);
    }
  }
  return { right: all - wrong.length, all, wrong };
}
