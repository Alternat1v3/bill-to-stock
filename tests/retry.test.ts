import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { GoogleGenAI } from '@google/genai';
import { isPassing, withRetry } from '../server/retry.ts';

const failing = (error: unknown, times: number) => {
  let calls = 0;
  return { calls: () => calls, work: async () => { if (++calls <= times) throw error; return 'done'; } };
};

test('a busy service is tried again, at most three times in all', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const once = failing({ status: 503 }, 1);
  assert.equal(await withRetry(once.work, [0, 0]), 'done');
  assert.equal(once.calls(), 2);
  const always = failing({ status: 500 }, 99);
  await assert.rejects(withRetry(always.work, [0, 0]));
  assert.equal(always.calls(), 3);
});

test('a wrong key, a used-up limit and a broken program are not tried again', async () => {
  for (const error of [{ status: 400 }, { status: 401 }, { status: 429 }, new TypeError('bug')]) {
    const one = failing(error, 99);
    await assert.rejects(withRetry(one.work, [0, 0]));
    assert.equal(one.calls(), 1);
  }
});

test("the errors Google's package really throws are recognised", async (t) => {
  let mode: 'cut' | 'busy' | 'slow' = 'cut';
  const server = createServer((req, res) => {
    if (mode === 'cut') req.socket.destroy();
    else if (mode === 'busy') res.writeHead(503, { 'content-type': 'application/json' }).end('{"error":{"code":503,"message":"busy"}}');
  }).listen(0, '127.0.0.1');
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((done) => server.once('listening', done));
  const client = new GoogleGenAI({ apiKey: 'made-up', httpOptions: { baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}` } });
  const errorOf = (timeout: number) =>
    client.interactions.create({ model: 'm', input: 'hi' }, { maxRetries: 0, timeout }).then(() => assert.fail('must fail'), (e: unknown) => e);

  assert.equal(isPassing(await errorOf(5000)), true, 'a cut connection');
  mode = 'busy';
  assert.equal(isPassing(await errorOf(5000)), true, 'busy');
  mode = 'slow';
  const slow = await errorOf(200);
  assert.equal(isPassing(slow), false, `a timeout (${(slow as Error).name})`);
});
