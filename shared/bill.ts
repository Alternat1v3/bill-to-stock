import { z } from 'zod';

// The shape of a bill. The AI must answer in this shape, the server checks the answer
// against it, and the screen uses the same types.

const money = z.number().nullable();

export const lineSchema = z.object({
  description: z.string().describe('The item name exactly as written on the bill'),
  quantity: z.number().nullable(),
  unit: z.string().nullable().describe('pcs, box, kg... null if not written'),
  rate: money.describe('Price of one unit'),
  discount: money.describe('Discount on this line as an amount of money, not a percentage'),
  amount: money.describe('The line amount exactly as written'),
});

export const billSchema = z.object({
  isBill: z.boolean().describe('false if this is not a bill or an invoice'),
  supplier: z.string().nullable().describe('The business that issued the bill'),
  billNumber: z.string().nullable(),
  billDate: z.string().nullable().describe('YYYY-MM-DD. Bills in Pakistan write the day first'),
  lines: z.array(lineSchema),
  subtotal: money.describe('Sum of the lines, only if it is written'),
  discount: money.describe('Discount on the whole bill, as an amount'),
  tax: money.describe('Tax added to the bill, as an amount'),
  otherCharges: money.describe('Delivery, loading or packing charges'),
  total: money.describe('Total of THIS bill, without any earlier balance'),
  previousBalance: money.describe('Balance from earlier bills, if written'),
  amountDue: money.describe('Total plus previous balance, only if it is written'),
  unclear: z.array(z.string()).describe('Places that are hard to read, in a few words each'),
});

export type Line = z.infer<typeof lineSchema>;
export type Bill = z.infer<typeof billSchema>;

/** What POST /api/read answers. */
export type ReadResult = {
  bill: Bill;
  readTwice: boolean;
  model: string;
  seconds: number;
  /** Set when the AI was too busy for a sample bill, and this is its answer from an earlier day. */
  savedOn?: string;
};
