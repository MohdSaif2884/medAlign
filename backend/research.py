from __future__ import annotations
import math, re, hashlib, random
from time import perf_counter
import numpy as np
from indic_transliteration import sanscript
from indic_transliteration.sanscript import transliterate

MEDICAL_ENTITY_LEXICON = {'cancer': 'कैंसर', 'diabetes': 'मधुमेह', 'heart disease': 'हृदय रोग', 'blood pressure': 'रक्तचाप', 'hypertension': 'उच्च रक्तचाप', 'cholesterol': 'कोलेस्ट्रॉल', 'inflammation': 'सूजन', 'alzheimer': 'अल्जाइमर', 'dementia': 'डिमेंशिया', 'stroke': 'स्ट्रोक', 'obesity': 'मोटापा', 'osteoporosis': 'ऑस्टियोपोरोसिस', 'arthritis': 'गठिया', 'asthma': 'दमा', 'depression': 'अवसाद', 'anxiety': 'चिंता', 'infection': 'संक्रमण', 'tumor': 'ट्यूमर', 'tumors': 'ट्यूमर', 'vitamin d': 'विटामिन डी', 'vitamin c': 'विटामिन सी', 'vitamin b12': 'विटामिन बी12', 'vitamin': 'विटामिन', 'protein': 'प्रोटीन', 'fiber': 'फाइबर', 'antioxidant': 'एंटीऑक्सीडेंट', 'antioxidants': 'एंटीऑक्सीडेंट', 'fat': 'वसा', 'sugar': 'चीनी', 'meat': 'मांस', 'milk': 'दूध', 'fish': 'मछली', 'broccoli': 'ब्रोकोली', 'turmeric': 'हल्दी', 'curcumin': 'कर्क्यूमिन', 'green tea': 'ग्रीन टी', 'coffee': 'कॉफी', 'garlic': 'लहसुन', 'statins': 'स्टैटिन', 'statin': 'स्टैटिन', 'aspirin': 'एस्पिरिन', 'antibiotics': 'एंटीबायोटिक्स', 'mercury': 'पारा', 'arsenic': 'आर्सेनिक', 'estrogen': 'एस्ट्रोजेन', 'insulin': 'इंसुलिन', 'kidney': 'गुर्दे', 'liver': 'जिगर', 'brain': 'मस्तिष्क', 'prostate': 'प्रोस्टेट', 'breast': 'स्तन', 'colon': 'कोलन', 'mortality': 'मृत्यु दर', 'diet': 'आहार', 'exercise': 'व्यायाम', 'smoking': 'धूम्रपान', 'alcohol': 'शराब', 'sleep': 'नींद', 'pain': 'दर्द', 'fever': 'बुखार', 'calcium': 'कैल्शियम', 'iron': 'आयरन', 'zinc': 'जिंक', 'soy': 'सोया', 'flaxseed': 'अलसी', 'berries': 'जामुन', 'nuts': 'मेवे', 'tea': 'चाय', 'chocolate': 'चॉकलेट', 'egg': 'अंडा', 'eggs': 'अंडे', 'cheese': 'पनीर', 'salt': 'नमक', 'sodium': 'सोडियम', 'potassium': 'पोटेशियम', 'magnesium': 'मैग्नीशियम', 'omega-3': 'ओमेगा-3', 'probiotics': 'प्रोबायोटिक्स', 'microbiome': 'माइक्रोबायोम', 'gluten': 'ग्लूटेन', 'autism': 'ऑटिज़्म', 'migraine': 'माइग्रेन', 'thyroid': 'थायराइड'}
CLINICAL_SUFFIXES = (
    "itis", "osis", "emia", "oma", "pathy", "ectomy", "plasty",
    "statin", "mycin", "cillin", "prazole", "formin", "ol", "ide",
    "ate", "ine", "ase", "gen", "cyte", "blast", "ia", "genic",
)

