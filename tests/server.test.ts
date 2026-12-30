import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { billSchema } from '../shared/bill.ts';
import type { Bill, ReadResult } from '../shared/bill.ts';
import { samples } from '../samples/bills.ts';
import { createApp, fingerprint } from '../server/app.ts';
import { BadKey, isBadKey, UnusableAnswer } from '../server/gemini.ts';
import { readBill } from '../server/reader.ts';
import type { AskModel } from '../server/reader.ts';

// The AI is replaced by a function here, so the tests are free, fast and always the same.
// How well the real AI reads is measured in evals/.

const good = samples[0]!.bill;
const misread: Bill = { ...good, lines: good.lines.map((l, i) => (i === 0 ? { ...l, quantity: 80 } : l)) };
const PDF = Buffer.from('%PDF-1.7 test');
const file = { data: PDF, mimeType: 'application/pdf' };

async function start(t: TestContext, ask: AskModel | null, perHour?: number) {
  const server = createApp({ ask, model: 'test-model', perHour }).listen(0);
  t.after(() => server.close());
  await new Promise((done) => server.once('listening', done));
  const url = `http://localhost:${(server.address() as AddressInfo).port}`;
  return (body: Buffer) => fetch(`${url}/api/read`, { method: 'POST', body: new Uint8Array(body) });
}

test('a bill that adds up is read once', async () => {
  let calls = 0;
  const result = await readBill(file, async () => (calls++, good));
  assert.deepEqual([calls, result.readTwice], [1, false]);
});

test('a bill that does not add up is read again, and told where to look', async () => {
  const asked: string[][] = [];
  const result = await readBill(file, async (_, problems) => (asked.push(problems), problems.length ? good : misread));
  assert.equal(result.bill, good);
  assert.match(asked[1]![0]!, /^Line 1: 80 x Rs 65/);
});

test('it never asks a third time, and keeps the first copy when the second is no better', async () => {
  let calls = 0;
  const result = await readBill(file, async () => (calls++, { ...misread }));
  assert.equal(calls, 2);
  assert.deepEqual(result.bill, misread);
});

test('a failed second look does not lose the first copy', async () => {
  const result = await readBill(file, async (_, problems) => {
    if (problems.length) throw new Error('no answer');
    return misread;
  });
  assert.equal(result.bill, misread);
});

test('POST /api/read answers with the bill', async (t) => {
  const post = await start(t, async () => good);
  const response = await post(PDF);
  assert.equal(response.status, 200);
  const body = (await response.json()) as { bill: unknown; model: string };
  assert.deepEqual(billSchema.parse(body.bill), good);
  assert.equal(body.model, 'test-model');
});

test('files that are not pictures or PDFs, empty files and large files are refused', async (t) => {
  const post = await start(t, async () => assert.fail('the AI must not be asked'));
  assert.equal((await post(Buffer.from('<html>'))).status, 415);
  assert.equal((await post(Buffer.alloc(0))).status, 415);
  assert.equal((await post(Buffer.alloc(4 * 1024 * 1024 + 1))).status, 413);
});

test('errors say what to do and hide the details', async (t) => {
  t.mock.method(console, 'error', () => {});
  const cases: [unknown, number, RegExp][] = [
    [Object.assign(new Error('secret-detail'), { status: 429 }), 429, /free AI limit/],
    [new BadKey('secret-detail'), 503, /key was not accepted/],
    [new UnusableAnswer('secret-detail'), 502, /sharper photo/],
    [new Error('secret-detail'), 502, /did not answer/],
  ];
  for (const [error, status, message] of cases) {
    const post = await start(t, async () => { throw error; });
    const response = await post(PDF);
    const text = await response.text();
    assert.equal(response.status, status);
    assert.match(text, message);
    assert.doesNotMatch(text, /secret-detail/);
  }
});

test('a wrong key is told apart from another refused request', () => {
  assert.equal(isBadKey({ status: 400, body: '{"reason": "API_KEY_INVALID"}' }), true);
  assert.equal(isBadKey({ status: 400, body: '{"message": "bad schema"}' }), false);
  assert.equal(isBadKey({ status: 403 }), true);
  assert.equal(isBadKey(new Error('offline')), false);
});

test('a busy AI: a sample gets its saved answer with the date, another file gets the error', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  const earlier: ReadResult = { bill: good, readTwice: false, model: 'm', seconds: 2, savedOn: '2026-12-30' };
  const post = async (error: unknown, body: Buffer) => {
    const server = createApp({ ask: async () => { throw error; }, model: 'm', saved: { [fingerprint(PDF)]: earlier } }).listen(0);
    t.after(() => server.close());
    await new Promise((done) => server.once('listening', done));
    return fetch(`http://localhost:${(server.address() as AddressInfo).port}/api/read`, { method: 'POST', body: new Uint8Array(body) });
  };
  for (const error of [{ status: 429 }, { status: 503 }, { name: 'APIConnectionTimeoutError' }]) {
    assert.deepEqual(await (await post(error, PDF)).json(), earlier);
  }
  assert.equal((await post({ status: 429 }, Buffer.from('%PDF-1.7 other'))).status, 429);
  assert.equal((await post(new BadKey('x'), PDF)).status, 503, 'a wrong key must be noticed, not hidden');
});

test('no key and too many bills', async (t) => {
  assert.equal((await (await start(t, null))(PDF)).status, 503);
  const post = await start(t, async () => good, 2);
  assert.deepEqual([(await post(PDF)).status, (await post(PDF)).status, (await post(PDF)).status], [200, 200, 429]);
});
