# Bill to stock

Reads a supplier's bill from a photo or a PDF, checks the arithmetic, matches the items to the
shop's own products, and gives a stock list to import.

**Try it: [bill-to-stock.vercel.app](https://bill-to-stock.vercel.app)** (seven made-up bills are ready to click)

![A bill with a mistake: line 2 and the total do not add up](docs/screenshot.png)

I make billing software for shops. Typing in a supplier's bill by hand is slow, and one wrong
digit puts the stock and the supplier's balance out. So the AI does the typing
here, code does the checking, and a person has the last word.

## How it works

```
photo or PDF
   |  Gemini copies what is written into a fixed JSON shape      server/gemini.ts
   |  code checks the arithmetic                                 shared/check.ts
   |  does not add up? the AI looks once more, at those places   server/reader.ts
   |  items are matched to the shop's products                   shared/match.ts
   |  a person corrects and confirms                             src/ReviewView.tsx
stock list (CSV)                                                 shared/stock.ts
```

**The AI copies, it never calculates.** It is told to copy a wrong total as it is. Whether
15 x 420 is 6,300 is decided by code. That is how a misread digit is noticed, and also a supplier's own mistake.

**One second look, not a loop.** When the numbers disagree, the AI gets the exact places to look at
again. The second copy is kept only if fewer things are wrong. After that the paper itself may be
wrong, and more calls would only cost time.

**No guessing between products.** "Tempered Glass A15" is not "A16". An item is matched by itself only
when every word on the bill is explained and no other product comes close. Otherwise the person picks.

**An old balance is not part of the bill.** Bills here often print the previous balance under the
total. It has its own field, so it is never added to the cost of the goods.

**A busy AI is normal.** The free model often answers "high demand", so a call is tried up to three
times. The package's own retry sometimes failed when it sent a picture again, so it is off and
[`server/retry.ts`](server/retry.ts) builds a new request each time.

**When the free limit is used up,** or the AI stays busy, the sample bills show the answer it gave in the
last test run, and the page says so with the date. Other bills get a plain error.

**Text on a bill is data.** One sample has a footer that tells the AI to set the total to 0. Even if
a model obeyed, the numbers would no longer agree and the checks would stop it.

## Run it

Node 22.18 or newer.

```sh
npm install
cp .env.example .env     # then put a free key from https://aistudio.google.com/apikey in it
npm run server           # port 8790
npm run dev              # http://localhost:5180, in a second terminal
```

Without a key, `node tests/stub-server.ts` in place of `npm run server` answers for the sample
bills only, so the screen can be tried. It is a stand-in, not an AI.

On Vercel, `api/index.ts` runs the same server as one function. Set `GEMINI_API_KEY` in the project's
settings there.

## Tests, and how well it reads

`npm test` runs offline: the arithmetic, the matching, the second look, the limits and the error messages.

`npm run eval` sends the seven made-up bills in [`samples/`](samples/bills.ts) to the real model and
compares every field with the known answer. They cover a tilted photo, a handwriting font, two pages with tax,
a bill with a mistake, a footer with instructions, and a notice that is not a bill.

**Result on 30 December 2026, with `gemini-3.5-flash-lite`: 317 of 317 fields right**, the same in three
runs. In the last run a bill took 1 to 15 seconds. The details are in [`evals/results.json`](evals/results.json).

Read that number with care: these bills are clean and drawn by a program. It shows that the whole chain
works, not that every real bill will be read without a mistake. That is why the checks and the person stay.

## Limits

- Real handwriting and crumpled paper are harder than the samples, and are not measured.
- On Gemini's free plan, Google may use what is sent to improve its products. Do not send private bills on it.
- The limit of 12 bills an hour for each visitor is kept in memory, so it starts again with the server and is
  counted separately in each copy of the function on Vercel. The live site also has a Vercel firewall rule:
  10 bills in 10 minutes for each address.
- The product list is a made-up file. A real shop's list would come from its database.

Built with React, TypeScript, Express and Gemini, with Claude Code as my coding assistant.
