import json
from pathlib import Path
import sys

import numpy as np

root=Path(__file__).resolve().parent
saved=root/(sys.argv[1] if len(sys.argv)>1 else 'ci-saved')
fresh=root/(sys.argv[2] if len(sys.argv)>2 else 'ci-fresh')
a=json.loads((saved/'results.json').read_text());b=json.loads((fresh/'results.json').read_text())
assert a['protocol_sha256']==b['protocol_sha256']
equal_arrays=0;different_values=0;maximum_difference=0
for x,y in zip(a['settings'],b['settings']):
    assert x['id']==y['id']
    with np.load(saved/(x['id']+'.npz')) as sx,np.load(fresh/(y['id']+'.npz')) as sy:
        equal_arrays+=int(np.array_equal(sx['states'],sy['states']))
        different_values+=int(np.count_nonzero(sx['states']!=sy['states']))
    for gx,gy in zip(x['gaps'],y['gaps']):
        assert gx['gap']==gy['gap'] and gx['pairs']==gy['pairs']
        maximum_difference=max(maximum_difference,abs(gx['maximum']-gy['maximum']))
primary_difference=max(abs(x['normalized_minus_recurrence']-y['normalized_minus_recurrence']) for x,y in zip(a['primary'],b['primary']))
receipt={'state':'passed' if maximum_difference<=2e-11 and primary_difference<=2e-11 else 'requires_disclosure_before_release','equal_state_arrays':equal_arrays,'total_state_arrays':36,'different_saved_scalar_values':different_values,'maximum_extremum_difference':maximum_difference,'maximum_primary_delta_difference':primary_difference,'fresh_primary':b['primary'],'scope':'Finite comparison with independently validated fresh execution; raw platform differences retained, not silently rewritten.'}
(fresh/'comparison.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(receipt))
if receipt['state']!='passed':raise SystemExit(1)
