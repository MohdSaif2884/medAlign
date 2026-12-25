"""Float32 CPU inference for the pinned E5, MiniLM and OPUS models."""
import gzip, json, math, os
from functools import lru_cache
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parent
ASSETS=ROOT/'assets'
WEIGHTS=ROOT/'weights'

@lru_cache(maxsize=3)
def weights(key):
    file=WEIGHTS/(key+'.safetensors')
    with file.open('rb') as f:
        n=int.from_bytes(f.read(8),'little')
        header=json.loads(f.read(n))
    raw=np.memmap(file,mode='r',dtype='u1',offset=n+8)
    return {k:raw[slice(*v['data_offsets'])].view('<f4').reshape(v['shape'])
            for k,v in header.items() if k!='__metadata__' and v['dtype']=='F32'}

def asset(name):
    with gzip.open(ASSETS/(name+'.gz'),'rb') as stream:
        return stream.read()

@lru_cache(maxsize=2)
def tokenizer(key):
    from tokenizers import Tokenizer
    tok=Tokenizer.from_str(asset(key+'_tokenizer.json').decode())
    tok.no_padding()
    tok.no_truncation()
    return tok

def affine(w,name,x):
    return x@w[name+'.weight'].T+w[name+'.bias']

def norm(w,name,x,eps=1e-5):
    z=x-x.mean(-1,keepdims=True)
    return z/np.sqrt((z*z).mean(-1,keepdims=True)+eps)*w[name+'.weight']+w[name+'.bias']

def softmax(x):
    x=np.exp(x-x.max(-1,keepdims=True))
    return x/x.sum(-1,keepdims=True)

def heads(x,h):
    return x.reshape(x.shape[0],h,-1).transpose(1,0,2)

def attention(q,k,v):
    scores=(q@k.transpose(0,2,1))*(1/math.sqrt(q.shape[-1]))
    return (softmax(scores)@v).transpose(1,0,2).reshape(q.shape[1],-1)

def gelu(x):
    # Abramowitz and Stegun 7.1.26 for erf(x / sqrt(2)).
    z=np.abs(x)*0.7071067811865476
    t=1/(1+.3275911*z)
    p=(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t
    return .5*x*(1+np.sign(x)*(1-p*np.exp(-z*z)))

def encode(key,text):
    w=weights(key)
    tok=tokenizer(key)
    seq=tok.encode(('query: ' if key=='me5_small' else '')+text.strip()).ids
    limit=512 if key=='me5_small' else 128
    ids=seq[:limit-1]+[seq[-1]] if len(seq)>limit else seq
    x=w['embeddings.word_embeddings.weight'][ids]+w['embeddings.token_type_embeddings.weight'][0]
    x=norm(w,'embeddings.LayerNorm',x+w['embeddings.position_embeddings.weight'][:len(ids)],1e-12)
    for i in range(12):
        p=f'encoder.layer.{i}.'
        q,k,v=(heads(affine(w,p+'attention.self.'+name,x),12) for name in ('query','key','value'))
        a=affine(w,p+'attention.output.dense',attention(q,k,v))
        x=norm(w,p+'attention.output.LayerNorm',x+a,1e-12)
        z=affine(w,p+'output.dense',gelu(affine(w,p+'intermediate.dense',x)))
        x=norm(w,p+'output.LayerNorm',x+z,1e-12)
    pooled=x.mean(0)
    return pooled/max(np.linalg.norm(pooled),1e-12)

@lru_cache(maxsize=1)
def opus_tokenizers():
    import sentencepiece as sp
    vocab=json.loads(asset('opus_vocab.json'))
    source=sp.SentencePieceProcessor(model_proto=asset('opus_source.spm'))
    target=sp.SentencePieceProcessor(model_proto=asset('opus_target.spm'))
    return source,target,vocab,{v:k for k,v in vocab.items()}

def keys(w,p,x):
    return tuple(heads(affine(w,p+'.'+k+'_proj',x),8) for k in ('k','v'))

def attend(w,p,x,kv):
    q=heads(affine(w,p+'.q_proj',x),8)
    out=affine(w,p+'.out_proj',attention(q,*kv))
    return norm(w,p+'_layer_norm',x+out)

def feedforward(w,p,x):
    h=affine(w,p+'.fc1',x)
    a=h/(1+np.exp(np.clip(-h,-70.,70.)))
    return norm(w,p+'.final_layer_norm',x+affine(w,p+'.fc2',a))

def translate(text):
    w=weights('opus')
    src,dst,vocab,reverse=opus_tokenizers()
    sentences=src.encode(text.strip(),out_type=str)[:127]
    ids=[vocab.get(t,vocab['<unk>']) for t in sentences]+[0]
    embeddings=w['model.shared.weight']
    x=embeddings[ids]*math.sqrt(512)+w['model.encoder.embed_positions.weight'][:len(ids)]
    for layer in range(6):
        name=f'model.encoder.layers.{layer}'
        p=name+'.self_attn'
        x=feedforward(w,name,attend(w,p,x,keys(w,p,x)))
    memory=[keys(w,f'model.decoder.layers.{i}.encoder_attn',x) for i in range(6)]
    beams=[(0.,[61126],[])]
    done=[]
    for step in range(128):
        candidates=[]
        for score,seq,past in beams:
            x=embeddings[[seq[-1]]]*math.sqrt(512)+w['model.decoder.embed_positions.weight'][step]
            cache=[]
            for layer in range(6):
                name=f'model.decoder.layers.{layer}'
                p=name+'.self_attn'
                kv=keys(w,p,x)
                if past:
                    kv=tuple(np.concatenate([a,b],axis=1) for a,b in zip(past[layer],kv))
                cache.append(kv)
                x=attend(w,p,x,kv)
                x=attend(w,name+'.encoder_attn',x,memory[layer])
                x=feedforward(w,name,x)
            logits=(x@embeddings.T+w['final_logits_bias']).reshape(-1)
            logits[61126]=-np.inf
            logits-=logits.max()
            logits-=np.log(np.exp(logits).sum())
            if step==127:
                logits.fill(-np.inf)
                logits[0]=0.
            for idx in np.argpartition(-logits,3)[:4]:
                candidates.append((score+float(logits[idx]),seq+[int(idx)],cache))
        beams=[]
        for rank,(score,seq,cache) in enumerate(sorted(candidates,key=lambda c:c[0],reverse=True)):
            if seq[-1]==0:
                if rank<2: done.append((score/(step+1),seq))
            elif len(beams)<2:
                beams.append((score,seq,cache))
        done=sorted(done,key=lambda c:c[0],reverse=True)[:2]
        if not beams or (len(done)==2 and done[-1][0]>=beams[0][0]/(step+1)): break
    seq=done[0][1] if done else beams[0][1]
    return dst.decode([reverse[i] for i in seq if i not in (0,61126,vocab['<unk>'])]).strip()
