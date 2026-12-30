import express from 'express';
import { createApp } from './app.ts';
import { DEFAULT_MODEL, geminiReader } from './gemini.ts';

const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
const port = Number(process.env.PORT ?? 8790);

const app = createApp({ ask: key ? geminiReader(key, model) : null, model });
app.use(express.static('dist')); // the built screen, for `npm start`
app.listen(port, () => {
  console.log(`http://localhost:${port}  ${key ? `reading with ${model}` : 'no GEMINI_API_KEY yet'}`);
});
