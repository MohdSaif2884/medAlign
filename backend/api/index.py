"""Stateless Vercel search routes. Relevance labels enter only during scoring."""
import gzip, json, os, threading
# The original experiment ran NumPy 2.2.3 on AVX2. Match its sorting
# implementation when several documents have exactly the same score.
os.environ.update(
    NPY_DISABLE_CPU_FEATURES='AVX512F,AVX512_SKX,AVX512_CLX,AVX512_ICL,AVX512_CNL',
    OPENBLAS_CORETYPE='Haswell',
    OPENBLAS_NUM_THREADS='1', OMP_NUM_THREADS='1', TOKENIZERS_PARALLELISM='false',
)
from functools import lru_cache
from pathlib import Path
from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field

app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
assets=Path(__file__).resolve().parent.parent/'assets'
lock=threading.Lock()
state=json.loads((assets/'status.json').read_bytes())

@lru_cache(maxsize=4)
def data(name):
    with gzip.open(assets/(name+'.json.gz'),'rt',encoding='utf-8') as f:
        return json.load(f)

@app.middleware('http')
async def no_store(req,call_next):
    response=await call_next(req)
    response.headers['Cache-Control']='no-store'
    return response

@app.get('/api/status')
def status():
    return state

@app.get('/api/evaluation')
def evaluation():
    return data('evaluation')

@app.get('/api/doc/{doc_id}')
def document(doc_id: str):
    d=data('documents').get(doc_id)
    if d is None: raise HTTPException(404,'Unknown NFCorpus ID')
    return d

def preview(key):
    d=document(key)
    return dict(id=key,title=d['title'],snippet=d['text'][:215]+('…' if len(d['text'])>215 else ''))

@app.get('/api/browse')
def browse(kind:str='documents',q:str=Query('',max_length=180),page:int=Query(0,ge=0,le=10000),split:str='all'):
    term=q.casefold().strip()
    if kind=='documents':
        found=[k for k,d in data('documents').items() if not term or term in k.casefold() or term in d['title'].casefold() or term in d['text'].casefold()]
        items=[preview(k) for k in found[page*12:page*12+12]]
    else:
        found=[g for g in data('groups').values() if not g['excluded'] and (split=='all' or split==g['split']) and (not term or term in g['id'].casefold() or any(term in t.casefold() for t in g['queries']))]
        items=[{k:g[k] for k in ('id','split','queries')} for g in found[page*12:page*12+12]]
    return dict(items=items,count=len(found))

class Search(BaseModel):
    queries:list[str]=Field(min_length=5,max_length=5)
    case:str|None=Field(default=None,max_length=120)

def validate(search):
    if any(not q.strip() or len(q)>400 for q in search.queries):
        raise HTTPException(422,'Enter 1–400 characters in each query field.')
    if search.case is None: return None
    group=data('groups').get(search.case)
    if not group or group['excluded'] or search.queries!=group['queries']:
        raise HTTPException(422,'These fields differ from the benchmark. Run them as custom queries.')
    return group['gold']

@lru_cache(maxsize=1)
def engine():
    from search import SearchEngine
    return SearchEngine(data('documents'))

@app.post('/api/original')
def original(search:Search):
    gold=validate(search)
    with lock:
        e=engine()
        from research import score_result
        rows=[]
        for q in search.queries:
            hits,ms=e.original(q)
            rows.append(score_result(hits,gold,ms))
    return dict(rows=rows,gold=gold,docs={k:preview(k) for r in rows for k,_ in r['hits']})

@app.post('/api/apply')
def apply(search:Search):
    gold=validate(search)
    with lock:
        e=engine()
        from research import score_result,TYPES
        rows=[]
        for q,v in zip(search.queries,TYPES):
            row=e.enhanced(q,v)
            for kind,t in [('adaptive','ms'),('uniform','uniform_ms')]:
                row[kind]=score_result(row[kind],gold,row.pop(t))
            rows.append(row)
    return dict(rows=rows,docs={k:preview(k) for r in rows for ch in r['channels'] for k,_ in ch})
