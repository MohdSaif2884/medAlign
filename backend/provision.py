"""Pin each set of model weights to the bytes used in the local experiment."""
import hashlib
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
MODELS = {
 "me5_small": ("intfloat/multilingual-e5-small","614241f622f53c4eeff9890bdc4f31cfecc418b3","1a55775f53449dac10a2bcbc312469fac40b96d53198c407081a831f81c98477"),
 "minilm": ("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2","e8f8c211226b894fcb81acc59f3b34ba3efd5f42","eaa086f0ffee582aeb45b36e34cdd1fe2d6de2bef61f8a559a1bbc9bd955917b"),
 "opus": ("Helsinki-NLP/opus-mt-hi-en","338f1e1226738d9095c1e8b6f8931c46c0de85a4","f09b34ffd2a8d8046b1733f0796b390c2be907effe7c6a70ed162fae9aae68c1")
}
def download(key):
    repo, rev, expected=MODELS[key]
    dst=Path('weights')/(key+'.safetensors')
    dst.parent.mkdir(exist_ok=True)
    if dst.exists() and hashlib.file_digest(dst.open('rb'), 'sha256').hexdigest()==expected:
        return
    for i in range(3):
        try:
            url=f'https://huggingface.co/{repo}/resolve/{rev}/model.safetensors?download=true'
            h=hashlib.sha256()
            with urllib.request.urlopen(url,timeout=90) as src, dst.open('wb') as out:
                while chunk:=src.read(1024*1024):
                    out.write(chunk)
                    h.update(chunk)
            if h.hexdigest()!=expected:
                raise ValueError('Different weights for '+key)
            print(key,'verified',dst.stat().st_size,flush=True)
            return
        except Exception as e:
            print(key, type(e).__name__,getattr(e,'code',''),flush=True)
            if i==2: raise
            time.sleep(3+i*5)
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(download,MODELS))
