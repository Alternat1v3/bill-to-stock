// Draws the sample bills with a headless browser: npm run samples
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { samples } from './bills.ts';
import type { Sample } from './bills.ts';

const run = promisify(execFile);
const browser = process.env.BROWSER_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const out = path.resolve(import.meta.dirname, '../public/samples');

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
const n = (v: number | null) => (v === null ? '' : v.toLocaleString('en-US'));
const dmy = (iso: string) => iso.split('-').reverse().join('/');

function html({ bill, look, footer }: Sample): string {
  const hand = look === 'handwritten';
  const showDiscount = bill.lines.some((l) => l.discount);
  const showUnit = bill.lines.some((l) => l.unit);
  const totals: [string, number | null][] = [
    ['Subtotal', bill.subtotal], ['Discount', bill.discount], ['Sales tax 18%', bill.tax], ['Delivery', bill.otherCharges],
    [bill.previousBalance === null ? 'Total' : 'This bill', bill.total], ['Previous balance', bill.previousBalance], ['Net payable', bill.amountDue],
  ];
  const body = !bill.isBill
    ? `<h1 style="text-align:center;margin-top:220px">NOTICE</h1><p style="font-size:34px;text-align:center;line-height:1.6">${esc(footer!)}</p>`
    : `<header><h1>${esc(bill.supplier!)}</h1><p>${hand ? 'Cash / Credit Memo' : 'Wholesale supplier'}</p></header>
      <p class="row"><span>Bill No: <b>${esc(bill.billNumber!)}</b></span><span>Date: <b>${dmy(bill.billDate!)}</b></span></p>
      <table><thead><tr><th>#</th><th class="l">Item</th><th>Qty</th>${showUnit ? '<th>Unit</th>' : ''}<th>Rate</th>${showDiscount ? '<th>Disc.</th>' : ''}<th>Amount</th></tr></thead>
      <tbody>${bill.lines.map((l, i) => `<tr><td>${i + 1}</td><td class="l">${esc(l.description)}</td><td>${n(l.quantity)}</td>${showUnit ? `<td>${l.unit ?? ''}</td>` : ''}<td>${n(l.rate)}</td>${showDiscount ? `<td>${n(l.discount)}</td>` : ''}<td>${n(l.amount)}</td></tr>`).join('')}</tbody></table>
      <div class="totals">${totals.filter(([, v]) => v !== null).map(([k, v]) => `<p class="row"><span>${k}</span><b>${n(v)}</b></p>`).join('')}</div>
      <footer>${footer ? esc(footer) : 'Goods once sold will be exchanged within 7 days.'}</footer>`;
  return `<!doctype html><meta charset="utf-8"><style>
    @page { size: A4; margin: 14mm }
    * { box-sizing: border-box } body { margin: 0; font: 19px/1.45 Arial, sans-serif; color: #1b1b1b; background: #fff }
    .paper { padding: ${look === 'print' ? '48px' : '56px 60px'}; background: #fff }
    h1 { font-size: 36px; margin: 0 } header { text-align: center; border-bottom: 3px solid #1b1b1b; padding-bottom: 12px; margin-bottom: 16px } header p { margin: 4px 0 0 }
    .row { display: flex; justify-content: space-between; margin: 8px 0 } table { width: 100%; border-collapse: collapse; margin: 16px 0 }
    th, td { border: 1px solid #777; padding: 7px 10px; text-align: right } .l { text-align: left } tr { break-inside: avoid }
    .totals { margin-left: auto; width: 340px } .totals .row:last-child { border-top: 2px solid #1b1b1b; padding-top: 8px } footer { margin-top: 36px; font-size: 15px; color: #444 }
    ${hand ? "td, .row b, .totals { font-family: 'Segoe Print', 'Ink Free', cursive; color: #1c2f7a }" : ''}
    ${look === 'photo' ? `html { background: #6a5a48 } body { background: none; padding: 70px 60px } .paper { background: #f3efe4; transform: rotate(-3.2deg) skewX(1.2deg); box-shadow: 0 18px 40px #000a; filter: blur(.5px) contrast(.86) }
      body::after { content: ''; position: fixed; inset: 0; background: linear-gradient(115deg, #0000 40%, #0007 78%, #0002) }` : ''}
    @media print { .paper { padding: 0 } body { font-size: 14px } }
  </style><div class="paper">${body}</div>`;
}

const work = await mkdtemp(path.join(tmpdir(), 'bills-'));
try {
  await Promise.all(samples.map(async (sample, i) => {
    const page = path.join(work, `${i}.html`);
    const target = path.join(out, sample.file);
    await writeFile(page, html(sample));
    const save = sample.file.endsWith('.pdf')
      ? [`--print-to-pdf=${target}`, '--no-pdf-header-footer']
      : [`--screenshot=${target}`, '--window-size=1000,860', '--hide-scrollbars'];
    await run(browser, ['--headless=new', '--disable-gpu', `--user-data-dir=${path.join(work, `profile${i}`)}`, ...save, pathToFileURL(page).href]);
    console.log('made', sample.file);
  }));
} finally {
  await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
