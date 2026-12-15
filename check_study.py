"""Independent scalar rounding, high-precision references and witness checks."""
import json
import math
from pathlib import Path
import struct
import sys

import mpmath as mp
import numpy as np

ROOT = Path(__file__).resolve().parent
mp.mp.dps = 80
SAMPLES = {0,1,49,50,63,64,65,255,256,257,749,750,2048,8192}


def rounded(x, fmt):
    return struct.unpack(fmt, struct.pack(fmt, x))[0]


def scalar_trace(theta, fmt, method, length):
    if method == 'direct32':
        fmt = 'f'
    r = lambda x: rounded(x, fmt)
    c,s = r(math.cos(theta)),r(math.sin(theta))
    x,y = 1.0,0.0
    refresh = {'refresh64':64,'refresh256':256}.get(method)
    yield x,y
    for m in range(1,length+1):
        if method.startswith('direct') or (refresh and m%refresh==0):
            x,y = r(math.cos(m*theta)), r(math.sin(m*theta))
        else:
            x,y = r(r(c*x)-r(s*y)),r(r(s*x)+r(c*y))
            if method=='normalize_each_step':
                h=math.hypot(x,y)
                x,y=r(x/h),r(y/h)
        yield x,y


def main():
    folder = ROOT/(sys.argv[1] if len(sys.argv)>1 else 'first-run')
    result=json.loads((folder/'results.json').read_text())
    spec=json.loads((ROOT/'PROTOCOL.json').read_text())
    scalar_samples=0
    extrema=0
    high_precision=[]
    for row in result['settings']:
        data=np.load(folder/(row['id']+'.npz'))
        a,theta=data['states'],data['theta']
        for j in [0,1,len(theta)-1]:
            for m,(x,y) in enumerate(scalar_trace(float(theta[j]), 'e' if row['precision']=='binary16' else 'f',row['method'],spec['positions'])):
                if m in SAMPLES:
                    assert x==float(a[m,j,0]) and y==float(a[m,j,1]),(row['id'],m,j,x,y,a[m,j])
                    scalar_samples+=1
        z=a[:,:,0].astype(float)+1j*a[:,:,1].astype(float)
        for rec in row['gaps']:
            g=rec['gap']
            # Independent polar expansion instead of the runner's complex product.
            x,y=a[:,:,0].astype(float),a[:,:,1].astype(float)
            re=x[:-g]*x[g:]+y[:-g]*y[g:]-np.cos(g*theta)
            im=x[:-g]*y[g:]-y[:-g]*x[g:]-np.sin(g*theta)
            e=np.hypot(re,im)
            assert math.isclose(float(e.max()),rec['maximum'],rel_tol=2e-12,abs_tol=2e-12)
            assert math.isclose(float(e.mean()),rec['mean'],rel_tol=2e-12,abs_tol=2e-12)
            interval={'refresh64':64,'refresh256':256}.get(row['method'])
            if interval:
                ms=np.arange(e.shape[0]); crosses=ms//interval!=(ms+g)//interval
                for label,mask in [('same_block',~crosses),('cross_boundary',crosses)]:
                    part=e[mask]; expected=rec[label]
                    assert int(part.size)==expected['pairs']
                    if part.size:
                        assert math.isclose(float(part.max()),expected['maximum'],rel_tol=2e-12,abs_tol=2e-12)
                        assert math.isclose(float(part.mean()),expected['mean'],rel_tol=2e-12,abs_tol=2e-12)
                    else:
                        assert expected['maximum'] is None and expected['mean'] is None
            m,n,j=rec['m'],rec['n'],rec['frequency']
            zm=mp.mpc(float(a[m,j,0]),float(a[m,j,1]));zn=mp.mpc(float(a[n,j,0]),float(a[n,j,1]))
            target=mp.exp(mp.j*g*mp.mpf(float(theta[j])))
            d=mp.conj(zm)*zn-target
            exact=float(abs(d))
            assert math.isclose(exact,rec['maximum'],rel_tol=2e-11,abs_tol=2e-11)
            k=rec['k'];assert math.isclose(math.hypot(*k),1,abs_tol=2e-12)
            witness=float(mp.re(d))*k[0]-float(mp.im(d))*k[1]
            assert math.isclose(witness,exact,rel_tol=2e-11,abs_tol=2e-11)
            mathematical_theta=mp.power(10000,-mp.mpf(2)*j/row['width'])
            target_gap=float(abs(mp.exp(mp.j*g*mathematical_theta)-target))
            high_precision.append({'setting':row['id'],'gap':g,'error80':exact,'mathematical_theta_reference_difference':target_gap})
            extrema+=1
        assert np.isfinite(a).all()
    for primary in result['primary']:
        rows=[r for r in result['settings'] if r['width']==primary['width'] and r['precision']==primary['precision']]
        get=lambda name:next(g['maximum'] for r in rows if r['method']==name for g in r['gaps'] if g['gap']==750)
        assert primary['normalized_minus_recurrence']==get('normalize_each_step')-get('recurrence')
    receipt={'state':'passed','settings':len(result['settings']),'extrema_checked':extrema,'scalar_state_samples':scalar_samples,'mpmath_decimal_digits':80,'high_precision':high_precision,'scope':'All saved error maxima/means reconstructed; fixed scalar samples and highprecision witnesses, not model/hardware validation.'}
    (folder/'independent-validation.json').write_text(json.dumps(receipt,indent=2)+'\n')
    print(json.dumps({k:v for k,v in receipt.items() if k!='high_precision'}))


if __name__=='__main__':
    main()