NEGATION_TOKENS = {
    "no", "not", "without", "never", "none", "neither", "nor", "lack",
    "nahi", "nahin", "na", "bina", "mat", "नहीं", "बिना", "ना",
}

STOPWORDS_EN = {
    "the", "a", "an", "and", "or", "of", "in", "on", "to", "for", "with", "by",
    "from", "at", "as", "is", "are", "was", "were", "be", "been", "being",
    "do", "does", "did", "can", "could", "should", "would", "what", "why",
    "how", "when", "where", "which", "who", "vs", "versus", "between", "about",
    "more", "less", "high", "low", "best", "good", "bad", "cause", "causes",
    "effect", "effects", "risk", "help", "prevent", "treatment", "reduce",
    "does", "eat", "eating", "food", "foods", "health", "healthy", "benefits",
}

ROMAN_HINDI_MARKERS = {
    "kya", "kyon", "kyu", "kaise", "kab", "kahan", "kaun", "ka", "ki", "ke",
    "ko", "se", "me", "mein", "par", "pe", "aur", "ya", "hai", "hain", "ho",
    "hota", "hoti", "hote", "tha", "thi", "the", "nahi", "nahin", "na", "bina",
    "liye", "karne", "khane", "peene", "sevan", "fayde", "nuksan", "nuksaan",
    "khatra", "khatre", "bimari", "beemari", "ilaj", "ilaaj", "dawai", "dava",
    "kam", "zyada", "jyada", "achha", "accha", "bura", "sabse", "bahut", "wala",
    "wali", "wale", "apne", "iske", "unke", "madad", "rokne", "bachne", "kami",
    "rog", "swasth", "shareer", "sharir", "pet", "dil", "dimag", "khoon",
}

def detect_script_profile(text: str) -> Dict[str, float]:
    """Compute character-level script ratios and token-level code-mixing profile."""
    if not text:
        return {
            "devanagari_char_ratio": 0.0,
            "latin_char_ratio": 0.0,
            "digit_char_ratio": 0.0,
            "roman_hindi_token_ratio": 0.0,
            "code_mixing_intensity": 0.0,
        }

    non_space = [c for c in text if not c.isspace()]
    total_chars = max(len(non_space), 1)
    deva_chars = sum(1 for c in non_space if 0x0900 <= ord(c) <= 0x097F)
    latin_chars = sum(1 for c in non_space if ("a" <= c.lower() <= "z"))
    digit_chars = sum(1 for c in non_space if c.isdigit())

    tokens = re.findall(r"[A-Za-z\u0900-\u097F0-9\-]+", text)
    n_tok = max(len(tokens), 1)
    deva_toks = sum(1 for t in tokens if any(0x0900 <= ord(c) <= 0x097F for c in t))
    roman_hi_toks = sum(1 for t in tokens if t.lower() in ROMAN_HINDI_MARKERS)
    en_or_other_latin = sum(
        1 for t in tokens
        if re.search(r"[a-zA-Z]", t) and t.lower() not in ROMAN_HINDI_MARKERS
    )

    # Code-mixing intensity: 2 * min(p_hi, p_en) in [0, 1], peaking at 50/50 mix
    p_hi = (deva_toks + roman_hi_toks) / n_tok
    p_en = en_or_other_latin / n_tok
    cmi = 2.0 * min(p_hi, p_en)

    return {
        "devanagari_char_ratio": float(deva_chars / total_chars),
        "latin_char_ratio": float(latin_chars / total_chars),
        "digit_char_ratio": float(digit_chars / total_chars),
        "roman_hindi_token_ratio": float(roman_hi_toks / n_tok),
        "code_mixing_intensity": float(min(1.0, cmi)),
    }

