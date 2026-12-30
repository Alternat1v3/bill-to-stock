import { ChevronRight, LoaderCircle, Upload } from 'lucide-react';
import { useState } from 'react';
import { samples } from '../samples/bills.ts';
import type { Paper } from './App.tsx';

type Props = { reading: Paper | null; error: string | null; noKey: boolean; onFile: (file: File) => void };

export function UploadView({ reading, error, noKey, onFile }: Props) {
  const [over, setOver] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);

  async function openSample(name: string) {
    setSampleError(null);
    const response = await fetch(`/samples/${name}`).catch(() => null);
    if (!response?.ok) return setSampleError('The sample could not be opened. Please try again.');
    const blob = await response.blob();
    onFile(new File([blob], name, { type: name.endsWith('.pdf') ? 'application/pdf' : 'image/png' }));
  }

  if (reading) {
    return (
      <div className="card waiting" role="status">
        <LoaderCircle className="spin" size={20} strokeWidth={1.75} />
        <p>Reading {reading.name}. This can take up to a minute.</p>
      </div>
    );
  }

  const message = error ?? sampleError;
  return (
    <>
      {noKey && <p className="note warning">The server has no AI key yet, so bills cannot be read. The README says how to add a free one.</p>}
      {message && <p className="note danger" role="alert">{message}</p>}
      <div className="two">
        <section>
          <label
            className={over ? 'drop over' : 'drop'}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const file = e.dataTransfer.files[0];
              if (file) onFile(file);
            }}
          >
            <input
              type="file"
              className="hidden-input"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onFile(file);
              }}
            />
            <span className="button primary"><Upload size={20} strokeWidth={1.75} /> Choose a bill</span>
            <span>or drop it here. JPG, PNG, WebP or PDF, up to 4 MB.</span>
          </label>
          <p className="hint">
            The file is sent to Google's Gemini to be read. On its free plan Google may use it to improve its products,
            so do not send a bill with private details. This app does not keep your file.
          </p>
        </section>
        <section className="card">
          <h2>Or try a made-up bill</h2>
          <ul className="samples">
            {samples.map((s) => (
              <li key={s.file}>
                <button type="button" onClick={() => openSample(s.file)}>
                  <span><strong>{s.title}</strong><small>{s.tests}</small></span>
                  <ChevronRight size={18} strokeWidth={1.75} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
