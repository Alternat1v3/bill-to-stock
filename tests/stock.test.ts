import assert from 'node:assert/strict';
import { test } from 'node:test';
import { score } from '../evals/score.ts';
import { samples } from '../samples/bills.ts';
import { stockEntries, toCsv } from '../shared/stock.ts';

const bill = samples[0]!.bill;

test('only lines with a chosen product become stock, at the cost after discount', () => {
  const entries = stockEntries(bill, [{ code: 'MOB-101', name: 'Tempered Glass Galaxy A15' }, null, 'new']);
  assert.deepEqual(entries, [
    { code: 'MOB-101', name: 'Tempered Glass Galaxy A15', quantity: 50, unitCost: 60, amount: 3000 },
    { code: null, name: 'Type-C Cable 1 mtr', quantity: 30, unitCost: 166.67, amount: 5000 },
  ]);
});

test('CSV cells are quoted, and a formula from a bill cannot run in Excel', () => {
  const evil = { ...bill, supplier: '=HYPERLINK("http://x")', lines: [{ ...bill.lines[0]!, description: 'Glass, "A15"' }] };
  const csv = toCsv(evil, stockEntries(evil, ['new']));
  assert.match(csv, /NEW,"Glass, ""A15""",50,60,3000,"'=HYPERLINK\(""http:\/\/x""\)",KM-2291,2026-12-05\r\n$/);
});

test('the score counts wrong, missing and invented lines', () => {
  assert.equal(score(bill, bill).wrong.length, 0);
  assert.deepEqual(score({ ...bill, discount: null, total: 1 }, bill).wrong.length, 2);
  const extra = { ...bill, lines: [...bill.lines, bill.lines[0]!] };
  assert.ok(score(extra, bill).wrong.length >= 4);
  assert.equal(score({ ...bill, lines: bill.lines.slice(1) }, bill).right < score(bill, bill).right, true);
});