def extract_medical_entities_and_modifiers(text: str) -> Dict[str, List[str]]:
    """
    Identify medical entities, negations, and numerical quantities without oracle labels.
    """
    q_lower = text.lower()
    entities: List[str] = []

    for term in sorted(MEDICAL_ENTITY_LEXICON.keys(), key=len, reverse=True):
        if re.search(rf"\b{re.escape(term)}\b", q_lower):
            if term not in entities:
                entities.append(term)

    tokens = re.findall(r"[A-Za-z0-9\-]+", text)
    for tok in tokens:
        tl = tok.lower()
        if tl in STOPWORDS_EN or tl in ROMAN_HINDI_MARKERS or len(tl) < 3:
            continue
        is_clinical = (
            any(tl.endswith(suf) for suf in CLINICAL_SUFFIXES)
            or (tok.isupper() and len(tok) >= 2)
            or bool(re.search(r"[a-zA-Z]+\d+|\d+[a-zA-Z]+", tok))
        )
        if is_clinical and tl not in entities and not any(tl in e for e in entities):
            entities.append(tl)

    negations = [t.lower() for t in re.findall(r"[\w\u0900-\u097F]+", text) if t.lower() in NEGATION_TOKENS]
    quantities = re.findall(r"\b\d+(?:\.\d+)?\s*(?:mg|g|kg|ml|l|iu|mcg|%|yr|yrs|years?)?\b", text, flags=re.IGNORECASE)
    quantities = [q.strip() for q in quantities if q.strip()]

    return {
        "entities": entities,
        "negations": negations,
        "quantities": quantities,
    }

DOSAGE_UNIT_TOKENS = {
    "mg", "g", "kg", "ml", "l", "iu", "mcg", "ug", "mmol", "meq", "dl",
    "yr", "yrs", "year", "years", "day", "days", "week", "weeks",
    "month", "months", "dose", "doses", "tablet", "tablets",
    "capsule", "capsules", "daily", "twice", "once",
}

CLINICAL_MODIFIER_TOKENS = {
    "high", "low", "acute", "chronic", "severe", "mild", "moderate",
    "early", "late", "primary", "secondary", "positive", "negative",
    "fasting", "oral", "topical", "intravenous", "pediatric", "adult",
    "pregnant", "elderly", "risk", "prevent", "prevention", "treatment",
    "cause", "causes", "less", "more", "before", "after", "only",
}

def roman_hinglish_to_ascii_normalized(text: str) -> str:
    """
    Normalize noisy Romanized Hindi / Hinglish spellings into a canonical phonetic form
    while preserving medical entities, digits, and negations.
    """
    if not text:
        return ""
    s = text.lower().strip()
    # Compress 3+ repeated characters
    s = re.sub(r"(.)\1{2,}", r"\1\1", s)
    # Canonicalize common Romanized Hindi vowel/consonant variants on non-entity tokens
    ent_info = extract_medical_entities_and_modifiers(s)
    protected = {e.lower() for e in ent_info["entities"]}

    norm_tokens = []
    for tok in s.split():
        clean_tok = re.sub(r"[^\w\-]", "", tok)
        if clean_tok in protected or clean_tok in NEGATION_TOKENS or any(c.isdigit() for c in clean_tok):
            norm_tokens.append(tok)
        else:
            t = tok
            t = t.replace("aa", "a").replace("ee", "i").replace("oo", "u")
            t = re.sub(r"w(?=[aeiou])", "v", t)
            norm_tokens.append(t)
    return " ".join(norm_tokens)

def tokenize_lexical(text: str) -> List[str]:
    return re.findall(r"[a-zA-Z0-9\u0900-\u097F]+", text.lower())

def reciprocal_rank_fusion(
    ranked_lists: Sequence[Sequence[Tuple[str, float]]],
    weights: Optional[Sequence[float]] = None,
    c: float = 60.0,
    top_k: int = 20,
) -> List[Tuple[str, float]]:
    """
    Weighted Reciprocal Rank Fusion:
      S(d | q) = sum_i w_i(q) / (c + r_i(d))
    """
    if weights is None:
        weights = [1.0 / len(ranked_lists)] * len(ranked_lists)
    scores: Dict[str, float] = {}
    for w, rlist in zip(weights, ranked_lists):
        if w <= 0.0:
            continue
        for rank_idx, (doc_id, _) in enumerate(rlist, start=1):
            scores[doc_id] = scores.get(doc_id, 0.0) + (float(w) / (c + float(rank_idx)))
    return sorted(scores.items(), key=lambda x: -x[1])[:top_k]

