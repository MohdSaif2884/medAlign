import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  CircleAlert,
  Info,
  Search,
} from "lucide-react";
import {
  languages,
  type Category,
  type Pick,
  type Summary,
  type Original,
  type Enhanced,
} from "./shared";
import "./catalog.css";

type View = Category | "medical";
const captions: Record<View, string> = {
  medical: "Top Medical Queries",
  best: "Best Overall Improvements",
  consistency: "Highest Consistency Improvements",
  hindi: "Best Hindi Improvements",
  hinglish: "Best Hinglish Improvements",
  noisy: "Best Noisy Hinglish Improvements",
  failure: "Failure Cases",
  all: "All Benchmark Queries",
};
const descriptions: Record<View, string> = {
  medical:
    "Medical questions with gains in consistency, NDCG, Recall and MRR. Largest consistency gains first.",
  best: "Higher consistency and at least one higher quality score, with no quality score lower.",
  consistency:
    "All positive Jaccard changes, largest first. Quality can decline.",
  hindi:
    "Higher consistency and better quality in Devanagari or Romanized Hindi. Scores use the indicated Hindi form.",
  hinglish:
    "Higher consistency and better Hinglish quality. Scores use the Hinglish form.",
  noisy:
    "Higher consistency and better noisy Hinglish quality. Scores use the noisy form.",
  failure:
    "Lower consistency, a lower mean quality score, or zero relevant documents after SAMR.",
  all: "All eligible intents, including unchanged and negative results. Training examples are illustrative.",
};
const splitName: Record<string, string> = {
  train: "Training",
  dev: "Dev",
  test: "Test",
};
const idOf = (c: Pick) => c.id.split("_").pop();
const change = (c: Pick) => c.j[1] - c.j[0];
const distinct = (c: Pick) =>
  new Set(c.queries.map((q) => q.trim().toLowerCase())).size;
const isQuestion = (c: Pick) =>
  /\?\s*$/.test(c.queries[0]) && c.queries[0].trim().split(/\s+/).length >= 4;
// Topic selection only. Scores and order come from the cached benchmark.
const clinicalTopic =
  /\b(?:blood pressure|hypertension|cholesterol|diabetes|cancer|tumou?rs?|disease|stroke|dementia|alzheimer|parkinson|asthma|common cold|cough(?:ing)?|pain|infection|inflammation|arthritis|diverticulosis|pregnancy|allergies|dental|x[- ]rays?|mammograms?|screening|vaccines?|antibiotics?|probiotics?)\b/i;
function medicalExamples(summary: Summary) {
  return summary.lists.best.filter((n) => {
    const c = summary.examples[n];
    return (
      c.priority === 1 &&
      isQuestion(c) &&
      clinicalTopic.test(c.queries[0]) &&
      distinct(c) === 5 &&
      c.mean[1][3] >= c.mean[0][3]
    );
  });
}

type Load = (example: Pick) => void;
type Props = { summary: Summary; load: Load };
function nextCandidate(summary: Summary, current: Pick) {
  const medical = medicalExamples(summary);
  const order = medical.some((n) => summary.examples[n].id === current.id)
    ? medical
    : summary.lists.best;
  const i = order.findIndex((n) => summary.examples[n].id === current.id);
  return summary.examples[order[(i + 1) % order.length]];
}
export function NextExample({
  summary,
  current,
  load,
}: Props & { current: Pick }) {
  const next = nextCandidate(summary, current);
  return (
    <button
      type="button"
      className="secondary next-best"
      title={"Load " + next.queries[0]}
      onClick={() => load(next)}
    >
      Next Best Example <ChevronsRight />
    </button>
  );
}

