import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bill } from '../shared/bill.ts';
import { checkBill, errorsIn, isRealDate } from '../shared/check.ts';
import { samples } from '../samples/bills.ts';

const today = new Date('2026-12-30T10:00:00Z');
const good = samples.find((s) => s.file === 'mobile-accessories.pdf')!.bill;
const errors = (bill: Bill) => errorsIn(checkBill(bill, today)).map((p) => p.message);

test('every correct sample bill passes, and the wrong one does not', () => {
  for (const { file, bill } of samples) {
    if (!bill.isBill) assert.match(errors(bill)[0]!, /does not look like a bill/);
    else if (file === 'wrong-total.png') assert.deepEqual(errors(bill), [
      '15 x Rs 420 is Rs 6,300, but the bill says Rs 6,750.',
      'The total should be Rs 24,690, but the bill says Rs 25,140.',
    ]);
    else assert.deepEqual(errors(bill), [], file);
  }
});

test('a misread quantity is found on its line', () => {
  const lines = good.lines.map((l, i) => (i === 1 ? { ...l, quantity: 46 } : l));
  const [problem] = checkBill({ ...good, lines }, today);
  assert.equal(problem?.line, 1);
});

test('one rupee of rounding is fine, two is not', () => {
  assert.deepEqual(errors({ ...good, total: good.total! + 1 }), []);
  assert.equal(errors({ ...good, total: good.total! + 2 }).length, 1);
});

test('the previous balance is never part of the total', () => {
  const khata = samples.find((s) => s.file === 'previous-balance.png')!.bill;
  assert.deepEqual(errors(khata), []);
  assert.match(errors({ ...khata, total: khata.amountDue })[0]!, /total should be Rs 28,680/);
});

test('a missing amount is worked out, a missing quantity is an error', () => {
  const [first, ...rest] = good.lines;
  assert.deepEqual(errors({ ...good, lines: [{ ...first!, amount: null }, ...rest] }), []);
  assert.match(errors({ ...good, lines: [{ ...first!, quantity: null }, ...rest] })[0]!, /quantity is missing/);
});

test('dates', () => {
  assert.equal(isRealDate('2026-02-29'), false);
  assert.equal(isRealDate('2028-02-29'), true);
  assert.equal(isRealDate('05/12/2026'), false);
  assert.match(checkBill({ ...good, billDate: '2027-03-01' }, today)[0]!.message, /future/);
});