def transliterate_roman_to_devanagari_view(text: str) -> str:
    """
    Convert Romanized Hindi tokens back into Devanagari script while preserving
    English medical entities, digits, and clinical acronyms.
    """
    norm = roman_hinglish_to_ascii_normalized(text)
    ent_info = extract_medical_entities_and_modifiers(norm)
    protected = {e.lower() for e in ent_info["entities"]}

    out_tokens = []
    for tok in norm.split():
        clean = re.sub(r"[^\w\-]", "", tok)
        if not clean:
            continue
        if clean in protected or any(c.isdigit() for c in clean):
            out_tokens.append(tok)
        elif clean in ROMAN_HINDI_MARKERS or not re.search(r"[a-z]", clean):
            # Convert natural Romanized Hindi token to Devanagari via ITRANS
            try:
                deva = transliterate(clean, sanscript.ITRANS, sanscript.DEVANAGARI)
                out_tokens.append(deva)
            except Exception:
                out_tokens.append(tok)
        else:
            # Heuristic: if token contains common English medical/Latin clusters, keep or transliterate
            if clean.endswith(("tion", "ment", "ness", "ing", "ed", "ly", "ity")):
                out_tokens.append(tok)
            else:
                try:
                    deva = transliterate(clean, sanscript.ITRANS, sanscript.DEVANAGARI)
                    out_tokens.append(deva)
                except Exception:
                    out_tokens.append(tok)
    return " ".join(out_tokens)

ROMAN_VARIANTS = ("hi_roman", "hinglish", "hinglish_noisy", "hinglish_translit")

def prepare_single_query_views(query_text: str, variant_type: str, hi_en_map: dict[str, str]) -> dict[str, str]:
    """Derive normalized, transliterated, translated, and BM25 views strictly from query_text alone."""
    qtxt = str(query_text).strip()
    vt = str(variant_type).strip()
    is_roman = vt in ROMAN_VARIANTS
    v_norm = roman_hinglish_to_ascii_normalized(qtxt) if is_roman else qtxt
    v_xlit = transliterate_roman_to_devanagari_view(qtxt) if is_roman else qtxt
    v_trans = qtxt if vt == "en_orig" else hi_en_map.get(v_xlit, qtxt)
    ents = extract_medical_entities_and_modifiers(v_norm)["entities"]
    bm25_q = f"{v_trans} {' '.join(ents)}".strip() if vt != "en_orig" else qtxt
    return {
        "orig": qtxt,
        "norm": v_norm,
        "xlit": v_xlit,
        "trans": v_trans,
        "bm25": bm25_q,
    }

def compute_token_fragmentation(text: str, tokenizer) -> float:
    """Subword tokens per whitespace word (excluding special tokens)."""
    words = [w for w in text.strip().split() if w]
    if not words:
        return 1.0
    subwords = tokenizer.tokenize(text)
    return float(len(subwords) / len(words))

