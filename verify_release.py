import hashlib,json
from pathlib import Path
p=Path(__file__).resolve().parent
release=json.loads((p/'WEBSITE_RELEASE.json').read_text())
assert set(release)=={str(f.relative_to(p)) for f in (p/'site').rglob('*') if f.is_file()}
for name,digest in release.items():assert hashlib.sha256((p/name).read_bytes()).hexdigest()==digest,name
seal=json.loads((p/'SCIENTIFIC_SEAL.json').read_text())['files']
for name,digest in seal.items():assert hashlib.sha256((p/name).read_bytes()).hexdigest()==digest,name
print(json.dumps({'state':'passed','runtime_files':len(release),'scientific_files':len(seal)}))
