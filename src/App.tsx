import { useEffect, useState } from 'react';
import type { ReadResult } from '../shared/bill.ts';
import { getStatus, readFile } from './api.ts';
import { ReviewView } from './ReviewView.tsx';
import { UploadView } from './UploadView.tsx';

export type Paper = { name: string; url: string; isPdf: boolean };

export function App() {
  const [paper, setPaper] = useState<Paper | null>(null);
  const [result, setResult] = useState<ReadResult | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noKey, setNoKey] = useState(false);

  useEffect(() => {
    getStatus().then((status) => setNoKey(status !== null && !status.ready));
  }, []);

  async function read(file: File) {
    setError(null);
    setReading(true);
    setPaper({ name: file.name, url: URL.createObjectURL(file), isPdf: file.type === 'application/pdf' });
    try {
      setResult(await readFile(file));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setReading(false);
    }
  }

  function startAgain() {
    if (paper) URL.revokeObjectURL(paper.url);
    setPaper(null);
    setResult(null);
    setError(null);
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>Bill to stock</h1>
        <p>Reads a supplier's bill, checks the arithmetic and gets it ready for your stock list.</p>
      </header>
      {result && paper ? (
        <ReviewView key={paper.url} paper={paper} result={result} onDone={startAgain} />
      ) : (
        <UploadView reading={reading ? paper : null} error={error} noKey={noKey} onFile={read} />
      )}
    </div>
  );
}
