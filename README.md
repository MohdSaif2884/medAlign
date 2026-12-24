# MedAlign-RAG

**Cross-language consistency in biomedical document retrieval**

[Open the interactive research explorer](https://medalign-rag.vercel.app/) · [View the archived measurements](site/data.js) · [Run the dashboard locally](#run-the-dashboard-locally)

MedAlign-RAG investigates whether different language forms of the same medical question retrieve the same evidence. The study compares multilingual E5 and Script-Aware Adaptive Multi-View Retrieval (SAMR) over a shared collection of 3,633 English biomedical documents from NFCorpus.

## Selected medical queries

For each question below, SAMR improved cross-language consistency, NDCG@10, Recall@10 and MRR@10 over multilingual E5. The table shows **E5 → SAMR** for selected queries. The [aggregate results](#results) report a separate comparison with uniform fusion.

| Medical query from NFCorpus | Split | Consistency | NDCG@10 |
| --- | --- | ---: | ---: |
| Salt OK if Blood Pressure is OK? | Dev | 24.4% → 46.5% | 0.091 → 0.136 |
| Breast Cancer and Alcohol: How Much is Safe? | Dev | 29.6% → 43.8% | 0.400 → 0.437 |
| Are Dental X-Rays Safe? | Test | 10.0% → 12.3% | 0.227 → 0.367 |
| Does Cholesterol Size Matter? | Test | 16.2% → 17.8% | 0.068 → 0.253 |
| Do Dental X-Rays Cause Brain Tumors? | Dev | 10.5% → 11.9% | 0.155 → 0.299 |

Consistency measures how much the five result lists overlap. NDCG@10 measures how highly relevant documents rank, averaged across the five query forms. Two queries can retrieve nearly identical documents even when those documents do not address the question.

## Method

The five forms of each intent are English, Devanagari Hindi, Romanized Hindi, Hinglish and noisy Hinglish. The English query supplies the source relevance judgments. The generated forms inherit those judgments.

Multilingual E5 retrieves documents directly from each input. SAMR uses the known query-form label to construct multiple views of that input. It combines five retrieval channels.

| Channel | Query representation |
| --- | --- |
| BM25 | Lexical view with preserved medical terms |
| Character TF-IDF | Normalized character n-grams |
| Multilingual MiniLM | Original query |
| Multilingual E5 | Transliterated view |
| Multilingual E5 | English translation |

A frozen neural network uses 12 query and retrieval features to assign weights to the five channels. Weighted reciprocal rank fusion then combines their ranked lists. Uniform fusion assigns equal weights to the same channels, allowing a separate comparison of adaptive weighting.

## Dataset

The construction audit covered 1,247 intents and 6,235 query instances before deduplication. Excluding three overlapping intents removed 15 instances.

| Split | Intents | Query instances |
| --- | ---: | ---: |
| Training | 598 | 2,990 |
| Development | 323 | 1,615 |
| Retrospective test | 323 | 1,615 |
| **Total after deduplication** | **1,244** | **6,220** |

## Evaluation

Cross-language consistency is the mean Jaccard similarity of the top ten document sets across all ten pairs of query forms. For each pair, the score is the number of shared documents divided by the number of distinct documents in their union.

NDCG@10 measures the ranking of graded evidence. Recall@10 measures the share of judged relevant documents retrieved. MRR@10 measures how early the first relevant document appears. Retrieval latency is recorded in milliseconds.

## Results

The [archived measurements](site/data.js) compare frozen SAMR with uniform fusion. The development split informed model selection. The corrected external evaluation used a previously inspected, sampled candidate index and weighted each medical concept equally.

| Evaluation | Uniform NDCG@10 | SAMR NDCG@10 | Difference | Holm-adjusted p |
| --- | ---: | ---: | ---: | ---: |
| Development, 323 intents | 0.1309 | 0.1351 | +0.0042 | 0.0066 |
| External, 68 medical concepts | 0.4056 | 0.4116 | +0.0060 | 0.5072 |

The external difference was not statistically significant. The development result is exploratory because the same split was used for model selection.

The largest observed fusion gain occurred in **195 generated queries with English terms appended in parentheses** (+0.0224 NDCG@10). The 170 inline code-mixed queries showed a decrease of 0.0070 (adjusted p = 0.0615). Both subgroup comparisons pool development and retrospective test queries.

## Interpretation and limitations

- Appended English terms may make it easier to match English documents. Repeated query texts can also increase measured overlap.
- Bilingual human review remains incomplete. The generated variants may differ in meaning or naturalness from the English source.
- The experiment used known query-form labels and did not isolate the effect of script. Generalization to naturally written queries requires independent evaluation.
- The interactive website can retrieve evidence for custom inputs. Relevance scores require benchmark judgments. The study evaluates document retrieval and makes no claim about clinical answer accuracy.

## Run the dashboard locally

This repository contains the static Research Explorer, which visualizes archived aggregate results. The [interactive website](https://medalign-rag.vercel.app/) hosts the separate live retrieval service. Model weights, raw datasets, individual query records and unpublished manuscripts are outside this repository.

With Git and Python 3 installed, run the following commands.

```sh
git clone https://github.com/MohdSaif2884/medAlign.git
cd medAlign
python -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [the local dashboard](http://127.0.0.1:8000/) to explore **External benchmark**, **Development**, **Query artifacts**, **Candidate depth** and **Language breakdown**. **Export CSV** downloads the active table. Press Ctrl+C in the terminal to stop the server.

| File | Purpose |
| --- | --- |
| [site/index.html](site/index.html) | Dashboard layout and study notes |
| [site/data.js](site/data.js) | Archived aggregate measurements |
| [site/app.js](site/app.js) | Charts, table navigation and CSV export |
| [site/style.css](site/style.css) | Responsive layout |
| [render.yaml](render.yaml) | Static dashboard deployment configuration |
