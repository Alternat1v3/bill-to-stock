import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogue } from '../shared/catalogue.ts';
import { matchProduct } from '../shared/match.ts';

const sure = (name: string) => matchProduct(name, catalogue).sure?.code ?? null;

test('names suppliers write are matched to the right product', () => {
  const expected: Record<string, string> = {
    'Tempered Glass Sam A15': 'MOB-101',
    'Tempered Glass Sam A16': 'MOB-102',
    'Type-C Cable 1 mtr': 'MOB-110',
    'Charger Wall 25 Watt': 'MOB-120',
    'Back Cover Silicone A15': 'MOB-130',
    'Rice Basmati 5 KG': 'GRO-201',
    'Cooking Oil 5 Ltr': 'GRO-211',
    'Red Chilli Pwd 200g': 'GRO-240',
    'Paint Brush 4"': 'HRD-302',
    'Bulb LED 18W': 'HRD-331',
    'Power Bank 10000 mAh': 'MOB-150',
  };
  for (const [name, code] of Object.entries(expected)) assert.equal(sure(name), code, name);
});

test('another size or model is never matched by itself', () => {
  for (const name of ['Tempered Glass Sam A17', 'Basmati Rice 25kg', 'USB-C Cable 3m', 'LED Bulb 9W']) assert.equal(sure(name), null, name);
});

test('an extra word, such as a colour, is for the person to decide', () => {
  const { sure: product, options } = matchProduct('USB-C Cable 2m (Black)', catalogue);
  assert.equal(product, null);
  assert.equal(options[0]?.product.code, 'MOB-111');
});

test('without a size the person has to choose', () => {
  const { sure: product, options } = matchProduct('Cooking Oil', catalogue);
  assert.equal(product, null);
  assert.deepEqual(options.slice(0, 2).map((o) => o.product.code).sort(), ['GRO-210', 'GRO-211']);
});

test('an unknown item has no options', () => {
  assert.deepEqual(matchProduct('Smart Watch Strap 22mm', catalogue), { sure: null, options: [] });
  assert.deepEqual(matchProduct('', catalogue), { sure: null, options: [] });
});