def extract_samr_features(
    query_text: str,
    norm_text: str,
    channel_rankings: Sequence[Sequence[Tuple[str, float]]],
    minilm_tokenizer,
) -> np.ndarray:
    """
    Extract 12-dimensional query + retrieval-confidence feature vector x_q:
      [0] devanagari_char_ratio
      [1] latin_char_ratio
      [2] roman_hindi_token_ratio
      [3] code_mixing_intensity
      [4] token_fragmentation_norm (clipped / 5.0)
      [5] query_length_norm (words / 20.0)
      [6] entity_count_norm (entities / 5.0)
      [7] entity_preservation_rate
      [8] bm25_top1_top5_margin
      [9] me5_xlit_top1_top5_margin
      [10] me5_trans_top1_top5_margin
      [11] jaccard_xlit_vs_trans_top10
    """
    prof = detect_script_profile(query_text)
    frag = min(compute_token_fragmentation(query_text, minilm_tokenizer) / 5.0, 1.0)
    words = [w for w in query_text.strip().split() if w]
    qlen = min(len(words) / 20.0, 1.0)

    ent_info = extract_medical_entities_and_modifiers(query_text)
    ents = ent_info["entities"]
    ent_cnt = min(len(ents) / 5.0, 1.0)
    if ents:
        norm_low = norm_text.lower()
        ent_pres = sum(1 for e in ents if e.lower() in norm_low) / len(ents)
    else:
        ent_pres = 1.0

    def _margin(rlist: Sequence[Tuple[str, float]]) -> float:
        if len(rlist) < 2:
            return 0.0
        s1 = rlist[0][1]
        s5 = rlist[min(4, len(rlist) - 1)][1]
        denom = abs(s1) + 1e-6
        return float(max(0.0, min(1.0, (s1 - s5) / denom)))

    m_bm25 = _margin(channel_rankings[0])
    m_xlit = _margin(channel_rankings[3])
    m_trans = _margin(channel_rankings[4])

    set_xlit = {d for d, _ in channel_rankings[3][:10]}
    set_trans = {d for d, _ in channel_rankings[4][:10]}
    union = set_xlit | set_trans
    jacc = float(len(set_xlit & set_trans) / len(union)) if union else 0.0

    return np.array([
        prof["devanagari_char_ratio"],
        prof["latin_char_ratio"],
        prof["roman_hindi_token_ratio"],
        prof["code_mixing_intensity"],
        frag,
        qlen,
        ent_cnt,
        ent_pres,
        m_bm25,
        m_xlit,
        m_trans,
        jacc,
    ], dtype=np.float32)

def compute_graded_ndcg_at_k(
    retrieved_ids: Sequence[str],
    relevance_map: Dict[str, int],
    k: int,
) -> float:
    """
    Compute graded NDCG@K using standard exponential gain (2^rel - 1) / log2(rank + 1).
    """
    if not relevance_map or k <= 0:
        return 0.0

    dcg = 0.0
    seen: Set[str] = set()
    for idx, doc_id in enumerate(retrieved_ids[:k]):
        if doc_id in seen:
            continue
        seen.add(doc_id)
        rel = relevance_map.get(doc_id, 0)
        if rel > 0:
            dcg += ((2.0 ** rel) - 1.0) / math.log2(idx + 2)

    ideal_rels = sorted([r for r in relevance_map.values() if r > 0], reverse=True)[:k]
    idcg = 0.0
    for idx, rel in enumerate(ideal_rels):
        idcg += ((2.0 ** rel) - 1.0) / math.log2(idx + 2)

    return float(dcg / idcg) if idcg > 0.0 else 0.0

def compute_recall_at_k(retrieved_ids: Sequence[str], gold_ids: Set[str], k: int) -> float:
    """Proportion of relevant documents retrieved in top-K."""
    if not gold_ids or k <= 0:
        return 0.0
    hits = len(set(retrieved_ids[:k]).intersection(gold_ids))
    return float(hits / len(gold_ids))

def compute_hit_rate_at_k(retrieved_ids: Sequence[str], gold_ids: Set[str], k: int) -> float:
    """Binary indicator: 1.0 if at least one relevant document appears in top-K, else 0.0."""
    if not gold_ids or k <= 0:
        return 0.0
    return 1.0 if len(set(retrieved_ids[:k]).intersection(gold_ids)) > 0 else 0.0

def compute_precision_at_k(retrieved_ids: Sequence[str], gold_ids: Set[str], k: int) -> float:
    """Proportion of top-K retrieved documents that are relevant."""
    if k <= 0:
        return 0.0
    hits = len(set(retrieved_ids[:k]).intersection(gold_ids))
    return float(hits / k)

