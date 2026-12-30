import { createHash } from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { ReadResult } from '../shared/bill.ts';
import { BadKey, UnusableAnswer } from './gemini.ts';
import { readBill } from './reader.ts';
import type { AskModel } from './reader.ts';

export const MAX_MB = 4;

/** The real type of a file from its first bytes. The name and the header can lie. */
export function sniffType(data: Buffer): string | null {
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/** Allows `max` bills per visitor per hour, so one visitor cannot use up the free daily limit. */
function hourlyLimit(max: number) {
  const visits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const hourAgo = Date.now() - 3_600_000;
    for (const [ip, times] of visits) if (times.at(-1)! < hourAgo) visits.delete(ip);
    const key = req.ip ?? 'unknown';
    const recent = (visits.get(key) ?? []).filter((t) => t > hourAgo);
    if (recent.length >= max) {
      res.status(429).json({ error: `You can read ${max} bills an hour here. Please try again later.` });
      return;
    }
    visits.set(key, [...recent, Date.now()]);
    next();
  };
}

/** What a person can do about an error. The details stay in the server's log. */
function explain(error: unknown): { status: number; message: string } {
  if (error instanceof UnusableAnswer) {
    return { status: 502, message: 'The AI could not read this file. Try a sharper photo.' };
  }
  if (error instanceof BadKey) return { status: 503, message: 'The AI key was not accepted. Check GEMINI_API_KEY.' };
  const { status, type } = (error ?? {}) as { status?: number; type?: string };
  if (type === 'entity.too.large') return { status: 413, message: `The file is larger than ${MAX_MB} MB.` };
  if (status === 429) return { status: 429, message: 'The free AI limit is used up for now. Please try again later.' };
  return { status: 502, message: 'The AI service did not answer. Please try again.' };
}

export const fingerprint = (data: Buffer) => createHash('sha256').update(data).digest('hex');

type Options = {
  ask: AskModel | null;
  model: string;
  perHour?: number;
  /** Real answers from an earlier run, by the fingerprint of the file. Used only when the AI is not available. */
  saved?: Record<string, ReadResult>;
};

export function createApp({ ask, model, perHour = 12, saved = {} }: Options) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.get('/api/status', (_req, res) => {
    res.json({ ready: ask !== null, model });
  });

  app.post('/api/read', hourlyLimit(perHour), express.raw({ type: () => true, limit: `${MAX_MB}mb` }), async (req, res) => {
    if (!ask) {
      res.status(503).json({ error: 'No AI key is set on the server yet.' });
      return;
    }
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const mimeType = sniffType(data);
    if (!mimeType) {
      res.status(415).json({ error: 'Please choose a JPG, PNG, WebP or PDF file.' });
      return;
    }
    const start = performance.now();
    const read = await readBill({ data, mimeType }, ask).catch((error: unknown) => {
      const earlier = saved[fingerprint(data)];
      if (!earlier || error instanceof BadKey) throw error;
      console.warn('Used the saved answer after:', error instanceof Error ? error.message : error);
      return earlier;
    });
    if ('savedOn' in read) {
      res.json(read);
      return;
    }
    const seconds = Math.round((performance.now() - start) / 100) / 10;
    res.json({ ...read, model, seconds } satisfies ReadResult);
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const { status, message } = explain(error);
    if (status >= 500) console.error('Reading failed:', error instanceof Error ? error.message : error);
    res.status(status).json({ error: message });
  });
  return app;
}
