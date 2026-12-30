// The app with a stand-in for the AI, to work on the screen without a key:
//   node tests/stub-server.ts        then npm run dev
// It knows the sample bills only. The screen shows "stand-in (no AI)" as the model.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { samples } from '../samples/bills.ts';
import { createApp } from '../server/app.ts';
import { UnusableAnswer } from '../server/gemini.ts';

const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const known = new Map(await Promise.all(samples.map(async (s) =>
  [hash(await readFile(path.resolve(import.meta.dirname, '../public/samples', s.file))), s.bill] as const)));

createApp({
  model: 'stand-in (no AI)',
  perHour: 1000,
  ask: async ({ data }) => {
    await new Promise((done) => setTimeout(done, 600));
    const bill = known.get(hash(data));
    if (!bill) throw new UnusableAnswer('The stand-in only knows the sample bills.');
    return bill;
  },
}).listen(8790, () => console.log('stand-in server on 8790'));
