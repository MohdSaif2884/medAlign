import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronRight,
  GitCompareArrows,
  Workflow,
} from "lucide-react";
import {
  type Original,
  type Enhanced,
  type Trace,
  type Reader,
  type Catalog,
  Lang,
  LangTabs,
  DocCard,
  Latency,
  GoldList,
  Delta,
  ids,
  fmt,
  mean,
  pct,
  overlap,
  consistency,
  methods,
  channels,
  features,
  languages,
  names,
  metricKeys,
} from "./shared";

export function Baseline({
  run,
  queries,
  read,
  apply,
  enhanced,
  focus,
  setFocus,
}: {
  run: Original;
  queries: string[];
  read: Reader;
  apply: () => void;
  enhanced: boolean;
  focus: number;
  setFocus: (i: number) => void;
}) {
  const [anchor, setAnchor] = useState(0);
  const basis = ids(run.rows[anchor]);
  return (
    <>
      <section className="panel outcome">
        <div className="between wrap">
          <div>
            <h2>Original retrieval</h2>
            <p>
              Mean pairwise Jaccard overlap across the five top-10 lists is{" "}
              <b>{pct(consistency(run.rows))}</b>.
            </p>
          </div>
          <button className="primary mint" onClick={apply}>
            {enhanced ? "View comparison" : "Apply MedAlign-RAG"}
            <ArrowRight />
          </button>
        </div>
        <div className="rule between wrap">
          <label className="inline">
            Compare overlap with{" "}
            <select value={anchor} onChange={(e) => setAnchor(+e.target.value)}>
              {languages.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <span className="muted">
            {run.gold
              ? "Green marks judged relevant documents"
              : "Custom inputs · no relevance judgments"}
          </span>
        </div>
        <div className="mini-grid">
          {run.rows.map((r, i) => {
            const shared = overlap(basis, ids(r));
            return (
              <button
                key={i}
                className={"mini " + (focus === i ? "chosen" : "")}
                onClick={() => {
                  setFocus(i);
                  document
                    .getElementById("results-" + i)
                    ?.scrollIntoView({ block: "nearest", inline: "center" });
                }}
              >
                <Lang i={i} />
                <span className="meter">
                  <i style={{ width: shared * 10 + "%" }} />
                </span>
                <span>
                  {i === anchor ? "Reference list" : shared + " of 10 shared"}
                </span>
                {r.metrics && (
                  <b>
                    First relevant ·{" "}
                    {r.metrics.first ? "#" + r.metrics.first : "Outside 10"}
                  </b>
                )}
              </button>
            );
          })}
        </div>
        {run.gold && (
          <GoldList
            gold={run.gold}
            rows={[run.rows[focus]]}
            read={read}
            docs={run.docs}
            variant={languages[focus]}
          />
        )}
      </section>
      <div className="between wrap result-title">
        <h2>Top 10 by query form</h2>
        <span>
          Cosine similarity · select a result to read the full document
        </span>
      </div>
      <div className="rank-grid scroll">
        {run.rows.map((r, i) => (
          <section className="lane" key={i} id={"results-" + i}>
            <header>
              <Lang i={i} />
              <p dir="auto">{queries[i]}</p>
              <Latency ms={r.ms} />
            </header>
            {r.hits.map((hit, j) => (
              <DocCard
                key={hit[0]}
                {...{ hit, read }}
                rank={j + 1}
                docs={run.docs}
                gold={run.gold}
                other={i === anchor ? undefined : basis}
                raw
                shared
              />
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
export function Weights({ trace }: { trace: Trace }) {
  return (
    <div className="weights">
      {trace.weights.map((w, i) => (
        <div key={i}>
          <div className="between">
            <span>{channels[i]}</span>
            <b>{pct(w)}</b>
          </div>
          <span className="meter">
            <i style={{ width: pct(w) }} />
          </span>
        </div>
      ))}
    </div>
  );
}
function Features({ trace }: { trace: Trace }) {
  return (
    <div className="feature-grid">
      {trace.features.map((value, i) => (
        <div className="between" key={i}>
          <span>{features[i]}</span>
          <b>{fmt(value, 3)}</b>
        </div>
      ))}
    </div>
  );
}
export function Explain({
  trace,
  docs,
  read,
}: {
  trace: Trace;
  docs: Catalog;
  read: Reader;
}) {
  const [chosen, setChosen] = useState("");
  const all = [
    ...new Set([
      ...ids(trace.adaptive),
      ...ids(trace.uniform),
      ...trace.channels.flatMap((ch) => ch.map((x) => x[0])),
    ]),
  ];
  const id = all.includes(chosen) ? chosen : all[0];
  const rows = trace.channels.map((ch, i) => {
    const rank = ch.findIndex((x) => x[0] === id) + 1;
    return {
      rank,
      point: rank ? trace.weights[i] / (60 + rank) : 0,
      fixed: rank ? 0.2 / (60 + rank) : 0,
    };
  });
  const strongest = rows.reduce(
    (best, x, i) => (x.point > rows[best].point ? i : best),
    0,
  );
  return (
    <div className="explain">
      <label>
        Inspect a candidate
        <select value={id} onChange={(e) => setChosen(e.target.value)}>
          {all.map((d) => (
            <option value={d} key={d}>
              {d} · {docs[d].title}
            </option>
          ))}
        </select>
      </label>
      <button className="link" onClick={() => read(id)}>
        {docs[id].title}
      </button>
      <p>
        {channels[strongest]} contributes most to this document’s score. It
        ranked #{rows[strongest].rank} in that channel. Missing ranks contribute
        zero.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Channel</th>
              <th>Rank</th>
              <th>Weight</th>
              <th>Uniform</th>
              <th>Adaptive</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td>{channels[i]}</td>
                <td>{row.rank || "—"}</td>
                <td>{pct(trace.weights[i])}</td>
                <td>{fmt(row.fixed, 7)}</td>
                <td>{fmt(row.point, 7)}</td>
              </tr>
            ))}
            <tr className="total">
              <td colSpan={3}>Sum of contributions</td>
              <td>
                {fmt(
                  rows.reduce((s, r) => s + r.fixed, 0),
                  7,
                )}
              </td>
              <td>
                {fmt(
                  rows.reduce((s, r) => s + r.point, 0),
                  7,
                )}
              </td>
            </tr>
            <tr>
              <td colSpan={3}>Position in top 10</td>
              <td>{ids(trace.uniform).indexOf(id) + 1 || "—"}</td>
              <td>{ids(trace.adaptive).indexOf(id) + 1 || "—"}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
export function Compare({
  run,
  enh,
  focus,
  setFocus,
  read,
  openPipeline,
}: {
  run: Original;
  enh: Enhanced;
  focus: number;
  setFocus: (i: number) => void;
  read: Reader;
  openPipeline: () => void;
}) {
  const [which, setWhich] = useState(0);
  const [all, setAll] = useState(false);
  const docs = { ...run.docs, ...enh.docs };
  const trace = enh.rows[focus];
  const left = which === 0 ? run.rows : enh.rows.map((r) => r.uniform);
  const right = enh.rows.map((r) => r.adaptive);
  const a = left[focus],
    b = right[focus];
  const before = ids(a),
    after = ids(b);
  const missed = before.filter((id) => run.gold?.[id] && !after.includes(id));
  const gained = after.filter((id) => run.gold?.[id] && !before.includes(id));
  function movements(group: string[], label: string, cls: string) {
    return (
      <div className="move">
        {label} <strong className={cls}>{group.length}</strong>
        {group.map((id) => (
          <button key={id} className={"link " + cls} onClick={() => read(id)}>
            {id}
          </button>
        ))}
      </div>
    );
  }
  const summary = (side: typeof left, k: (typeof metricKeys)[number]) =>
    all ? mean(side.map((r) => r.metrics![k])) : side[focus].metrics![k];
  return (
    <>
      <div className="between wrap page-actions">
        <label className="inline">
          Compare against
          <select value={which} onChange={(e) => setWhich(+e.target.value)}>
            <option value="0">Original E5</option>
            <option value="1">Uniform fusion</option>
          </select>
        </label>
        <button className="secondary" onClick={openPipeline}>
          <Workflow />
          Inspect pipeline
        </button>
      </div>
      <LangTabs i={focus} set={setFocus} />
      <section className="panel pad">
        <div className="between wrap">
          <h2 dir="auto">{trace.views.orig}</h2>
          <span className="pill">
            {overlap(before, after)}/10 documents shared
          </span>
        </div>
        {a.metrics && b.metrics && (
          <p className="rank-move">
            First relevant document{" "}
            <strong>
              {a.metrics.first ? "#" + a.metrics.first : "Outside top 10"}
            </strong>
            <ArrowRight />
            <strong>
              {b.metrics.first ? "#" + b.metrics.first : "Outside top 10"}
            </strong>
          </p>
        )}
        {run.gold ? (
          <>
            <div className="movements">
              {movements(gained, "New relevant", "up")}
              {movements(missed, "Dropped relevant", "down")}
            </div>
            <label className="inline">
              <input
                type="checkbox"
                checked={all}
                onChange={(e) => setAll(e.target.checked)}
              />{" "}
              Average metrics across all five forms
            </label>
          </>
        ) : (
          <p>
            Custom queries have no verified judgments. Rank changes and list
            overlap describe differences in evidence.
          </p>
        )}
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Measure</th>
                <th>{methods[which]}</th>
                <th>MedAlign-RAG</th>
                <th>Absolute (relative)</th>
              </tr>
            </thead>
            <tbody>
              {run.gold &&
                metricKeys.map((k) => {
                  const x = summary(left, k),
                    y = summary(right, k);
                  return (
                    <tr key={k}>
                      <td>{names[k]}</td>
                      <td data-name={methods[which]}>{fmt(x)}</td>
                      <td data-name={methods[2]}>{fmt(y)}</td>
                      <td>
                        <Delta a={x} b={y} />
                      </td>
                    </tr>
                  );
                })}
              <tr>
                <td>Cross-language consistency</td>
                <td data-name={methods[which]}>{fmt(consistency(left))}</td>
                <td data-name={methods[2]}>{fmt(consistency(right))}</td>
                <td>
                  <Delta a={consistency(left)} b={consistency(right)} neutral />
                </td>
              </tr>
              <tr>
                <td>Retrieval time (ms)</td>
                <td data-name={methods[which]}>{fmt(a.ms, 1)}</td>
                <td data-name={methods[2]}>{fmt(b.ms, 1)}</td>
                <td>
                  <Delta a={a.ms} b={b.ms} lower digits={1} />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="fine">
          Consistency is mean pairwise top-10 Jaccard across all five forms.
          Timing is for the selected form. Uniform and adaptive fusion share
          retrieval work. Relative change is undefined for a zero baseline.
        </p>
        {run.gold && (
          <GoldList
            gold={run.gold}
            rows={[run.rows[focus], trace.uniform, trace.adaptive]}
            docs={docs}
            read={read}
          />
        )}
      </section>
      <details className="panel why">
        <summary>
          <GitCompareArrows />
          Why did the ranking change?
          <ChevronRight />
        </summary>
        <div className="two">
          <div>
            <h3>Predicted channel weights</h3>
            <Weights trace={trace} />
            <p>
              The five channels nominate{" "}
              {new Set(trace.channels.flat().map((x) => x[0])).size} distinct
              candidates. The gate weights their ranks using this query’s 12
              features.
            </p>
          </div>
          <Explain {...{ trace, docs, read }} />
        </div>
      </details>
      <div className="two ranked">
        {[a, b].map((r, i) => (
          <section className="panel" key={i}>
            <header className="between wrap">
              <h2>
                {i
                  ? "MedAlign-RAG"
                  : which
                    ? "Uniform fusion"
                    : "Original retrieval"}
              </h2>
              <Latency ms={r.ms} />
            </header>
            {r.hits.map((hit, j) => (
              <DocCard
                key={hit[0]}
                {...{ hit, docs, read }}
                raw={!i && !which}
                gold={run.gold}
                other={i ? before : undefined}
                rank={j + 1}
              />
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
const steps = [
  "Query analysis",
  "Script and language",
  "Normalization",
  "Transliteration",
  "Translation",
  "Medical entities",
  "Multi-view retrieval",
  "Neural gate",
  "Weighted rank fusion",
  "Final ranking",
];
function Views({
  trace,
  read,
  docs,
}: {
  trace: Trace;
  read: Reader;
  docs: Catalog;
}) {
  const [channel, setChannel] = useState(0);
  const v = trace.views;
  return (
    <>
      <select
        aria-label="Retrieval channel"
        value={channel}
        onChange={(e) => setChannel(+e.target.value)}
      >
        {channels.map((ch, i) => (
          <option value={i} key={ch}>
            {ch}
          </option>
        ))}
      </select>
      <blockquote>
        {[v.bm25, v.norm, v.orig, v.xlit, v.trans][channel]}
      </blockquote>
      <p>
        Top 30 candidates ·{" "}
        {
          [
            "BM25 score",
            "Character 3–5 gram cosine",
            "MiniLM cosine",
            "E5 cosine",
            "E5 cosine",
          ][channel]
        }
      </p>
      <div className="scroll channel-table">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Document</th>
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            {trace.channels[channel].map(([id, score], i) => (
              <tr key={id}>
                <td>{i + 1}</td>
                <td>
                  <button className="link" onClick={() => read(id)}>
                    {id} · {docs[id].title}
                  </button>
                </td>
                <td>{fmt(score, 6)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function Pipeline({
  enh,
  run,
  focus,
  setFocus,
  read,
  compare,
}: {
  enh: Enhanced;
  run: Original;
  focus: number;
  setFocus: (i: number) => void;
  read: Reader;
  compare: () => void;
}) {
  const [s, setStep] = useState(0);
  const t = enh.rows[focus],
    v = t.views;
  const view = (text: string, desc: string) => (
    <>
      <blockquote dir="auto">{text || "Empty view"}</blockquote>
      <p>{desc}</p>
    </>
  );
  const parts: ReactNode[] = [
    <>
      {view(v.orig, "This input alone supplies every retrieval view.")}
      <p>
        {v.orig.trim().split(/\s+/).length} words · {v.orig.length} characters
      </p>
    </>,
    <>
      <Lang i={focus} />
      <p>
        The field identifies the variant. Script features are measured
        independently.
      </p>
      {Object.entries(t.profile).map(([k, value]) => (
        <div className="stat between" key={k}>
          <span>{k.replaceAll("_", " ")}</span>
          <b>{pct(value)}</b>
        </div>
      ))}
    </>,
    view(
      v.norm,
      focus >= 2
        ? "Romanized text is normalized for the character index."
        : "This variant passes through without Roman-text normalization.",
    ),
    view(
      v.xlit,
      focus >= 2
        ? "The research transliterator applies ITRANS and preserves recognized entities and digits."
        : "This input uses its original script.",
    ),
    view(
      v.trans,
      (
        {
          identity: "English passes through directly.",
          cached:
            "OPUS-MT Hindi → English · exact transliterated input found in the translation cache.",
          live: "OPUS-MT Hindi → English · generated with two beams.",
          empty: "Empty transliteration. The original query was used.",
        } as Record<string, string>
      )[t.translation],
    ),
    <>
      {Object.entries(t.entities).map(([k, values]) => (
        <div className="stat between" key={k}>
          <span>{k}</span>
          <b>{values.join(", ") || "None found"}</b>
        </div>
      ))}
      <p>BM25 input with preserved terms</p>
      <blockquote>{v.bm25}</blockquote>
      <p>
        Original entities retained after normalization ·{" "}
        {t.features[6] ? pct(t.features[7]) : "no original entity detected"}
      </p>
    </>,
    <Views trace={t} read={read} docs={enh.docs} />,
    <>
      <p>Frozen 12 → 32 → 16 → 5 network · softmax output</p>
      <Weights trace={t} />
      <Features trace={t} />
    </>,
    <Explain trace={t} docs={enh.docs} read={read} />,
    <>
      {t.adaptive.hits.map((hit, j) => (
        <DocCard
          key={hit[0]}
          hit={hit}
          rank={j + 1}
          docs={enh.docs}
          gold={run.gold}
          read={read}
          compact
        />
      ))}
    </>,
  ];
  return (
    <>
      <LangTabs i={focus} set={setFocus} />
      <div className="pipeline panel">
        <div className="step-list">
          {steps.map((name, i) => (
            <button key={i} aria-pressed={s === i} onClick={() => setStep(i)}>
              <span>{i + 1}</span>
              {name}
            </button>
          ))}
        </div>
        <div className="step-content">
          <div className="between">
            <h2>{steps[s]}</h2>
            <span className="muted">{s + 1} / 10</span>
          </div>
          <div key={s + "-" + focus} className="step-trace">
            {parts[s]}
          </div>
          <div className="between">
            <button
              className="secondary"
              disabled={!s}
              onClick={() => setStep(s - 1)}
            >
              Previous
            </button>
            <button
              className="primary"
              onClick={() => (s === 9 ? compare() : setStep(s + 1))}
            >
              {s === 9 ? "Compare results" : "Next step"}
              <ArrowRight />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
