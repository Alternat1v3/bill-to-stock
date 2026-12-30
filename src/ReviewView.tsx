import { CircleAlert, CircleCheck, Download, Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { Bill, Line, ReadResult } from '../shared/bill.ts';
import { catalogue } from '../shared/catalogue.ts';
import { checkBill, errorsIn, isRealDate } from '../shared/check.ts';
import { matchProduct } from '../shared/match.ts';
import { stockEntries, toCsv } from '../shared/stock.ts';
import type { Paper } from './App.tsx';
import { NumberField } from './NumberField.tsx';
import { LineRow } from './LineRow.tsx';
import type { Row } from './LineRow.tsx';

const EMPTY_LINE: Line = { description: '', quantity: null, unit: null, rate: null, discount: null, amount: null };
const TOTALS: [keyof Bill & ('subtotal' | 'discount' | 'tax' | 'otherCharges' | 'total' | 'previousBalance' | 'amountDue'), string][] = [
  ['subtotal', 'Subtotal'], ['discount', 'Discount'], ['tax', 'Tax'], ['otherCharges', 'Other charges'],
  ['total', 'Total of this bill'], ['previousBalance', 'Previous balance'], ['amountDue', 'Amount due'],
];

/** "9 December 2026". The date box shows the month first in some browsers, which is easy to misread. */
const longDate = (iso: string | null) =>
  iso && isRealDate(iso)
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    : '';

let nextId = 0;
const toRow = (line: Line): Row => {
  const sure = matchProduct(line.description, catalogue).sure;
  return { id: nextId++, line, choice: sure };
};

export function ReviewView({ paper, result, onDone }: { paper: Paper; result: ReadResult; onDone: () => void }) {
  const [head, setHead] = useState<Bill>(result.bill);
  const [rows, setRows] = useState<Row[]>(() => result.bill.lines.map(toRow));
  const [accepted, setAccepted] = useState('');

  const bill: Bill = { ...head, lines: rows.map((r) => r.line) };
  const problems = checkBill(bill);
  const errors = errorsIn(problems);
  // A tick only covers the mistakes that were on the screen when it was set.
  const errorKey = errors.map((e) => `${e.line}:${e.message}`).join('|');
  const errorsAccepted = errors.length > 0 && accepted === errorKey;

  const waiting = rows.filter((r) => r.choice === null).length;
  const entries = stockEntries(bill, rows.map((r) => r.choice));
  const complete = rows.length > 0 && entries.length === rows.length;
  const canSave = complete && (errors.length === 0 || errorsAccepted);

  const setField = (part: Partial<Bill>) => setHead({ ...head, ...part });
  const setRow = (id: number, part: Partial<Row>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...part } : r)));

  function download() {
    // The first character marks the file as UTF-8, so Excel shows Urdu names correctly.
    const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(bill, entries)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `stock-${(bill.billNumber ?? 'bill').replace(/[^\w-]+/g, '-')}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!bill.isBill) {
    return (
      <>
        <p className="note danger" role="alert">This does not look like a bill, so nothing was read from it.</p>
        <button type="button" className="button" onClick={onDone}>Choose another file</button>
      </>
    );
  }

  return (
    <div className="review">
      <section className="card paper" aria-label="The bill">
        {paper.isPdf
          ? <iframe src={`${paper.url}#toolbar=0&navpanes=0&view=FitH`} title={paper.name} />
          : <img src={paper.url} alt={`The bill ${paper.name}`} />}
        <a href={paper.url} target="_blank" rel="noreferrer">Open the bill in a new tab</a>
      </section>

      <div className="stack">
        <section className="card">
          <div className="fields">
            <label>Supplier<input value={head.supplier ?? ''} onChange={(e) => setField({ supplier: e.target.value || null })} /></label>
            <label>Bill number<input value={head.billNumber ?? ''} onChange={(e) => setField({ billNumber: e.target.value || null })} /></label>
            <label>Date<input type="date" value={head.billDate ?? ''} onChange={(e) => setField({ billDate: e.target.value || null })} />{longDate(head.billDate)}</label>
          </div>
          <p className="hint">
            {result.savedOn && <strong>The AI is not available right now, so this is its saved answer from {longDate(result.savedOn)}. </strong>}
            Read by {result.model} in {result.seconds} seconds
            {result.readTwice ? ', and looked at twice because the numbers did not add up the first time.' : '.'}
          </p>
        </section>

        <section className="card" aria-live="polite">
          <h2>Checks</h2>
          {problems.length === 0 && <p className="check good"><CircleCheck size={18} strokeWidth={1.75} /> Everything on this bill adds up.</p>}
          {problems.map((p, i) => (
            <p key={i} className={`check ${p.level}`}>
              {p.level === 'error' ? <CircleAlert size={18} strokeWidth={1.75} /> : <TriangleAlert size={18} strokeWidth={1.75} />}
              <span>{p.line !== undefined && <strong>Line {p.line + 1}. </strong>}{p.message}</span>
            </p>
          ))}
          {errors.length > 0 && (
            <label className="tick">
              <input type="checkbox" checked={errorsAccepted} onChange={(e) => setAccepted(e.target.checked ? errorKey : '')} />
              I looked at the paper, and it really says this.
            </label>
          )}
        </section>

        <section className="card">
          <h2>Items</h2>
          <div className="table" role="table" aria-label="Items on the bill">
            <div className="tr head" role="row">
              {['#', 'On the bill', 'Qty', 'Rate', 'Discount', 'Amount', 'Your product', ''].map((h, i) => <span key={i} role="columnheader">{h}</span>)}
            </div>
            {rows.map((row, i) => (
              <LineRow
                key={row.id}
                row={row}
                number={i + 1}
                hasError={errors.some((e) => e.line === i)}
                onChange={(part) => setRow(row.id, part)}
                onRemove={() => setRows(rows.filter((r) => r.id !== row.id))}
              />
            ))}
          </div>
          <button type="button" className="button ghost" onClick={() => setRows([...rows, { id: nextId++, line: EMPTY_LINE, choice: null }])}>
            <Plus size={18} strokeWidth={1.75} /> Add a line
          </button>
        </section>

        <section className="card">
          <h2>Totals</h2>
          <div className="fields totals">
            {TOTALS.map(([field, label]) => (
              <label key={field}>{label}<NumberField value={head[field]} onChange={(value) => setField({ [field]: value })} /></label>
            ))}
          </div>
        </section>

        <div className="actions">
          <button type="button" className="button primary" disabled={!canSave} onClick={download}>
            <Download size={20} strokeWidth={1.75} /> Download stock list
          </button>
          <button type="button" className="button" onClick={onDone}>Read another bill</button>
          {!canSave && (
            <p className="hint">
              {waiting > 0 ? `Choose a product for ${waiting} ${waiting === 1 ? 'item' : 'items'}.`
                : !complete ? 'Every item needs a quantity and an amount.'
                : 'Correct the mistakes above, or tick that the paper really says this.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
