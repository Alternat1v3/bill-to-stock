import { Trash2 } from 'lucide-react';
import type { Line } from '../shared/bill.ts';
import { catalogue } from '../shared/catalogue.ts';
import { matchProduct } from '../shared/match.ts';
import type { Choice } from '../shared/stock.ts';
import { NumberField } from './NumberField.tsx';

export type Row = { id: number; line: Line; choice: Choice };

type Props = { row: Row; number: number; hasError: boolean; onChange: (part: Partial<Row>) => void; onRemove: () => void };

export function LineRow({ row, number, hasError, onChange, onRemove }: Props) {
  const { line, choice } = row;
  const { options } = matchProduct(line.description, catalogue);
  const likely = options.map((o) => o.product);
  const others = catalogue.filter((p) => !likely.includes(p));
  const setLine = (part: Partial<Line>) => onChange({ line: { ...line, ...part } });

  return (
    <div className={hasError ? 'tr bad' : 'tr'} role="row">
      <span role="cell" className="num">{number}</span>
      <span role="cell" className="wide"><input aria-label={`Item ${number} on the bill`} value={line.description} onChange={(e) => setLine({ description: e.target.value })} /></span>
      <span role="cell" data-label="Qty"><NumberField label={`Quantity of item ${number}`} value={line.quantity} onChange={(quantity) => setLine({ quantity })} /></span>
      <span role="cell" data-label="Rate"><NumberField label={`Rate of item ${number}`} value={line.rate} onChange={(rate) => setLine({ rate })} /></span>
      <span role="cell" data-label="Discount"><NumberField label={`Discount on item ${number}`} value={line.discount} onChange={(discount) => setLine({ discount })} /></span>
      <span role="cell" data-label="Amount"><NumberField label={`Amount of item ${number}`} value={line.amount} onChange={(amount) => setLine({ amount })} /></span>
      <span role="cell" className="wide">
        <select
          aria-label={`Your product for item ${number}`}
          className={choice === null ? 'choose' : undefined}
          value={choice === null ? '' : choice === 'new' ? 'new' : choice.code}
          onChange={(e) => {
            const picked = e.target.value;
            onChange({ choice: picked === 'new' ? 'new' : catalogue.find((p) => p.code === picked) ?? null });
          }}
        >
          <option value="">Choose a product</option>
          <option value="new">Add as a new product</option>
          {likely.length > 0 && <optgroup label="Looks like">{likely.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</optgroup>}
          <optgroup label="All products">{others.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</optgroup>
        </select>
      </span>
      <span role="cell" className="remove">
        <button type="button" className="icon" aria-label={`Remove item ${number}`} title="Remove" onClick={onRemove}><Trash2 size={18} strokeWidth={1.75} /></button>
      </span>
    </div>
  );
}
