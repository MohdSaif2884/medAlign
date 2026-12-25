import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Clock3,
  FileText,
  Minus,
  X,
  LoaderCircle,
} from "lucide-react";

export const languages = [
  "English",
  "Devanagari Hindi",
  "Romanized Hindi",
  "Hinglish",
  "Noisy Hinglish",
];
export const tags = ["En", "अ", "Aa", "अa", "a~"];
export const methods = ["Original E5", "Uniform fusion", "MedAlign-RAG"];
export const channels = [
  "BM25",
  "Character TF-IDF",
  "MiniLM-L12-v2",
  "E5 · transliterated",
  "E5 · translated",
];
export const features = [
  "Devanagari ratio",
  "Latin ratio",
  "Roman Hindi ratio",
  "Code-mixing intensity",
  "Token fragmentation ÷ 5",
  "Word count ÷ 20",
  "Entity count ÷ 5",
  "Entity preservation",
  "BM25 score margin",
  "E5 translit. margin",
  "E5 translation margin",
  "E5 overlap (Jaccard)",
];
export const defaultQuery = [
  "What are the symptoms of diabetes?",
  "मधुमेह के लक्षण क्या हैं?",
  "Madhumeh ke lakshan kya hain?",
  "Diabetes ke lakshan kya hain?",
  "Diabets ke lakshn kya h?",
];
export type Hit = [string, number];
export type Gold = Record<string, number>;
export type Metric = { ndcg: number; recall: number; mrr: number };
export type Ranked = {
  metrics: (Metric & { first: number | null }) | null;
  hits: Hit[];
  ms: number;
};
export type Doc = { id: string; title: string; snippet: string; text?: string };
export type Catalog = Record<string, Doc>;
export type Original = {

  rows: Ranked[];
  gold: Gold | null;
  docs: Catalog;
};
export type Trace = {
  views: {
    orig: string;
    norm: string;
    xlit: string;
    trans: string;
    bm25: string;
  };
  translation: string;
  channels: Hit[][];
  features: number[];
  weights: number[];
  profile: Record<string, number>;
  entities: { entities: string[]; negations: string[]; quantities: string[] };
  adaptive: Ranked;
  uniform: Ranked;
};
export type Enhanced = { rows: Trace[]; docs: Catalog };
export type Case = { id: string; queries: string[]; split: string };
// Each tuple is [NDCG@10, Recall@10, MRR@10, unique relevant hits, milliseconds].
export type Measures = [number, number, number, number, number];
export type Pair = [Measures, Measures];
export type Pick = Case & {
  focus: number;
  worst: number;
  j: [number, number];
  mean: Pair;
  forms: Pair[];
  priority: 1 | 2 | 3 | 4;
  digest: string;
  judged: number;
};
export type Category =
  | "best"
  | "consistency"
  | "hindi"
  | "hinglish"
  | "noisy"
  | "failure"
  | "all";
export type Summary = {
  examples: Pick[];
  lists: {
    best: number[];
    consistency: number[];
    failure: number[];
    all: number[];
    hindi: [number, number][];
    hinglish: [number, number][];
    noisy: [number, number][];
  };
  measured: string;
  target: "website" | "desktop";
  excluded: number;
  splits: Record<string, { count: number; rows: Metric[][] }>;
  time: string;
  seconds: number;
  checkpoint: string;
};
export type Health = {
  ready: boolean;
  phase: string;
  docs: number;
  error?: string;
  config: Record<string, number>;
  paper: number[];
  checkpoint: string;
};
export type Reader = (id: string) => void;
export const names = { ndcg: "NDCG@10", recall: "Recall@10", mrr: "MRR@10" };
export const metricKeys = Object.keys(names) as (keyof Metric)[];
export const fmt = (x: number, d = 4) => x.toFixed(d);
export const pct = (x: number) => fmt(x * 100, 1) + "%";
export const ids = (r: Ranked) => r.hits.map((h) => h[0]);
export const overlap = (a: string[], b: string[]) =>
  a.filter((x) => b.includes(x)).length;
export const mean = (xs: number[]) =>
  xs.reduce((sum, x) => sum + x, 0) / xs.length;
