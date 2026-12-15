"""Reconstruct saved numerical arrays from the exact website projection."""
import gzip
import json
from pathlib import Path
import shutil
import sys

import numpy as np

root=Path(__file__).resolve().parent
out=root/(sys.argv[1] if len(sys.argv)>1 else 'ci-saved')
out.mkdir(exist_ok=False)
data=json.loads((root/'site/study.json').read_text())
for row in data['settings']:
    pieces=[]
    for part in row['traces']:
        raw=gzip.decompress((root/'site'/part['file']).read_bytes())
        pieces.append(np.frombuffer(raw,dtype='<f4').reshape(part['shape']))
    target=np.float16 if row['precision']=='binary16' and row['method']!='direct32' else np.float32
    states=np.concatenate(pieces,axis=1).astype(target)
    np.savez_compressed(out/f"{row['id']}.npz",theta=np.asarray(row['theta']),states=states)
shutil.copy2(root/'first-run/results.json',out/'results.json')
print(json.dumps({'state':'reconstructed','arrays':36,'from':'Published exact float32 projection; original binary16 values exactly representable.'}))
