import type { ReadResult } from '../shared/bill.ts';

const MAX_SIDE = 2200;
const SMALL_ENOUGH = 1_500_000;

/** Phone photos are often 5 to 10 MB. A smaller copy reads just as well and uploads faster. */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.size <= SMALL_ENOUGH) return file;
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return file; // the browser cannot open it, so the server will say why
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob((blob) => done(blob ?? file), 'image/jpeg', 0.88));
}

export async function readFile(file: File): Promise<ReadResult> {
  const response = await fetch('/api/read', { method: 'POST', body: await shrink(file) }).catch(() => {
    throw new Error('The server could not be reached. Check your connection and try again.');
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Vercel's own limit answers without our message.
    const busy = response.status === 429 && 'You have read many bills in a short time. Please try again in 10 minutes.';
    throw new Error(answer.error || busy || 'The bill could not be read. Please try again.');
  }
  return answer;
}

export async function getStatus(): Promise<{ ready: boolean; model: string } | null> {
  return fetch('/api/status').then((r) => (r.ok ? r.json() : null)).catch(() => null);
}
