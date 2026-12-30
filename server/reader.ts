import type { Bill } from '../shared/bill.ts';
import { checkBill, errorsIn } from '../shared/check.ts';

export type UploadedFile = { data: Buffer; mimeType: string };

/** Asks an AI model to copy a bill. `problems` is only sent on the second look. */
export type AskModel = (file: UploadedFile, problems: string[]) => Promise<Bill>;

/**
 * Reads a bill, checks the arithmetic, and if something does not add up lets the model look
 * once more at exactly those places. The second answer is kept only when it is better.
 * If it still does not add up, the paper itself may be wrong, and a person decides.
 */
export async function readBill(file: UploadedFile, ask: AskModel): Promise<{ bill: Bill; readTwice: boolean }> {
  const first = await ask(file, []);
  const problems = errorsIn(checkBill(first));
  if (!first.isBill || problems.length === 0) return { bill: first, readTwice: false };

  const second = await ask(
    file,
    problems.map((p) => (p.line === undefined ? p.message : `Line ${p.line + 1}: ${p.message}`)),
  ).catch(() => null); // the first answer is still useful if the second look fails
  const better = second?.isBill && errorsIn(checkBill(second)).length < problems.length;
  return { bill: better ? second : first, readTwice: true };
}
