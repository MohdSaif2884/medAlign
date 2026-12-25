# MedAlign-RAG retrieval service

The [web interface](../web/) uses the hosted service by default. The [main setup instructions](../README.md#run-the-web-application) let you run the interface with Node.js alone.

## Request flow

- [api/index.py](api/index.py) accepts five query forms. The optional benchmark ID must match the supplied texts before the service attaches relevance judgments.
- [search.py](search.py) runs E5 on the original inputs. It also builds five ranked lists for each enhanced query and applies the frozen SAMR gate.
- [research.py](research.py) defines the query transformations, feature extraction, reciprocal rank fusion and retrieval metrics.
- [models.py](models.py) handles uncached inputs with E5, MiniLM and Hindi-to-English translation. [provision.py](provision.py) downloads the three pinned model files and verifies their checksums.

## Local inference

Running the API separately requires a matching research export. The repository excludes the corpus, relevance judgments, private caches, model weights and generated indexes. The model download alone cannot reconstruct the trained gate or the evaluation data.

Place the export under `backend/assets/`. The files below must come from the same run so that all document and query positions agree.

| Component | Files |
| --- | --- |
| Corpus and evaluation | `status.json`, `documents.json.gz`, `groups.json.gz`, `evaluation.json.gz` |
| Sparse index and gate | `chars.npz`, `vocab.json.gz`, `gate.npz` |
| Dense retrieval | For each of `me5_small` and `minilm`, supply `docs_<model>.npy`, `<model>.npy`, `<model>.json.gz` and `<model>_tokenizer.json.gz` |
| Token counts and translation | `counts.json.gz`, `translation.json.gz`, `opus_source.spm.gz`, `opus_target.spm.gz`, `opus_vocab.json.gz` |

With the export in place, use an activated Python 3.12 virtual environment and run these commands from `backend/`.

```sh
python -m pip install -r requirements.txt uvicorn
python provision.py
python -m uvicorn api.index:app --host 127.0.0.1 --port 8001
```

Check [the service status](http://127.0.0.1:8001/api/status). In a second terminal, set `MEDALIGN_LOCAL_API=1` before starting the [web interface](../web/). In PowerShell, use `$env:MEDALIGN_LOCAL_API = "1"`. This routes API requests to port 8001. The benchmark catalogue, paper and manuscript download still come from the published website.

## Deployment layout

[vercel.json](vercel.json) describes the existing deployment. Its working directory contains the Python service, the private `assets/` export and a prepared `public/` directory. The latter contains the contents of `web/dist/`, the matching `benchmarks.json`, `paper.pdf` and `manuscript.zip`. Deployment also requires support for the large model files.
