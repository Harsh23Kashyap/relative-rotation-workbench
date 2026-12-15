"""Explicit rounding study of a recurrence component, not a hardware simulator."""
import hashlib
import json
import math
from pathlib import Path
import platform
import sys

import numpy as np

ROOT = Path(__file__).resolve().parent


def states(width, precision, method, count):
    theta = 10000.0 ** (-2 * np.arange(width // 2, dtype=np.float64) / width)
    dtype = np.float16 if precision == 'binary16' else np.float32
    if method == 'direct32':
        dtype = np.float32
    out = np.empty((count + 1, width // 2, 2), dtype=dtype)
    out[0, :, 0], out[0, :, 1] = 1, 0
    c, s = np.cos(theta).astype(dtype), np.sin(theta).astype(dtype)
    refresh = {'refresh64': 64, 'refresh256': 256}.get(method)
    for m in range(1, count + 1):
        if method.startswith('direct') or (refresh and m % refresh == 0):
            out[m, :, 0] = np.cos(m * theta).astype(dtype)
            out[m, :, 1] = np.sin(m * theta).astype(dtype)
            continue
        x, y = out[m - 1, :, 0], out[m - 1, :, 1]
        cx = np.multiply(c, x, dtype=dtype)
        sy = np.multiply(s, y, dtype=dtype)
        sx = np.multiply(s, x, dtype=dtype)
        cy = np.multiply(c, y, dtype=dtype)
        out[m, :, 0] = np.subtract(cx, sy, dtype=dtype)
        out[m, :, 1] = np.add(sx, cy, dtype=dtype)
        if method == 'normalize_each_step':
            z = out[m].astype(np.float64)
            norm = np.hypot(z[:, 0], z[:, 1])
            if np.any(norm == 0):
                raise ArithmeticError('Zero state cannot be normalized')
            out[m] = (z / norm[:, None]).astype(dtype)
    if not np.isfinite(out).all():
        raise ArithmeticError('Nonfinite trace retained; execution stops')
    return theta, out


def metrics(theta, trace, gap, refresh=None):
    z = trace[:, :, 0].astype(np.float64) + 1j * trace[:, :, 1].astype(np.float64)
    target = np.exp(1j * gap * theta)
    delta = np.conj(z[:-gap]) * z[gap:] - target
    err = np.abs(delta)
    m, j = (int(i) for i in np.unravel_index(np.argmax(err), err.shape))
    d = delta[m, j]
    peak = float(err[m, j])
    witness = [float(d.real / peak), float(-d.imag / peak)] if peak else [1.0, 0.0]
    result = {'gap': gap, 'pairs': int(err.size), 'maximum': peak,
              'mean': float(err.mean()), 'm': m, 'n': m + gap, 'frequency': j,
              'theta': float(theta[j]), 'z_m': [float(z[m,j].real), float(z[m,j].imag)],
              'z_n': [float(z[m+gap,j].real), float(z[m+gap,j].imag)],
              'delta': [float(d.real), float(d.imag)], 'q': [1.0, 0.0], 'k': witness}
    if refresh:
        ms = np.arange(err.shape[0])
        crossing = ms // refresh != (ms + gap) // refresh
        for name, mask in [('same_block', ~crossing), ('cross_boundary', crossing)]:
            part = err[mask]
            result[name] = {'pairs': int(part.size), 'maximum': float(part.max()) if part.size else None,
                            'mean': float(part.mean()) if part.size else None}
    return result


def main():
    out = ROOT / (sys.argv[1] if len(sys.argv) > 1 else 'first-run')
    out.mkdir(exist_ok=False)
    spec = json.loads((ROOT / 'PROTOCOL.json').read_text())
    result = {'protocol_sha256': hashlib.sha256((ROOT/'PROTOCOL.json').read_bytes()).hexdigest(),
              'environment': {'python': sys.version, 'numpy': np.__version__, 'platform': platform.platform()},
              'settings': [], 'primary': []}
    for width in spec['widths']:
        for precision in spec['precisions']:
            current = {}
            for method in spec['methods']:
                theta, trace = states(width, precision, method, spec['positions'])
                name = f'{width}-{precision}-{method}'
                np.savez_compressed(out / f'{name}.npz', theta=theta, states=trace)
                refresh = {'refresh64':64, 'refresh256':256}.get(method)
                count = spec['positions']
                anchors = count if method.startswith('direct') else count//refresh if refresh else 0
                row = {'id': name, 'width': width, 'precision': precision, 'method': method,
                       'max_norm_drift': float(np.max(np.abs(np.hypot(trace[:,:,0].astype(float), trace[:,:,1].astype(float))-1))),
                       'budget_per_frequency': {'recurrence_steps': count-anchors, 'anchor_calls': anchors,
                                                'normalization_calls': count if method=='normalize_each_step' else 0},
                       'gaps': [metrics(theta, trace, g, refresh) for g in spec['gaps']]}
                result['settings'].append(row)
                current[method] = next(x for x in row['gaps'] if x['gap']==750)['maximum']
                (out/'status.json').write_text(json.dumps({'completed_settings': len(result['settings']), 'last': name})+'\n')
                print(json.dumps({'completed_settings': len(result['settings']), 'id': name}), flush=True)
            result['primary'].append({'width':width, 'precision': precision,
                                      'recurrence':current['recurrence'], 'normalized':current['normalize_each_step'],
                                      'normalized_minus_recurrence':current['normalize_each_step']-current['recurrence']})
    (out/'results.json').write_text(json.dumps(result, indent=2, allow_nan=False)+'\n')
    (out/'status.json').write_text(json.dumps({'state':'complete','completed_settings':36})+'\n')


if __name__ == '__main__':
    main()
