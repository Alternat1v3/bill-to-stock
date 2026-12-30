// The server on your own computer. On Vercel, api/index.ts is used instead.
import express from 'express';
import { appFromEnv } from './setup.ts';

const { app, ready, model } = appFromEnv();
const port = Number(process.env.PORT ?? 8790);

app.use(express.static('dist')); // the built screen, for `npm start`
app.listen(port, () => {
  console.log(`http://localhost:${port}  ${ready ? `reading with ${model}` : 'no GEMINI_API_KEY yet'}`);
});
