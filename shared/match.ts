import type { Product } from './catalogue.ts';

// Finds the shop's own product for a name a supplier wrote. Suppliers shorten names and
// change the order of the words, but sizes and models matter: "A15" is not "A16".

export type Match = { product: Product; score: number };
type Similarity = { score: number; /** Words on the bill that the product does not have. */ extra: string[] };
export type MatchResult = { sure: Product | null; options: Match[] };

const SAME_WORD: Record<string, string> = {
  litre: 'l', litres: 'l', liter: 'l', ltr: 'l', lt: 'l', kgs: 'kg', gm: 'g', gms: 'g', gram: 'g',
  inches: 'inch', in: 'inch', '"': 'inch', meter: 'm', mtr: 'm', watt: 'w', watts: 'w',
  sam: 'galaxy', samsung: 'galaxy', typec: 'usbc', pwd: 'powder', pcs: '', pc: '', the: '',
};
const UNITS = 'kg|g|l|ml|m|mm|w|mah|inch';

export function words(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/usb[\s-]*c\b|\btype[\s-]*c\b/g, 'usbc')
    .replace(/"/g, ' inch ')
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .replace(/(\d)\s*(litres?|liter|ltr|lt|kgs?|gms?|gram|inches|inch|meter|mtr|watts?|mah|ml|mm|[glmw])\b/g,
      (_, digit: string, unit: string) => `${digit}${SAME_WORD[unit] ?? unit}`)
    .split(' ')
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .map((w) => SAME_WORD[w] ?? w)
    .filter(Boolean);
}

const hasDigit = (w: string) => /\d/.test(w);

/** 1 for the same word, less for a shortened one ("choc" for "chocolate"), else 0. */
function wordScore(a: string, b: string): number {
  if (a === b) return 1;
  if (hasDigit(a) || hasDigit(b)) return a.replace(new RegExp(`(${UNITS})$`), '') === b.replace(new RegExp(`(${UNITS})$`), '')
    && (/^\d+(\.\d+)?$/.test(a) || /^\d+(\.\d+)?$/.test(b)) ? 0.8 : 0;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.length >= 3 && long.startsWith(short) ? 0.8 : 0;
}

/** 0 to 1: how well two names agree. A different size or model brings it below half. */
export function similarity(a: string, b: string): Similarity {
  const x = words(a);
  const y = words(b);
  if (x.length === 0 || y.length === 0) return { score: 0, extra: x };
  const left = [...y];
  let points = 0;
  const extra: string[] = [];
  for (const word of x) {
    const scores = left.map((other) => wordScore(word, other));
    const best = Math.max(0, ...scores);
    if (best > 0) {
      points += best;
      left.splice(scores.indexOf(best), 1);
    } else extra.push(word);
  }
  const clash = extra.some(hasDigit) && left.some(hasDigit);
  return { score: ((2 * points) / (x.length + y.length)) * (clash ? 0.5 : 1), extra };
}

/**
 * A product is "sure" only when it matches well, clearly better than the next one, and every
 * word on the bill is explained: "Cable 2m (Black)" may be another product than "Cable 2m".
 * Otherwise the person picks from the options. A wrong guess would put stock on the wrong item.
 */
export function matchProduct(name: string, products: Product[]): MatchResult {
  const options = products
    .map((product) => ({ product, ...similarity(name, product.name) }))
    .filter((m) => m.score >= 0.4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  const [first, second] = options;
  const sure = first && first.extra.length === 0 && first.score >= 0.75 && first.score - (second?.score ?? 0) >= 0.1;
  return { sure: sure ? first.product : null, options: options.map(({ product, score }) => ({ product, score })) };
}
