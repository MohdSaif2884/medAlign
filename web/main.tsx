import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Boxes,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CirclePlay,
  Database,
  FileText,
  GitCompareArrows,
  Languages,
  Layers3,
  LockKeyhole,
  Maximize,
  Menu,
  Minimize,
  PanelLeft,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { Baseline, Compare, Pipeline } from "./Retrieval";
import { Algorithm, Dataset, Evaluation, Paper } from "./Explore";
import { Viva, NextExample, ReplayCheck } from "./Viva";
import {
  type Health,
  type Case,
  type Original,
  type Enhanced,
  type Summary,
  type Pick,
  defaultQuery,
  languages,
  Lang,
  Loading,
  Modal,
  DocumentModal,
  request,
} from "./shared";
import "./style.css";

const nav = [
  "Live Search",
  "Research Pipeline",
  "Before vs After",
  "Algorithm Explorer",
  "Evaluation Dashboard",
  "Dataset Explorer",
  "Research Paper",
  "Viva Demo Mode",
];
const icons = [
  Search,
  Workflow,
  GitCompareArrows,
  BrainCircuit,
  BarChart3,
  Database,
  FileText,
  CirclePlay,
];
const descriptions = [
  "Enter the same question in all five fields. Each form is searched independently.",
  "Follow one input from its original text to the final ranked documents.",
  "Compare the same query across retrieval methods.",
  "Explore the channels, training configuration and fusion rule.",
  "Compare three methods across the complete evaluation splits.",
  "Explore NFCorpus documents and the five query forms for each intent.",
  "Read the study behind this retrieval experiment.",
  "Curated demonstration cases · Original multilingual E5 vs MedAlign-RAG (SAMR)",
];
function ModelCard({ status }: { status: Health }) {
  const details: [LucideIcon, string, string][] = [
    [Boxes, "Model", "multilingual-e5-small"],
    [Database, "Corpus", "NFCorpus"],
    [
      FileText,
      "Documents",
      status.docs
        ? status.docs.toLocaleString("en-US") + " English"
        : "Loading…",
    ],
    [Activity, "Scoring", "Cosine similarity"],
    [Layers3, "Results", "Top 10 per query"],
  ];
  return (
    <aside className="panel model">
      <div className="visual" aria-hidden="true">
        <div className="gridlines" />
        <div className="orbit o1" />
        <div className="orbit o2" />
        <div className="orbit o3" />
        <div className="papers">
          {[0, 1, 2].map((i) => (
            <div key={i} className={"sheet sheet" + i}>
              {i === 2 && (
                <div className="paper-lines">
                  <div className="plus">+</div>
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="lens">
          <Search />
        </div>
        <i className="dot dot1" />
        <i className="dot dot2" />
        <i className="dot dot3" />
      </div>
      <div className="model-body">
        <h2>Original retrieval</h2>
        <p>
          Each raw query is searched independently, with no translation or
          correction.
        </p>
        <dl>
          {details.map(([Icon, label, value]) => (
            <div key={label}>
              <dt>
                <Icon />
                {label}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </aside>
  );
}
function App() {
  const [status, setStatus] = useState<Health>({
    ready: false,
    phase: "Connecting to the search engine",
  } as Health);
  const [summary, setSummary] = useState<Summary>();
  const [summaryError, setSummaryError] = useState("");
  const [page, setPage] = useState(0);
  const [queries, setQueries] = useState([...defaultQuery]);
  const [selected, setSelected] = useState<Case>();
  const [base, setBase] = useState<Original>();
  const [enh, setEnh] = useState<Enhanced>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [focus, setFocus] = useState(0);
  const [doc, setDoc] = useState("");
  const [dialog, setDialog] = useState("");
  const [folded, setFolded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [full, setFull] = useState(false);
  const [editing, setEditing] = useState(true);
  const [retry, setRetry] = useState(0);
  const requestNo = useRef(0);
  const originRef = useRef<HTMLDivElement>(null);
  const ready = status.ready;
  useEffect(() => {
    const controller = new AbortController();
    setSummaryError("");
    fetch("/benchmarks.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error("Could not load the benchmark catalogue.");
        return r.json() as Promise<Summary>;
      })
      .then((info) => {
        if (!info.examples.length || !info.lists.best.length)
          throw new Error("Incomplete benchmark catalogue.");
        if (!controller.signal.aborted) setSummary(info);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setSummaryError(e.message);
      });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    let done = false;
    let timer: number;
    async function poll() {
      try {
        const next = await request<Health>("status");
        if (done) return;
        setStatus(next);
        if (next.ready) return;
        if (next.error) return;
      } catch (e) {
        if (done) return;
        setStatus((prev) =>
          prev.ready
            ? prev
            : { ...prev, phase: "Connecting to the search engine" },
        );
      }
      timer = window.setTimeout(poll, 1800);
    }
    poll();
    function fullscreen() {
      setFull(!!document.fullscreenElement);
      setFolded(false);
      setMenu(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setMenu(false);
    }
    document.addEventListener("fullscreenchange", fullscreen);
    document.addEventListener("keydown", escape);
    return () => {
      done = true;
      clearTimeout(timer);
      document.removeEventListener("fullscreenchange", fullscreen);
      document.removeEventListener("keydown", escape);
    };
  }, [retry]);
  function go(to: number) {
    setPage(to);
    setMenu(false);
    setDialog("");
    setError("");
    window.scrollTo(0, 0);
  }
  function clear() {
    requestNo.current++;
    setBusy("");
    setBase(undefined);
    setEnh(undefined);
    setError("");
    setEditing(true);
  }
  function reset() {
    clear();
    setSelected(undefined);
    setQueries([...defaultQuery]);
    setFocus(0);
    go(0);
  }
  function load(item: Case) {
    clear();
    setSelected(item);
    setQueries([...item.queries]);
    setFocus("focus" in item ? (item as Pick).focus : 0);
    go(0);
  }
  async function execute(phase: "original" | "enhance") {
    if (busy) return;
    const id = ++requestNo.current;
    setBusy(phase);
    setError("");
    try {
      if (phase === "original") {
        const data = await request<Original>("original", {
          queries,
          case: selected?.id,
        });
        if (id !== requestNo.current) return;
        setBase(data);
        setEnh(undefined);
        setEditing(false);
        go(0);
        requestAnimationFrame(() =>
          originRef.current?.scrollIntoView({ block: "start" }),
        );
      } else if (base) {
        const data = await request<Enhanced>("apply", { queries, case: selected?.id });
        if (id !== requestNo.current) return;
        setEnh(data);
        go(2);
      }
    } catch (e) {
      if (id === requestNo.current) setError((e as Error).message);
    } finally {
      if (id === requestNo.current) setBusy("");
    }
  }
  async function toggleScreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setError(
        "Full screen is unavailable in this browser. Use F11 for presentation mode.",
      );
    }
  }
  const currentStage = enh ? 2 : base ? 1 : 0;
  const guided =
    selected && "digest" in selected ? (selected as Pick) : undefined;
  const sameModel =
    !ready || !summary || status.checkpoint === summary.checkpoint;
  const common = { focus, setFocus, read: setDoc };
  const locked = [1, 2, 4].includes(page) && !enh;
  const renderContent = () => {
    if ((page === 7 || page === 4) && (summaryError || !sameModel))
      return (
        <div role="alert" className="notice warning">
          {summaryError ||
            "The benchmark catalogue and active checkpoint differ."}
          <button className="link" onClick={() => setRetry(retry + 1)}>
            Retry
          </button>
        </div>
      );
    if (page === 7)
      return summary ? (
        <Viva summary={summary} load={load} />
      ) : (
        <Loading label="Opening verified examples…" />
      );
    if (locked)
      return (
        <section className="panel locked">
          <LockKeyhole />
          <h2>
            {base
              ? "Apply MedAlign-RAG to continue"
              : "Start with the original search"}
          </h2>
          <p>
            {base
              ? "The five raw searches are complete. Run the frozen gate to unlock the pipeline and comparisons."
              : "Run the raw queries first, then apply MedAlign-RAG to inspect its results."}
          </p>
          <button
            className="primary"
            onClick={() => (base ? execute("enhance") : go(0))}
          >
            {base ? "Apply MedAlign-RAG" : "Go to Live Search"}
            <ArrowRight />
          </button>
        </section>
      );
    if (page === 0)
      return (
        <>
          {base && !editing && (
            <div className="panel query-summary between wrap">
              <div>
                <h3>{queries[0]}</h3>
                <span className="muted">
                  {selected ? selected.id : "Custom inputs"} · 5 forms
                </span>
              </div>
              <button className="secondary" onClick={() => setEditing(true)}>
                <SlidersHorizontal />
                Edit queries
              </button>
            </div>
          )}
          {editing && (
            <div className="workspace">
              <form
                className="panel form"
                onSubmit={(e) => {
                  e.preventDefault();
                  execute("original");
                }}
              >
                <header className="between wrap">
                  <h2>
                    <Languages />
                    Query variants
                  </h2>
                  <button
                    className="secondary small"
                    type="button"
                    onClick={() => setDialog("examples")}
                    disabled={!summary || !sameModel}
                  >
                    <BookOpen />
                    Load example
                    <ChevronDown />
                  </button>
                </header>
                {selected && (
                  <div className="case-note">
                    <span>
                      {guided ? "Curated viva case" : "Benchmark"} ·{" "}
                      {selected.split} · {selected.id.split("_").pop()}
                    </span>
                    {guided && (
                      <b>
                        Focus on {languages[focus]}
                        {guided.split === "train" ? " · Training example" : ""}
                      </b>
                    )}
                  </div>
                )}
                {!selected && queries.some((q, i) => q !== defaultQuery[i]) && (
                  <div className="custom-hint" role="status">
                    Custom input · The other fields do not auto-translate. You
                    can compare overlap and time. Quality scores require
                    benchmark judgments.
                  </div>
                )}
                <div className="fields">
                  {queries.map((query, i) => (
                    <label className="query" key={i}>
                      <Lang i={i} />
                      <input
                        required
                        dir="auto"
                        aria-label={languages[i]}
                        maxLength={400}
                        lang={i === 1 ? "hi" : "en"}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={"Enter " + languages[i] + " query"}
                        value={query}
                        onChange={(e) => {
                          const next = queries.slice();
                          next[i] = e.target.value;
                          setQueries(next);
                          setSelected(undefined);
                          clear();
                        }}
                      />
                    </label>
                  ))}
                </div>
                <footer className="between wrap">
                  <button type="button" className="plain" onClick={reset}>
                    <RotateCcw />
                    Reset
                  </button>
                  <button
                    className="primary"
                    type="submit"
                    disabled={
                      !ready || !!busy || queries.some((x) => !x.trim())
                    }
                  >
                    <Search />
                    Run Original Search
                  </button>
                </footer>
              </form>
              <ModelCard status={status} />
            </div>
          )}
          {base && (
            <div ref={originRef}>
              <Baseline
                {...common}
                run={base}
                queries={queries}
                enhanced={!!enh}
                apply={() => (enh ? go(2) : execute("enhance"))}
              />
            </div>
          )}
        </>
      );
    if (!ready) return null;
    if (page === 1 && base && enh)
      return (
        <Pipeline run={base} enh={enh} {...common} compare={() => go(2)} />
      );
    if (page === 2 && base && enh)
      return (
        <Compare run={base} enh={enh} {...common} openPipeline={() => go(1)} />
      );
    if (page === 3)
      return <Algorithm status={status} trace={enh?.rows[focus]} />;
    if (page === 4 && summary)
      return <Evaluation summary={summary} status={status} />;
    if (page === 5) return <Dataset read={setDoc} load={load} />;
    if (page === 6) return <Paper />;
    return <Loading label="Opening the evaluation snapshot…" />;
  };
  return (
    <div
      className={
        "layout " +
        (folded ? "folded " : "") +
        (menu ? "menu-open " : "") +
        (full ? "present" : "")
      }
    >
      {menu && (
        <button
          className="scrim"
          aria-label="Close menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className="sidebar">
        <button className="brand" onClick={() => go(0)} title="Live Search">
          <span className="brandmark">
            <Activity />
          </span>
          <span>
            MedAlign<span>-RAG</span>
          </span>
        </button>
        <nav aria-label="Main navigation">
          {nav.map((name, i) => {
            const Icon = icons[i];
            return (
              <div key={name}>
                {[0, 3, 7].includes(i) && (
                  <div className="nav-section">
                    {i === 0
                      ? "Experiment"
                      : i === 3
                        ? "Research"
                        : "Presentation"}
                  </div>
                )}
                <button
                  title={name}
                  aria-label={name}
                  aria-current={i === page ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <Icon />
                  <span>{name}</span>
                  {i === 7 && <ChevronRight />}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="side-bottom">
          <button title="How to present" onClick={() => setDialog("guide")}>
            <CircleHelp />
            <span>How to present</span>
          </button>
          <div className="runtime">
            <span className={"led " + (ready ? "ready" : "")} />
            <div>
              <strong>
                {ready ? "Engine online" : "Starting engine"}
              </strong>
              <small>Vercel · CPU</small>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <button
            className="icon desktop-toggle"
            aria-label="Toggle sidebar"
            onClick={() => setFolded(!folded)}
          >
            <PanelLeft />
          </button>
          <button
            aria-label="Open menu"
            className="icon mobile-toggle"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <div className="path">
            <span>Research workspace</span>
            <ChevronRight />
            <strong>{nav[page]}</strong>
          </div>
          <div className="tools">
            {base && (
              <button className="plain" onClick={reset}>
                <RotateCcw />
                Reset
              </button>
            )}
            <button
              className="plain full"
              onClick={toggleScreen}
              aria-label={full ? "Exit full screen" : "Full screen"}
            >
              {full ? <Minimize /> : <Maximize />}
              <span>{full ? "Exit full screen" : "Full screen"}</span>
            </button>
          </div>
        </header>
        <div className="body" key={page}>
          <div className="heading between wrap">
            <div>
              <h1>{nav[page]}</h1>
              <p>{descriptions[page]}</p>
            </div>
            {guided && summary && [0, 1, 2].includes(page) && sameModel && (
              <NextExample summary={summary} current={guided} load={load} />
            )}
            {page === 0 && !guided && (
              <button className="demo-button" onClick={() => go(7)}>
                <CirclePlay />
                Viva Demo Mode
              </button>
            )}
            {page === 7 && (
              <button className="secondary" onClick={() => setDialog("guide")}>
                <BookOpen />
                5-minute guide
              </button>
            )}
          </div>
          {page <= 2 && (
            <div className="progress" aria-label="Experiment progress">
              {["Original search", "Apply MedAlign-RAG", "Compare results"].map(
                (text, i) => (
                  <button
                    key={i}
                    className={
                      i < currentStage
                        ? "done"
                        : i === currentStage
                          ? "now"
                          : ""
                    }
                    disabled={i > currentStage}
                    onClick={() =>
                      i === 1 && !enh ? execute("enhance") : go(i)
                    }
                  >
                    <i>{i < currentStage ? <Check /> : i + 1}</i>
                    <span>{text}</span>
                  </button>
                ),
              )}
            </div>
          )}
          {!ready && page !== 7 && (
            <div className="notice" role="status">
              {status.error || (
                <Loading label={status.phase + " · Vercel"} />
              )}
              {status.error && (
                <button className="link" onClick={() => setRetry(retry + 1)}>
                  Retry
                </button>
              )}
            </div>
          )}
          {error && (
            <div role="alert" className="notice warning">
              {error}
            </div>
          )}
          {page === 0 && (summaryError || !sameModel) && (
            <div className="notice warning" role="alert">
              {summaryError ||
                "Benchmark examples need a matching model checkpoint."}
              <button className="link" onClick={() => setRetry(retry + 1)}>
                Retry
              </button>
            </div>
          )}
          {page === 2 && guided && base && enh && (
            <ReplayCheck key={guided.id} example={guided} a={base} b={enh} />
          )}
          {renderContent()}
        </div>
      </main>
      {busy && (
        <Modal
          title={
            busy === "original"
              ? "Running original search"
              : "Applying MedAlign-RAG"
          }
          close={() => {
            requestNo.current++;
            setBusy("");
          }}
        >
          <Loading
            label={
              busy === "original"
                ? "Encoding five independent E5 queries…"
                : "Building views, retrieving candidates and predicting weights…"
            }
          />
          <p>
            {busy === "original"
              ? "All five inputs use the same English document index."
              : "New translations use OPUS-MT. The first search may take a moment."}
          </p>
        </Modal>
      )}
      {doc && <DocumentModal id={doc} close={() => setDoc("")} />}
      {dialog === "examples" && summary && (
        <Modal title="Load a benchmark example" close={() => setDialog("")}>
          <Viva summary={summary} load={load} compact />
          <button className="link viva-link" onClick={() => go(7)}>
            Browse all {summary.examples.length} viva cases <ArrowRight />
          </button>
        </Modal>
      )}
      {dialog === "guide" && (
        <Modal title="Five-minute viva guide" close={() => setDialog("")}>
          {[
            "Choose a question from Top Medical Queries. Check the split and compare the five texts. Generated variants inherit English relevance judgments. Training examples are illustrative.",
            "Run Original Search. Show the English hit, the focus variant’s first relevant rank and shared documents. Open one article.",
            "Apply MedAlign-RAG. Inspect the focus variant’s translation, five channels and neural weights in Research Pipeline.",
            "Compare with uniform fusion. Expand the rank explanation to show one document’s contributions. Distinguish overlap from judged relevance.",
            "Choose Failure Cases and inspect a decline. Use All Benchmark Queries to see the full ranking. End with a custom input, which has no verified relevance labels.",
          ].map((t, i) => (
            <div key={i} className="guide">
              <b>{i}:00</b>
              <p>{t}</p>
            </div>
          ))}
          <button className="primary" onClick={() => go(7)}>
            Open Viva Demo Mode
            <ArrowRight />
          </button>
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
