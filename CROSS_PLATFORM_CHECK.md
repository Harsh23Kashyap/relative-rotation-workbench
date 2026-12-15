# Prospective release portability gate

Frozen after the first local results and identical local repetition, before the first Linux execution.

CI reconstructs the published saved arrays and checks them independently, then runs all 36 settings freshly and checks those independently. It compares the full array equality count and differing scalar count, all 144 extrema and the six primary deltas. The release gate requires all maximum and primary-delta differences at most 2e-11. This tolerance is a numerical comparison rule, not evidence of exact equality or downstream safety.

Every fresh receipt must remain attached to its exact CI head. If the gate fails, preserve outputs, investigate, and disclose the discrepancy beside the result before changing the gate or releasing. Do not silently rewrite the original study. If it passes but arrays differ, report both the raw differences and stable observables in the source panel. A portability pass concerns this finite component cohort, not all architectures, compilers or hardware.
