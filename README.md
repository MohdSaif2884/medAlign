# MedAlign-RAG

Research dashboard for multilingual biomedical information retrieval. Visualizes archived corrected results; not live inference or clinical advice.

Run locally: `python -m http.server 8000 --directory site`.

Construction audit: 1,247 intents / 6,235 queries; after overlap exclusions: 1,244 intents / 6,220 queries. Corrected external concept-weighted NDCG@10: SAMR 0.4116 vs uniform fusion 0.4056 (Holm-adjusted p=0.5072). Human review and independent confirmation remain incomplete. Known variant routing was used; script effects were not isolated.

This public dashboard uses aggregate research measurements. Unpublished manuscripts, raw datasets and per-query records are not included. No new experiments were run for deployment.
