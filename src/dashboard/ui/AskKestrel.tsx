import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { qs } from '../lib/api';
import { useDash } from '../lib/context';
import { Icon } from '../components/NavIcons';
import { PageHead } from './primitives';
import { SiteFrame } from './SiteFrame';

interface AskAnswer {
  question: string;
  text: string;
  rows: { label: string; value: string }[];
}

const SUGGESTIONS = [
  'How much revenue did we make?',
  'Where does my traffic come from?',
  'What is my most popular page?',
  'How many visitors do I get?',
  'What is my conversion rate?',
];

export function AskKestrel({ siteId, demoMode = false }: { siteId: string; demoMode?: boolean }) {
  return (
    <SiteFrame siteId={siteId} active="ask" demoMode={demoMode}>
      <AskBody />
    </SiteFrame>
  );
}

function AskBody() {
  const { apiBase, q, site } = useDash();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AskAnswer | null>(null);
  const [history, setHistory] = useState<AskAnswer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function ask(q2: string) {
    const text = q2.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    setQuestion('');
    try {
      const res = await api<AskAnswer>(`${apiBase}/ask?${qs(q, { q: text })}`);
      setAnswer(res);
      setHistory((h) => [res, ...h].slice(0, 8));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not answer that.');
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="space-y-4">
      <PageHead title="Ask Kestrel" sub={`Plain-English questions answered from ${site.domain}'s own data. No external AI service.`} />

      <div className="card p-4 sm:p-6">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-[var(--k-paper)]">
            <Icon name="sparkles" size={17} />
          </span>
          <input
            ref={inputRef}
            className="input h-11 flex-1 text-[14.5px]"
            placeholder="Ask about revenue, traffic, pages, visitors or conversion…"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            aria-label="Your question"
          />
          <button className="btn-dark h-11" disabled={busy || !question.trim()}>
            {busy ? 'Thinking…' : 'Ask'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[12px] text-stone-600 shadow-card transition hover:border-stone-300 hover:text-ink"
              onClick={() => ask(s)}
            >
              {s}
            </button>
          ))}
        </div>

        {error && <p className="mt-3 text-[13px] text-red-600">{error}</p>}

        {(answer || history.length > 0) && (
          <div className="mt-5 space-y-4">
            {answer && <AnswerCard a={answer} highlight />}
            {history.slice(1).map((a, i) => (
              <AnswerCard key={i} a={a} />
            ))}
          </div>
        )}

        {!answer && !history.length && !busy && (
          <p className="mt-6 text-center text-[13px] text-stone-400">
            Answers come from the same aggregates the reports show, phrased as short, honest sentences.
          </p>
        )}
      </div>
    </div>
  );
}

function AnswerCard({ a, highlight = false }: { a: AskAnswer; highlight?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${highlight ? 'border-stone-300 bg-stone-50/70' : 'border-stone-200 bg-white'}`}>
      <div className="flex items-center gap-2 text-[12px] font-medium text-stone-400">
        <Icon name="message" size={13} /> {a.question}
      </div>
      <p className="mt-2 text-[14px] leading-relaxed text-stone-700">{a.text}</p>
      {!!a.rows.length && (
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {a.rows.map((r, i) => (
            <div key={i} className="rounded-lg bg-white px-3 py-2 shadow-card ring-1 ring-stone-100">
              <div className="text-[11px] text-stone-400">{r.label}</div>
              <div className="text-[14px] font-semibold tabular-nums">{r.value}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
