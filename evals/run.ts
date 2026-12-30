// Measures how well the AI reads the sample bills: npm run eval
// Needs GEMINI_API_KEY. It waits between bills, because the free plan allows few calls a minute.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { samples } from '../samples/bills.ts';
import { fingerprint, sniffType } from '../server/app.ts';
import type { ReadResult } from '../shared/bill.ts';
import { DEFAULT_MODEL, geminiReader } from '../server/gemini.ts';
import { readBill } from '../server/reader.ts';
import { score } from './score.ts';

const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
const WAIT_MS = Number(process.env.EVAL_WAIT_MS ?? 5_000);
if (!key) {
  console.error('Set GEMINI_API_KEY in .env first.');
  process.exit(1);
}

const ask = geminiReader(key, model);
const results = [];
const saved: Record<string, ReadResult> = {};
const today = new Date().toISOString().slice(0, 10);
for (const [i, sample] of samples.entries()) {
  if (i > 0) await new Promise((done) => setTimeout(done, WAIT_MS));
  const data = await readFile(path.resolve(import.meta.dirname, '../public/samples', sample.file));
  const start = performance.now();
  try {
    const { bill, readTwice } = await readBill({ data, mimeType: sniffType(data)! }, ask);
    const s = score(bill, sample.bill);
    const seconds = Math.round((performance.now() - start) / 100) / 10;
    saved[fingerprint(data)] = { bill, readTwice, model, seconds, savedOn: today };
    results.push({ file: sample.file, right: s.right, all: s.all, readTwice, seconds, wrong: s.wrong });
    console.log(`${sample.file.padEnd(26)} ${s.right}/${s.all}${readTwice ? '  read twice' : ''}`);
    for (const w of s.wrong) console.log(`    ${w}`);
  } catch (error) {
    // A failed call is reported, not counted as right or left out quietly.
    results.push({ file: sample.file, failed: error instanceof Error ? error.message : String(error) });
    console.log(`${sample.file.padEnd(26)} FAILED: ${error instanceof Error ? error.message : error}`);
  }
}

const read = results.filter((r) => 'right' in r);
const right = read.reduce((sum, r) => sum + r.right!, 0);
const all = read.reduce((sum, r) => sum + r.all!, 0);
console.log(`\n${model}: ${right} of ${all} fields right (${all ? ((right / all) * 100).toFixed(1) : 0}%), ${results.length - read.length} bills failed`);
await writeFile(path.resolve(import.meta.dirname, 'results.json'), `${JSON.stringify({ model, date: today, right, all, results }, null, 2)}\n`);

// The answers as the AI gave them. The app shows them for the sample bills when the AI is not available.
if (read.length === samples.length) {
  await writeFile(path.resolve(import.meta.dirname, '../samples/saved.json'), `${JSON.stringify(saved, null, 1)}\n`);
}
