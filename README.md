# Phase / Pair

[Open the public workbench](https://harsh23kashyap.github.io/relative-rotation-workbench/) · [Findings](FINDINGS.md) · [Arithmetic protocol](PROTOCOL.json)

A relative-rotation workbench for reviewing an assumed low-precision implementation of recurrent RoPE. Inspect two positions, compare their saved rounded states with the ideal relative rotation, and export a review with a unit-vector error witness and direct-evaluation control.

**Source:** Chen, Mun, Meng, Abdelfattah and Seo, [Hybrid Systolic Array Accelerator with Optimized Dataflow for Edge Large Language Model Inference](https://arxiv.org/abs/2507.09010v1), ISLPED 2025, Equation 6. The paper does not specify the recurrent unit’s arithmetic precision. This is a numerical assumption sweep; it does not reproduce the hardware, run an LLM, or measure energy, speed or downstream accuracy.

## What was measured

Three head widths (64/128/256), two precisions (binary16/binary32), six fixed methods, positions 0–8192, and every starting position at separations 1/50/750/2048. Widths share frequencies, so the grids are not independent samples.

At the fixed primary separation of 750, normalization lowers the worst score error in all six width/precision settings. For width 256 and binary16, it falls from 43.8113 to 0.3150. Direct binary16 gives 0.000664 and direct binary32 about 8.23e-8. Normalizing the radius alone does not certify the relative angle. Direct evaluation and normalization use stronger arithmetic assumptions and different budgets; no hardware-superiority claim follows.

[FINDINGS.md](FINDINGS.md) retains all comparisons and limitations. [PROTOCOL.json](PROTOCOL.json) specifies arithmetic, cohort, primary comparison, tie rules and independent checks. Local prospective commit identifiers are recorded as chronology, not an external preregistration.

## Run the application

```sh
python3 -m http.server 8000 --directory site
```

Open `http://127.0.0.1:8000/`. Saved states load in checksum-verified groups of eight angle pairs. All 336 compressed chunks collectively contain the full 36-setting traces; the browser requests only the selected group and its direct32 control. DecompressionStream and Web Crypto are required. Loading or checksum failures block old-result exports.

Three workspaces cover the pair bench, full results and source assumptions. Review notes stay in local storage until exported. Exports describe calculations from saved states, not new experiments. The presentation editor is local; the scientific workspace is protected from direct rich-text editing. Its HTML download is a styled static snapshot with disabled controls. Use the hosted workbench for pair calculations.

## Reproduce and check

Use Python 3.14 and the pinned dependencies:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-lock.txt
.venv/bin/python hydrate_saved.py saved-review
.venv/bin/python check_study.py saved-review
.venv/bin/python run_study.py fresh-review
.venv/bin/python check_study.py fresh-review
.venv/bin/python compare_fresh.py saved-review fresh-review
node check_browser_math.mjs
```

Output directories must not already exist. Each execution preserves its first outputs. `check_study.py` independently reconstructs 144 maxima and means, verifies 1,512 fixed scalar states with struct rounding, checks refresh strata, and uses 80-digit mpmath references for extrema and witnesses. `compare_fresh.py` retains cross-platform differences and blocks the release gate if a saved maximum or primary delta differs by more than 2e-11. A failed gate requires investigation and visible disclosure, not replacing the saved study.

The first local fresh execution reproduced every result and all 36 trace arrays exactly. NumPy 2.4.0 was reported yanked by pip for a backward-compatibility bug. [ENVIRONMENT_NOTES.md](ENVIRONMENT_NOTES.md) retains the first environment and qualification. Independent checks are finite evidence, not a guarantee against every dependency defect.

## Attribution and release scope

The arithmetic formula is attributed to the linked paper; normalization and periodic refreshing are established numerical techniques. No author code, paper PDF or third-party hardware artifact is redistributed. Public Sans font licensing and source notices are in `site/fonts/`. The implementation and authored numerical traces use the repository MIT license.

The public release contains the workbench, saved study, reproducibility tools and publication receipts. Private intake, correspondence, browsing captures and working history are excluded. No outreach is sent by this repository.
