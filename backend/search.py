"""CPU retrieval using the published indexes and a frozen inference-only SAMR gate."""
from collections import Counter
from functools import lru_cache
from pathlib import Path
from time import perf_counter
import gzip, json, math, re
import numpy as np
from rank_bm25 import BM25Okapi
from research import (prepare_single_query_views, tokenize_lexical, extract_samr_features,
    reciprocal_rank_fusion, detect_script_profile, extract_medical_entities_and_modifiers,
    elapsed, uniform_fusion, DEPTH, C, MODELS)

ASSETS=Path(__file__).resolve().parent/'assets'

def read(name):
    with gzip.open(ASSETS/(name+'.json.gz'),'rt',encoding='utf-8') as f:
        return json.load(f)

def ngrams(sentence):
    for w in re.sub(r'\s\s+', ' ',sentence.lower()).split():
        word=' '+w+' '
        for n in range(3,6):
            for i in range(max(1,len(word)-n+1)):
                yield word[i:i+n]
            if n>=len(word): break

class SearchEngine:
    def __init__(self,documents):
        self.docs=documents
        self.ids=list(documents)
        self.mats={k:np.load(ASSETS/('docs_'+k+'.npy'),mmap_mode='r') for k in MODELS}
        self.vectors={k:np.load(ASSETS/(k+'.npy'),mmap_mode='r') for k in MODELS}
        self.position={k:{q:i for i,q in enumerate(read(k))} for k in MODELS}
        self.frag=read('counts')
        self.translation=read('translation')
        self.gate=dict(np.load(ASSETS/'gate.npz'))
        self.bm=None

    def top(self,scores,k=DEPTH):
        return [(self.ids[i],float(scores[i])) for i in np.argsort(-scores)[:k]]

    def dense(self,k,text,depth=DEPTH):
        n=self.position[k].get(text)
        if n is None:
            from models import encode
            v=encode(k,text)
        else:
            v=self.vectors[k][n]
        return self.top(self.mats[k]@v,depth)

    def tokenize(self,text):
        n=self.position['minilm'].get(text)
        if n is not None:
            return range(self.frag[n])
        from models import tokenizer
        return tokenizer('minilm').encode(text,add_special_tokens=False).ids

    def sparse(self,views):
        if self.bm is None:
            self.index={s:i for i,s in enumerate(read('vocab'))}
            self.chars=dict(np.load(ASSETS/'chars.npz'))
            self.bm=BM25Okapi([tokenize_lexical((d['title'].strip()+'. '+d['text'].strip()).strip('. ')) for d in self.docs.values()])
        lexical=self.top(self.bm.get_scores(tokenize_lexical(views['bm25'])))
        count=Counter(self.index[w] for w in ngrams(views['norm']) if w in self.index)
        c=self.chars
        pairs=[(i,(1+math.log(n))*c['idf'][i]) for i,n in sorted(count.items())]
        norm=math.sqrt(sum(x*x for i,x in pairs)) or 1.
        scores=np.zeros(len(self.ids))
        for i,x in pairs:
            start,end=c['indptr'][i:i+2]
            scores[c['indices'][start:end]]+=c['data'][start:end]*(x/norm)
        return [lexical,self.top(scores)]

    def weights(self,f):
        g=self.gate
        x=f.astype(np.float32)
        for layer in ('net.0','net.3','net.5'):
            x=g[layer+'.weight']@x+g[layer+'.bias']
            if layer!='net.5': x=np.maximum(x,0.)
        p=np.exp(x-x.max())
        return (p/p.sum()).tolist()

    def original(self,q):
        t=perf_counter()
        hits=self.dense('me5_small',q,10)
        return hits,elapsed(t)

    def enhanced(self,q,variant):
        t=perf_counter()
        v=prepare_single_query_views(q,variant,self.translation)
        key=v['xlit']
        if variant=='en_orig':
            source='identity'
        elif self.translation.get(key):
            source='cached'
        elif not key.strip():
            source='empty'
        else:
            from models import translate
            v=prepare_single_query_views(q,variant,{key:translate(key)})
            source='live'
        channels=self.sparse(v)+[self.dense('minilm',v['orig']),self.dense('me5_small',v['xlit']),self.dense('me5_small',v['trans'])]
        retrieved=perf_counter()
        features=extract_samr_features(v['orig'],v['norm'],channels,self)
        weights=self.weights(features)
        adaptive=reciprocal_rank_fusion(channels,weights=weights,c=C,top_k=10)
        ms=elapsed(t)
        t2=perf_counter()
        uniform=uniform_fusion(channels)
        return dict(views=v,translation=source,channels=channels,features=features.tolist(),weights=weights,
            profile=detect_script_profile(q),entities=extract_medical_entities_and_modifiers(v['norm']),
            adaptive=adaptive,uniform=uniform,ms=ms,uniform_ms=round((retrieved-t)*1000+elapsed(t2),3))