export function consistency(rows: Ranked[]) {
  return mean(
    rows.flatMap((a, i) =>
      rows.slice(i + 1).map((b) => {
        const common = overlap(ids(a), ids(b));
        return common / (a.hits.length + b.hits.length - common);
      }),
    ),
  );
}
export async function request<T>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch("/api/" + path, {
    signal,
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (!r.ok) {
    const json = await r.json().catch(() => null);
    throw new Error(
      typeof json?.detail === "string"
        ? json.detail
        : "Search was interrupted. Please retry in a moment.",
    );
  }
  return r.json();
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <section>
        <header className="between">
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </section>
    </dialog>
  );
}
export function DocumentModal({
  id,
  close,
}: {
  id: string;
  close: () => void;
}) {
  const [doc, setDoc] = useState<Doc>();
  const [error, setError] = useState("");
  useEffect(() => {
    request<Doc>("doc/" + encodeURIComponent(id))
      .then(setDoc)
      .catch((e) => setError(e.message));
  }, [id]);
  return (
    <Modal title={"NFCorpus · " + id} close={close}>
      {doc ? (
        <article>
          <h2>{doc.title}</h2>
          <p>{doc.text || "The corpus provides a title only."}</p>
        </article>
      ) : (
        error || <Loading />
      )}
    </Modal>
  );
}
export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <span className="inline" role="status">
      <LoaderCircle className="spin" />
      {label}
    </span>
  );
}
export function Lang({ i }: { i: number }) {
  return (
    <span className={"lang l" + i}>
      <b aria-hidden="true">{tags[i]}</b>
      {languages[i]}
    </span>
  );
}
export function LangTabs({
  i,
  set,
}: {
  i: number;
  set: (value: number) => void;
}) {
  return (
    <div className="tabs scroll">
      {languages.map((name, j) => (
        <button key={name} aria-pressed={j === i} onClick={() => set(j)}>
          {name}
        </button>
      ))}
    </div>
  );
}
export function Delta({
  a,
  b,
  lower = false,
  digits = 4,
  neutral = false,
}: {
  a: number;
  b: number;
  lower?: boolean;
  digits?: number;
  neutral?: boolean;
}) {
  const diff = b - a;
  const direction = Math.sign(Number(diff.toFixed(digits)));
  const Icon = direction > 0 ? ArrowUp : direction < 0 ? ArrowDown : Minus;
  return (
    <span
      className={
        "delta " +
        (neutral || !direction
          ? ""
          : direction * (lower ? -1 : 1) > 0
            ? "up"
            : "down")
      }
    >
      <Icon />
      {direction > 0 ? "+" : ""}
      {fmt(diff, digits)}{" "}
      <small>
        {a ? "(" + (direction > 0 ? "+" : "") + pct(diff / a) + ")" : "(n/a)"}
      </small>
    </span>
  );
}
export function GoldList({
  gold,
  rows,
  read,
  docs,
  variant,
}: {
  gold: Gold;
  rows: Ranked[];
  read: Reader;
  docs: Catalog;
  variant?: string;
}) {
  return (
    <details className="gold">
      <summary>
        <FileText /> Expected documents ({Object.keys(gold).length}){" "}
        {variant && " · " + variant}
        <ChevronRight />
      </summary>
      <p>
        Original NFCorpus relevance judgments, inherited by generated variants.
        A dash means outside the top 10.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Relevant document</th>
              <th>Grade</th>
              {methods.slice(0, rows.length).map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.keys(gold)
              .sort((a, b) => gold[b] - gold[a])
              .map((id) => (
                <tr key={id}>
                  <td>
                    <button className="link" onClick={() => read(id)}>
                      {id} {docs[id]?.title}
                    </button>
                  </td>
                  <td>{gold[id]}</td>
                  {rows.map((x, j) => (
                    <td key={j}>{ids(x).indexOf(id) + 1 || "—"}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
export function DocCard({
  hit,
  rank,
  docs,
  gold,
  read,
  other,
  raw = false,
  shared = false,
  compact = false,
}: {
  hit: Hit;
  rank: number;
  docs: Catalog;
  gold?: Gold | null;
  read: Reader;
  other?: string[];
  raw?: boolean;
  shared?: boolean;
  compact?: boolean;
}) {
  const [id, score] = hit;
  const old = other ? other.indexOf(id) + 1 : 0;
  const doc = docs[id];
  const relevant = gold?.[id];
  const diff = old - rank;
  return (
    <button
      className={
        "doc " + (relevant ? "judged " : "") + (compact ? "compact" : "")
      }
      onClick={() => read(id)}
    >
      <span className="dochead">
        <strong>#{rank}</strong>
        <span>{id}</span>
        {relevant && (
          <span className="relevant">
            <Check />
            Grade {relevant}
          </span>
        )}
        {other && (
          <span
            className={
              (shared
                ? "same"
                : !relevant
                  ? ""
                  : diff > 0 || !old
                    ? "up"
                    : diff < 0
                      ? "down"
                      : "") + " change"
            }
          >
            {shared
              ? old
                ? "Shared"
                : "Different"
              : !old
                ? "New"
                : diff === 0
                  ? "—"
                  : (diff > 0 ? "↑ " : "↓ ") + Math.abs(diff)}
          </span>
        )}
      </span>
      <strong>{doc.title || id}</strong>
      {!compact && <span className="snippet">{doc.snippet}</span>}
      <span className="score">
        {raw ? "Cosine " : "RRF "}
        {fmt(score, raw ? 4 : 6)}
        <ChevronRight />
      </span>
    </button>
  );
}
export function Latency({ ms }: { ms: number }) {
  return (
    <span className="inline muted">
      <Clock3 />
      {fmt(ms, 1)} ms
    </span>
  );
}
