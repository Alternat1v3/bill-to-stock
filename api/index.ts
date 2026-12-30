// The server on Vercel: vercel.json sends every /api/... address here.
import { appFromEnv } from '../server/setup.ts';

export default appFromEnv().app;
