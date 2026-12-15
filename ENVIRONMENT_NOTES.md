# Environment receipt

Python3.14, NumPy2.4.0 and mpmath1.3.0 are pinned in requirements-lock.txt. Pip reported NumPy2.4.0 as yanked for a backward-compatibility bug. The first execution is retained under that exact environment; do not silently replace its dependency or regenerate its outcomes. Independent struct binary16/binary32 scalar rounding samples and80-digit mpmath extrema/witness checks passed. No assertion is made that those checks rule out every dependency defect. A future supported-version portability run must remain separately labeled. CPU only; no model/MPS load.