function measure(value: number, unit: string, places: number) {
  return (unit === "%" ? value * 100 : value).toFixed(places) + unit;
}
function Badge({
  label,
  a,
  b,
  places = 3,
  unit = "",
  lower = false,
}: {
  label: string;
  a: number;
  b: number;
  places?: number;
  unit?: string;
  lower?: boolean;
}) {
  const diff = (b - a) * (lower ? -1 : 1);
  const direction = Math.abs(diff) < 1e-12 ? "same" : diff > 0 ? "up" : "down";
  let digits = places;
  while (
    direction !== "same" &&
    digits < 6 &&
    measure(a, unit, digits) === measure(b, unit, digits)
  )
    digits++;
  return (
    <span
      className={"measure " + direction}
      title={label + " · Original E5 → SAMR"}
    >
      <span>{label}</span>
      <span className="readout">
        {measure(a, unit, digits)} <ArrowRight aria-label="to" />{" "}
        <b>{measure(b, unit, digits)}</b>
      </span>
    </span>
  );
}
function MeasuresView({ item, form }: { item: Pick; form?: number }) {
  const [a, b] = form === undefined ? item.mean : item.forms[form];
  return (
    <span className="measure-set">
      <Badge
        label="Consistency"
        a={item.j[0]}
        b={item.j[1]}
        unit="%"
        places={1}
      />
      <Badge label="NDCG@10" a={a[0]} b={b[0]} />
      <Badge label="Relevant docs" a={a[3]} b={b[3]} places={0} />
      <Badge label="Recall@10" a={a[1]} b={b[1]} />
      <Badge label="MRR@10" a={a[2]} b={b[2]} />
      <Badge label="Latency (ms)" a={a[4]} b={b[4]} places={2} lower />
    </span>
  );
}
function Meta({ item, scope }: { item: Pick; scope?: number }) {
  const size = distinct(item);
  return (
    <span className="example-meta">
      <span className={"example-split " + item.split}>
        {splitName[item.split]}
      </span>
      <span>{idOf(item)}</span>
      <span>Priority {item.priority}</span>
      {scope !== undefined && <span>{languages[scope]}</span>}
      {size < 5 && (
        <span className="repeat-note">{size} distinct texts in 5 forms</span>
      )}
    </span>
  );
}

function Highlights({ summary, load, medical }: Props & { medical: number[] }) {
  const [index, setIndex] = useState(0);
  const best = medical.length ? medical : summary.lists.best;
  const current = summary.examples[best[index]];
  const question =
    best.length > 1
      ? summary.examples[best[(index + 1) % best.length]]
      : undefined;
  const group = medical.length ? "medical" : "overall";
  return (
    <section
      className="viva-highlights"
      aria-label="Curated demonstration cases"
    >
      {[current, question].map(
        (item, i) =>
          item && (
            <article
              key={i}
              className={"feature-case " + (i ? "ask" : "leader")}
            >
              <div className="between">
                <span className="feature-eyebrow">
                  {i ? <BookOpen /> : <ArrowUpRight />}
                  {i
                    ? "Next " + group + " query"
                    : index === 0
                      ? "Top " + group + " query"
                      : (medical.length ? "Medical" : "Overall") +
                        " · " +
                        (index + 1) +
                        " of " +
                        best.length}
                </span>
                <span className="pp-gain">
                  +{(change(item) * 100).toFixed(2)} pp
                </span>
              </div>
              <div aria-live={i ? "off" : "polite"} className="feature-title">
                <h2>{item.queries[0]}</h2>
                <Meta item={item} />
              </div>
              <MeasuresView item={item} />
              <div className="feature-actions">
                <button
                  type="button"
                  className={i ? "secondary small" : "primary small"}
                  onClick={() => load(item)}
                >
                  {i ? "Load question" : "Load example"} <ArrowRight />
                </button>
                {!i && (
                  <button
                    className="link"
                    type="button"
                    onClick={() => setIndex((index + 1) % best.length)}
                  >
                    Next Best Example <ChevronsRight />
                  </button>
                )}
              </div>
            </article>
          ),
      )}
    </section>
  );
}

