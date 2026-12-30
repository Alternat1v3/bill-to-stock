import type { ReadResult } from '../shared/bill.ts';
import saved from '../samples/saved.json' with { type: 'json' };
import { createApp } from './app.ts';
import { DEFAULT_MODEL, geminiReader } from './gemini.ts';

/** The app with the key and the model from the environment. */
export function appFromEnv() {
  const key = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const app = createApp({ ask: key ? geminiReader(key, model) : null, model, saved: saved as Record<string, ReadResult> });
  return { app, ready: Boolean(key), model };
}
