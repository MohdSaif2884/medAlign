import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
} from "lucide-react";
import {
  type Summary,
  type Case,
  type Health,
  type Reader,
  type Doc,
  type Trace,
  Loading,
  request,
  channels,
  languages,
  methods,
  fmt,
  metricKeys,
  names,
  Delta,
} from "./shared";
import { Weights } from "./Retrieval";

export function Algorithm({
  status,
  trace,
}: {
  status: Health;
  trace?: Trace;
}) {
  const [tab, setTab] = useState(0);
  const [rank, setRank] = useState(1);
  const [present, setPresent] = useState(true);
  const [channel, setChannel] = useState(0);
  const c = status.config;
  const w = trace ? trace.weights[channel] : 0.2;
  return (
    <>
      <div className="tabs scroll">
        {["Retrieval channels", "Neural gate", "Rank fusion"].map((x, i) => (
          <button key={x} aria-pressed={i === tab} onClick={() => setTab(i)}>
            {x}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <section className="panel pad">
          <h2>Five routes to the same corpus</h2>
          <p>
            Every channel ranks the same {status.docs.toLocaleString("en-US")}{" "}
            English documents. Each returns up to 30 candidates.
          </p>
          {channels.map((ch, j) => (
            <div className="algorithm-row" key={ch}>
              <b>{ch}</b>
              <div>
                {
                  [
                    "BM25Okapi searches the English translation with recognized terms appended for non-English inputs.",
                    "Word-boundary character n-grams of lengths 3–5 match normalized text using cosine similarity.",
                    "Paraphrase multilingual MiniLM-L12-v2 embeds the original input without a query prefix.",
                    "Multilingual E5-small embeds the transliterated view using the query prefix.",
                    "The same E5 index is searched with the English view from OPUS-MT. English inputs pass through.",
                  ][j]
                }
                {trace && (
                  <blockquote>
                    {
                      [
                        trace.views.bm25,
                        trace.views.norm,
                        trace.views.orig,
                        trace.views.xlit,
                        trace.views.trans,
                      ][j]
                    }
                  </blockquote>
                )}
              </div>
            </div>
          ))}
        </section>
      )}
      {tab === 1 && (
        <section className="panel pad">
          <h2>From query features to five weights</h2>
          <div className="architecture">
            {["12 inputs", "32 · ReLU", "16 · ReLU", "5 · Softmax"].map(
              (item, i) => (
                <div key={i}>
                  {i > 0 && <ArrowRight />}
                  <strong>{item}</strong>
                </div>
              ),
            )}
          </div>
          <div className="two">
            <div>
              <h3>Frozen training configuration</h3>
              <p>
                AdamW · {c.epochs} epochs · learning rate {c.lr} · seed {c.seed}
                . Dropout of 0.1 follows the first hidden layer during training.
              </p>
              <p>
                Training pools variants and labeled positives per intent. The
                loss combines listwise cross-entropy and Jensen–Shannon
                consistency with weight {c.lambda_cons}. Inference uses only
                this input’s five lists.
              </p>
              <p>
                Scaling scores by {c.rrf_scale} at temperature {c.temperature}{" "}
                gives an effective temperature of{" "}
                {fmt(c.effective_temperature, 6)}. That scaling is used during
                training.
              </p>
              <small>
                Checkpoint SHA-256 · {status.checkpoint.slice(0, 16)}…
              </small>
            </div>
            <div>
              {trace ? (
                <Weights trace={trace} />
              ) : (
                <>
                  <h3>Gate inputs</h3>
                  <p>
                    Script ratios, Roman Hindi, code mixing, token
                    fragmentation, length, entity count and preservation, three
                    score margins and E5 top-10 Jaccard overlap.
                  </p>
                  <p>
                    Apply MedAlign-RAG to inspect the predicted weights for each
                    input.
                  </p>
                </>
              )}
            </div>
          </div>
        </section>
      )}
      {tab === 2 && (
        <section className="panel pad">
          <h2>Weighted reciprocal rank fusion</h2>
          <div className="equation">S(d) = ∑ᵢ wᵢ / (60 + rankᵢ(d))</div>
          <p>
            Each channel adds one contribution if the document occurs in its top
            30. Rank starts at 1. The final sort uses the sum across channels.
          </p>
          <div className="two">
            <div className="controls">
              <h3>Explore one contribution</h3>
              {trace ? (
                <select
                  aria-label="Weight source"
                  value={channel}
                  onChange={(e) => setChannel(+e.target.value)}
                >
                  {channels.map((x, i) => (
                    <option key={i} value={i}>
                      {x}
                    </option>
                  ))}
                </select>
              ) : (
                <p>
                  Uniform baseline · each channel gets one fifth of the weight.
                </p>
              )}
              <label>
                Candidate rank · {rank}
                <input
                  aria-label="Candidate rank"
                  type="range"
                  min="1"
                  max="30"
                  disabled={!present}
                  value={rank}
                  onChange={(e) => setRank(+e.target.value)}
                />
              </label>
              <label className="inline">
                <input
                  type="checkbox"
                  checked={present}
                  onChange={(e) => setPresent(e.target.checked)}
                />{" "}
                Present in the channel
              </label>
            </div>
            <div className="calculation">
              <small>
                Formula illustration ·{" "}
                {trace ? "selected query weight" : "uniform weight"}
              </small>
              <h2>
                {present ? fmt(w, 6) + " ÷ " + (60 + rank) : "Missing document"}
              </h2>
              <strong>{fmt(present ? w / (60 + rank) : 0, 8)}</strong>
              <p>This calculator is separate from the live ranking.</p>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
export function Evaluation({
  summary,
  status,
}: {
  summary: Summary;
  status: Health;
}) {
  const [split, setSplit] = useState("dev");
  const [metric, setMetric] = useState<(typeof metricKeys)[number]>("ndcg");
  const [selected, setSelected] = useState(0);
  const data = summary.splits[split];
  const max = Math.max(...data.rows.flat().map((m) => m[metric]), 0.001);
  const row = data.rows[selected];
  return (
    <>
      <div className="between wrap page-actions">
        <div className="tabs">
          {["dev", "test"].map((x) => (
            <button
              key={x}
              onClick={() => setSplit(x)}
              aria-pressed={x === split}
            >
              {x === "dev" ? "Development" : "Test · retrospective"}
            </button>
          ))}
        </div>
        <select
          aria-label="Evaluation metric"
          value={metric}
          onChange={(e) => setMetric(e.target.value as typeof metric)}
        >
          {metricKeys.map((k) => (
            <option key={k} value={k}>
              {names[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="panel pad">
        <h2>Local rerun · {names[metric]}</h2>
        <p>
          {data.count} clean intents ·{" "}
          {(data.count * 5).toLocaleString("en-US")} query variants · frozen
          gate · K = 30
        </p>
        <div className="legend">
          {methods.map((m, j) => (
            <span key={m}>
              <i className={"c" + j} />
              {m}
            </span>
          ))}
        </div>
        <div className="chart">
          {data.rows.map((r, i) => (
            <button
              key={i}
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
            >
              <b>{i ? languages[i - 1] : "All forms"}</b>
              <span>
                {r.map((v, j) => (
                  <span className="bar" key={j}>
                    <i
                      className={"c" + j}
                      style={{ width: (90 * v[metric]) / max + "%" }}
                    />
                    <small>{fmt(v[metric])}</small>
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
        <div className="rule">
          <h3>
            {selected ? languages[selected - 1] : "All forms"} · adaptive
            weighting effect
          </h3>
          <p>
            MedAlign-RAG versus uniform fusion{" "}
            <Delta a={row[1][metric]} b={row[2][metric]} />
          </p>
          <p className="fine">
            Each bar averages per-query scores. The development split informed
            model selection. Both splits were inspected previously. These
            results are exploratory.
          </p>
        </div>
      </div>
      <div className="panel pad">
        <h2>Paper · Table II</h2>
        <p>
          Reported development NDCG@10 was <b>{fmt(status.paper[1])}</b> for
          frozen SAMR and <b>{fmt(status.paper[0])}</b> for uniform fusion. The
          local rerun above recomputes dense rankings in batches. The hosted demo reuses cached embeddings for known inputs and computes rankings on demand. New queries are encoded individually.
        </p>
        <p className="fine">
          Rerun completed {new Date(summary.time).toLocaleString()} · checkpoint{" "}
          {summary.checkpoint.slice(0, 16)}…
        </p>
      </div>
    </>
  );
}
type Listing = { items: (Doc | Case)[]; count: number };
export function Dataset({
  read,
  load,
}: {
  read: Reader;
  load: (item: Case) => void;
}) {
  const [kind, setKind] = useState("documents"),
    [q, setQ] = useState(""),
    [page, setPage] = useState(0),
    [split, setSplit] = useState("all");
  const [data, setData] = useState<Listing>();
  const [error, setError] = useState("");
  useEffect(() => {
    const ctl = new AbortController();
    setError("");
    setData(undefined);
    const task = setTimeout(
      () =>
        request<Listing>(
          "browse?" +
            new URLSearchParams({ kind, q, page: String(page), split }),
          undefined,
          ctl.signal,
        )
          .then(setData)
          .catch((e) => {
            if (!ctl.signal.aborted) setError(e.message);
          }),
      180,
    );
    return () => {
      clearTimeout(task);
      ctl.abort();
    };
  }, [kind, q, page, split]);
  const docs = kind === "documents";
  return (
    <div className="panel pad">
      <div className="between wrap">
        <div className="tabs">
          {["documents", "intents"].map((k) => (
            <button
              key={k}
              aria-pressed={kind === k}
              onClick={() => {
                setKind(k);
                setPage(0);
                setQ("");
              }}
            >
              {k === "documents" ? "Documents" : "Query intents"}
            </button>
          ))}
        </div>
        {!docs && (
          <select
            aria-label="Split"
            value={split}
            onChange={(e) => {
              setSplit(e.target.value);
              setPage(0);
            }}
          >
            {["all", "train", "dev", "test"].map((x) => (
              <option key={x} value={x}>
                {x === "all" ? "All clean splits" : x}
              </option>
            ))}
          </select>
        )}
      </div>
      <p>
        {docs
          ? "Browse the original English collection by ID, title or text."
          : "The construction audit covers 1,247 intents. Excluding three overlaps leaves 598 train, 323 dev and 323 test intents. Training examples are illustrative."}
      </p>
      <label className="searchbox">
        <Search />
        <input
          value={q}
          maxLength={180}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
          placeholder={
            docs
              ? "Search NFCorpus documents"
              : "Find a question in any query form"
          }
        />
      </label>
      {!data ? (
        error || <Loading />
      ) : (
        <>
          <div className="between pager">
            <span>{data.count.toLocaleString("en-US")} results</span>
            <div className="inline">
              <button
                className="icon"
                aria-label="Previous page"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft />
              </button>
              {page + 1} / {Math.max(1, Math.ceil(data.count / 12))}
              <button
                className="icon"
                aria-label="Next page"
                disabled={(page + 1) * 12 >= data.count}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          {data.items.length === 0 && (
            <p>No matches. Try a shorter term or another split.</p>
          )}
          {data.items.map((item) => (
            <button
              className="record"
              key={item.id}
              onClick={() => ("queries" in item ? load(item) : read(item.id))}
            >
              <span>
                <small>{item.id}</small>
                <strong>
                  {"queries" in item ? item.queries[0] : item.title}
                </strong>
                <span>
                  {"queries" in item
                    ? item.queries[1] + " · Load five query forms"
                    : item.snippet}
                </span>
              </span>
              <ChevronRight />
            </button>
          ))}
        </>
      )}
    </div>
  );
}
export function Paper() {
  return (
    <section className="panel pad paper">
      <div className="between wrap">
        <h2>MedAlign-RAG</h2>
        <a className="secondary" href="/paper.pdf" target="_blank" rel="noreferrer">
          <ExternalLink />
          Open PDF
        </a>
      </div>
      <p>
        Investigating Query Transformation Errors and Adaptive Fusion in
        Multilingual Biomedical Retrieval
      </p>
      <p className="fine">
        The archived PDF predates the author-order edit. The current source
        lists Mohd Saif first, followed by Manish Kumar.{" "}
        <a className="link" href="/manuscript.zip" download>
          Download current LaTeX and figures
        </a>
      </p>
      <iframe title="Research paper PDF" src="/paper.pdf#view=FitH" />
    </section>
  );
}