function MethodNote({ summary }: { summary: Summary }) {
  return (
    <details className="rank-method">
      <summary>
        <Info /> How these examples are ranked
      </summary>
      <p>
        Original multilingual E5 is on the left. SAMR is on the right.
        Consistency averages top-10 Jaccard overlap for all ten pairs of query
        forms. One percentage point is shown as 1 pp. Repeated texts can inflate
        overlap.
      </p>
      <ol>
        <li>Consistency, mean NDCG@10, Recall@10 and MRR@10 all increase.</li>
        <li>
          Consistency increases and at least one quality score rises without
          another falling.
        </li>
        <li>Consistency increases with all three quality scores unchanged.</li>
        <li>All other outcomes, including mixed results and declines.</li>
      </ol>
      <p>
        Within each priority, cases follow the size of the consistency change in
        percentage points. Ties favor longer questions. Highest Consistency
        Improvements ranks positive changes directly across priorities. Language
        lists require a gain in that form with no quality loss, and higher
        consistency overall.
      </p>
      <p>
        Top Medical Queries selects priority 1 questions by medical keywords in
        the English text. Each has five distinct texts and at least as many
        unique relevant documents after SAMR. These are selected examples. Best
        Overall Improvements keeps the full ranking of gains, including short
        queries and repeated texts.
      </p>
      <p>
        Quality and latency use five-form means unless a language is selected.
        Relevant docs counts distinct judged hits across the five top-10 lists
        or within the indicated form. Higher overlap alone does not establish
        relevance. Timing is a warm CPU measurement per query on{" "}
        {new Date(summary.measured).toLocaleDateString()}{" "}
        {summary.target === "website"
          ? "using the website engine with cached query embeddings"
          : "using the desktop engine"}
        . Network and startup time are excluded. Live timings vary.
        {summary.target === "desktop" &&
          " Two interrupted desktop cases use the median of three repeat measurements."}
      </p>
      <p>
        The selection includes {summary.examples.length.toLocaleString("en-US")}{" "}
        intents after excluding {summary.excluded} overlaps. Generated forms
        inherit English relevance labels. Training examples illustrate behavior
        on seen data. The Evaluation Dashboard retains the original full dev and
        retrospective test averages.
      </p>
    </details>
  );
}
export function Viva({
  summary,
  load,
  compact = false,
}: Props & { compact?: boolean }) {
  const medical = useMemo(() => medicalExamples(summary), [summary]);
  const [category, setCategory] = useState<View>(
    medical.length ? "medical" : "best",
  );
  const [term, setTerm] = useState("");
  const [split, setSplit] = useState("all");
  const [questions, setQuestions] = useState(false);
  const [page, setPage] = useState(0);
  const needle = term.trim().toLowerCase();
  const refs = category === "medical" ? medical : summary.lists[category];
  const items = refs
    .map((ref) => {
      const index = typeof ref === "number" ? ref : ref[0];
      const form = typeof ref === "number" ? undefined : ref[1];
      const c = summary.examples[index];
      const focus = form ?? (category === "failure" ? c.worst : c.focus);
      return { item: focus === c.focus ? c : { ...c, focus }, form, index };
    })
    .filter(
      ({ item: x }) =>
        (split === "all" ||
          (split === "evaluation" ? x.split !== "train" : x.split === split)) &&
        (!questions || isQuestion(x)) &&
        (!needle ||
          x.id.toLowerCase().includes(needle) ||
          x.queries.some((q) => q.toLowerCase().includes(needle))),
    );
  const size = compact ? 5 : 10;
  const start = page * size;
  const pages = Math.ceil(items.length / size);
  const language = ["hindi", "hinglish", "noisy"].includes(category);
  function clear() {
    setTerm("");
    setSplit("all");
    setCategory("all");
    setQuestions(false);
    setPage(0);
  }
  return (
    <div className={"catalog" + (compact ? " compact" : "")}>
      {!compact && (
        <Highlights summary={summary} load={load} medical={medical} />
      )}
      <section className={compact ? "picker" : "picker panel pad"}>
        <header className="between wrap picker-head">
          {compact ? (
            <strong>Curated demonstration cases</strong>
          ) : (
            <h2>Benchmark examples</h2>
          )}
          <MethodNote summary={summary} />
        </header>
        <div className="catalog-controls">
          <label>
            <span>Category</span>
            <select
              aria-label="Example category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as View);
                setPage(0);
              }}
            >
              {Object.entries(captions).map(([key, name]) => (
                <option value={key} key={key}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Split</span>
            <select
              aria-label="Example split"
              value={split}
              onChange={(e) => {
                setSplit(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">All splits</option>
              <option value="evaluation">Dev + test</option>
              <option value="dev">Dev</option>
              <option value="test">Test</option>
              <option value="train">Training</option>
            </select>
          </label>
          <label className="query-find">
            <span>Find an example</span>
            <span className="searchbox">
              <Search />
              <input
                aria-label="Search benchmark examples"
                value={term}
                type="search"
                placeholder="Search all five forms or ID"
                onChange={(e) => {
                  setTerm(e.target.value);
                  setPage(0);
                }}
              />
            </span>
          </label>
        </div>
        <div className="example-help">
          <span>{descriptions[category]}</span>
          {category !== "medical" && (
            <label>
              <input
                type="checkbox"
                checked={questions}
                onChange={(e) => {
                  setQuestions(e.target.checked);
                  setPage(0);
                }}
              />
              Full questions only
            </label>
          )}
        </div>
        <div className="between pager wrap">
          <span role="status">
            {items.length
              ? start +
                1 +
                "–" +
                Math.min(start + size, items.length) +
                " of " +
                items.length.toLocaleString("en-US")
              : "No matching examples"}
          </span>
          <span className="scope-note">
            E5 → SAMR ·{" "}
            {language
              ? "Quality for indicated form"
              : "Five-form means · unique relevant docs"}
          </span>
          {pages > 1 ? (
            <span className="inline">
              <button
                className="icon"
                aria-label="Previous examples"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft />
              </button>
              {page + 1} / {pages}
              <button
                className="icon"
                aria-label="Next examples"
                disabled={page + 1 >= pages}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight />
              </button>
            </span>
          ) : (
            <button className="link" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
        <div>
          {items.slice(start, start + size).map(({ item, form, index }) => {
            const direction =
              item.priority <= 2
                ? "gain"
                : summary.lists.failure.includes(index)
                  ? "loss"
                  : "";
            return (
              <button
                key={item.id}
                className="record ranked-case"
                onClick={() => load(item)}
                type="button"
              >
                <span className="example-copy">
                  <Meta item={item} scope={form} />
                  <strong>
                    {direction && (
                      <span
                        className={"case-dot " + direction}
                        aria-hidden="true"
                      />
                    )}
                    {item.queries[0]}
                  </strong>
                  {(!compact || form !== undefined) && (
                    <span className="query-preview" dir="auto">
                      {form === undefined ? languages[item.focus] + " · " : ""}
                      {item.queries[item.focus]}
                    </span>
                  )}
                </span>
                <MeasuresView item={item} form={form} />
                <ChevronRight aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function ReplayCheck({
  example,
  a,
  b,
}: {
  example: Pick;
  a: Original;
  b: Enhanced;
}) {
  const [result, setResult] = useState<
    "checking" | "match" | "mismatch" | "unavailable"
  >("checking");
  useEffect(() => {
    let active = true;
    setResult("checking");
    const ordered = a.rows.flatMap((r, i) =>
      [...r.hits, ...b.rows[i].adaptive.hits].map(([id]) => id),
    );
    async function validate() {
      if (!globalThis.crypto?.subtle) return "unavailable" as const;
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(ordered.join("|")),
      );
      const digest = Array.from(new Uint8Array(bytes), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join("");
      return digest === example.digest
        ? ("match" as const)
        : ("mismatch" as const);
    }
    validate()
      .then((s) => {
        if (active) setResult(s);
      })
      .catch(() => {
        if (active) setResult("unavailable");
      });
    return () => {
      active = false;
    };
  }, [a, b, example]);
  return (
    <div className={"replay-check " + result} role="status">
      {result === "match" ? <CheckCircle2 /> : <CircleAlert />}
      <span>
        {result === "match"
          ? "Verified live · All ten top-10 lists match the cached E5 and SAMR rankings."
          : result === "checking"
            ? "Checking live document rankings…"
            : result === "mismatch"
              ? "Live rankings differ from the cached example. This comparison uses the live run."
              : "Live rankings shown. Cache verification is unavailable in this browser."}
      </span>
    </div>
  );
}
