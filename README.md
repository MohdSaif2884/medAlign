# MedAlign-RAG

**Does the same medical question retrieve the same evidence in English, Hindi and Hinglish?**

MedAlign-RAG compares the top ten documents retrieved for five versions of a question. It measures both **consistency** across languages and **relevance** to the original question. Two searches can agree on the same ten documents and still miss every relevant one.

[Open the live demo](https://medalign-rag.vercel.app/) · [Run the research dashboard locally](#run-the-research-dashboard-locally) · [Inspect the archived results](site/data.js)

> This research prototype evaluates document retrieval. It does not evaluate generated medical answers or provide clinical advice.

## Try a live comparison

1. Open [MedAlign-RAG](https://medalign-rag.vercel.app/) and choose **Viva Demo Mode**. The first card shows the strongest measured overall improvement. **Load question** selects a full dev or test question with five distinct texts.
2. Select **Run Original Search**. Multilingual E5 searches each raw input independently against the same 3,633 English NFCorpus documents.
3. Select **Apply MedAlign-RAG**. The system builds query views and combines five ranked lists. **Before vs After** shows which documents moved and whether the live top-ten lists match the cached example.
4. Use **Next Best Example** to advance. In **Load example**, choose **Failure Cases** to inspect regressions or **All Benchmark Queries** to include unchanged results. Filter by **Dev + test** to exclude training examples.

### Can I enter my own question?

Yes. Fill in all five fields with the same intent. For example, try a question about coffee and sleep.

| Field | Example input |
| --- | --- |
| English | Does drinking coffee after lunch affect sleep? |
| Devanagari Hindi | क्या दोपहर के खाने के बाद कॉफी पीने से नींद पर असर पड़ता है? |
| Romanized Hindi | Kya dopahar ke khane ke baad coffee peene se neend par asar padta hai? |
| Hinglish | Lunch ke baad coffee peene se sleep par kya asar hota hai? |
| Noisy Hinglish | Lnch k bad cofee se slep pe kya asr hota h? |

Editing one field leaves the other four unchanged. A custom run shows document rankings, cross-language overlap and retrieval time. NDCG, Recall and MRR require verified relevance judgments, so these scores are available only for matching benchmark cases. Unrelated inputs can still return documents, but their overlap is hard to interpret.

## How the comparison works

**Script-Aware Adaptive Multi-View Retrieval (SAMR)** uses the known input-form label to construct each view. The five channels are BM25, character TF-IDF, MiniLM on the original text, multilingual E5 on the transliterated view and multilingual E5 on the English translation. A frozen neural gate uses 12 features to weight the channels for reciprocal rank fusion. Uniform fusion gives all five channels equal weight.

| Measure | What to look for |
| --- | --- |
| Consistency | Mean Jaccard overlap across all ten pairs of top-ten document sets. Repeated input texts can raise this score. |
| NDCG@10 | Whether more highly relevant documents appear near the top. |
| Recall@10 | The fraction of judged relevant documents found in the first ten results. |
| MRR@10 | The reciprocal rank of the first relevant hit, or zero if none appears in the top ten, averaged across queries. |
| Relevant documents | Distinct judged hits across the five top-ten lists, or within the selected language form. |
| Latency | Measured retrieval time per query. Cached timings exclude startup and network delays. Live timings vary. |

The example picker compares **original E5 with SAMR**. It ranks cases by gains in consistency and retrieval quality, then by the size of the consistency change within each priority. Language categories show quality for the indicated form. The overall cards average quality across all five forms. These are curated demonstrations. Use the full **Evaluation Dashboard** to assess aggregate performance.

## Archived research findings

The following comparisons use **uniform fusion** as the baseline. The development split informed model selection. The corrected external experiment used a previously inspected, sampled index.

| Comparison | Uniform NDCG@10 | SAMR NDCG@10 | Difference | Holm-adjusted p |
| --- | ---: | ---: | ---: | ---: |
| Development · 323 intents | 0.1309 | 0.1351 | +0.0042 | 0.0066 |
| External · 68 medical concepts, concept-weighted | 0.4056 | 0.4116 | +0.0060 | 0.5072 |

The external difference was not statistically significant. In the retrospective dev and test analysis, the largest observed fusion gain occurred in **195 generated queries with English terms appended in parentheses** (+0.0224 NDCG@10). The 170 inline code-mixed queries showed a decrease of 0.0070 (adjusted p = 0.0615). Appended English terms may make matching English documents easier. These findings do not establish a general improvement for naturally written Hinglish.

### Dataset and limits

| Stage | Intents | Query forms |
| --- | ---: | ---: |
| Construction audit, before deduplication | 1,247 | 6,235 |
| Training | 598 | 2,990 |
| Development | 323 | 1,615 |
| Retrospective test | 323 | 1,615 |
| **Total after excluding three overlapping intents** | **1,244** | **6,220** |

Generated variants inherit the English relevance judgments. Bilingual human review and independent confirmation remain incomplete. The system uses known query-form labels, and the experiment does not isolate the effect of script alone. Training examples are illustrative.

## Run the research dashboard locally

This repository contains the **static Research Explorer** and its saved aggregate measurements. The [live Vercel app](https://medalign-rag.vercel.app/) provides the separate inference service and Viva Demo Mode. The repository does not include the model weights, training pipeline, raw corpus, per-query records or unpublished manuscript.

With Git and Python 3 installed, run the following commands from a terminal.

```sh
git clone https://github.com/MohdSaif2884/medAlign.git
cd medAlign
python -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [the local dashboard](http://127.0.0.1:8000/). Choose **External benchmark**, **Development**, **Query artifacts**, **Candidate depth** or **Language breakdown**. Select **Export CSV** to download the current table. Press Ctrl+C in the terminal to stop the server.

| File | Purpose |
| --- | --- |
| [site/index.html](site/index.html) | Dashboard layout and research notes |
| [site/data.js](site/data.js) | Archived aggregate measurements |
| [site/app.js](site/app.js) | Charts, table navigation and CSV export |
| [site/style.css](site/style.css) | Responsive layout and visual styling |
| [render.yaml](render.yaml) | Render configuration for the static dashboard |