def compute_mrr_at_k(retrieved_ids: Sequence[str], gold_ids: Set[str], k: int) -> float:
    """Reciprocal rank of the first relevant document within top-K."""
    if not gold_ids or k <= 0:
        return 0.0
    for idx, doc_id in enumerate(retrieved_ids[:k]):
        if doc_id in gold_ids:
            return float(1.0 / (idx + 1))
    return 0.0

def compute_average_precision(retrieved_ids: Sequence[str], gold_ids: Set[str]) -> float:
    """Average Precision (AP) over the full retrieved ranking."""
    if not gold_ids:
        return 0.0
    hits = 0
    sum_prec = 0.0
    seen: Set[str] = set()
    for idx, doc_id in enumerate(retrieved_ids):
        if doc_id in seen:
            continue
        seen.add(doc_id)
        if doc_id in gold_ids:
            hits += 1
            sum_prec += hits / (idx + 1)
    return float(sum_prec / len(gold_ids))

def compute_jaccard_at_k(list_a: Sequence[str], list_b: Sequence[str], k: int) -> float:
    """Top-K Jaccard set overlap between two ranked document lists."""
    set_a = set(list_a[:k])
    set_b = set(list_b[:k])
    if not set_a and not set_b:
        return 1.0
    union = set_a.union(set_b)
    return float(len(set_a.intersection(set_b)) / len(union)) if union else 0.0

def evaluate_single_query(
    retrieved_ids: Sequence[str],
    relevance_map: Dict[str, int],
    k_values: Sequence[int] = (1, 3, 5, 10, 20),
) -> Dict[str, float]:
    """Compute all IR metrics for a single ranked list against graded relevance judgments."""
    gold_ids = {doc_id for doc_id, rel in relevance_map.items() if rel > 0}
    metrics: Dict[str, float] = {}
    for k in k_values:
        metrics[f"recall@{k}"] = compute_recall_at_k(retrieved_ids, gold_ids, k)
        metrics[f"hit_rate@{k}"] = compute_hit_rate_at_k(retrieved_ids, gold_ids, k)
        metrics[f"precision@{k}"] = compute_precision_at_k(retrieved_ids, gold_ids, k)
        metrics[f"mrr@{k}"] = compute_mrr_at_k(retrieved_ids, gold_ids, k)
        metrics[f"ndcg@{k}"] = compute_graded_ndcg_at_k(retrieved_ids, relevance_map, k)
    metrics["map"] = compute_average_precision(retrieved_ids, gold_ids)
    return metrics

TYPES = ["en_orig", "hi_deva", "hi_roman", "hinglish", "hinglish_noisy"]
MODELS = {
    "me5_small": "intfloat/multilingual-e5-small",
    "minilm": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
}
OPUS = "Helsinki-NLP/opus-mt-hi-en"
KEYS = ["bm25", "norm", "orig", "xlit", "trans"]
DEPTH = 30
C = 60
# Match the published evaluation's float32 uniform ablation, including ties.
UNIFORM = np.full(len(KEYS), 1.0 / len(KEYS), dtype=np.float32).tolist()


def uniform_fusion(channels):
    return reciprocal_rank_fusion(channels, weights=UNIFORM, c=C, top_k=10)


def elapsed(start):
    return round((perf_counter() - start) * 1000, 3)


def metrics(ranking, gold):
    if not gold:
        return None
    ids = [doc for doc, _ in ranking[:10]]
    result = evaluate_single_query(ids, gold, k_values=(10,))
    return {
        "ndcg": result["ndcg@10"],
        "recall": result["recall@10"],
        "mrr": result["mrr@10"],
        "first": next((i for i, d in enumerate(ids, 1) if d in gold), None),
    }


def score_result(hits, gold, ms):
    return {"hits": hits[:10], "ms": ms, "metrics": metrics(hits, gold)}
