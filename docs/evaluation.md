# Detector evaluation

Reproduce with `npm run evaluate`. The command reads the checked-in snapshot and fails on a mismatch with the slower backward scan.

Input publication `b9f5c6c778241a00bc3ccc768bc7b6fd030dd8c074a90ee32a70b3d840cbdcd9`.

Each daily change is ranked by absolute size against the preceding 120 expected intervals of its own series. At least 100 valid changes are required. Ties count against detection. The default allows at most 2% as large, with a 5 bp yield floor or 0.50% FX floor. Thresholds were specified before this evaluation in the [engineering plan](technical-design.md).

Series or period | Eligible | Warm-up | 1% flags | 2% flags | 5% flags | Default rate | Flag dates
--- | ---: | ---: | ---: | ---: | ---: | ---: | ---:
Development 2022–23 | 3621 | 900 | 55 | 83 | 194 | 2.29% | 43
Holdout 2024–25 | 4527 | 0 | 54 | 80 | 186 | 1.77% | 46
US 2Y Treasury · holdout | 499 | 0 | 6 | 8 | 18 | 1.60% | 8
US 5Y Treasury · holdout | 499 | 0 | 6 | 8 | 20 | 1.60% | 8
US 10Y Treasury · holdout | 499 | 0 | 3 | 7 | 18 | 1.40% | 7
US 30Y Treasury · holdout | 499 | 0 | 3 | 4 | 16 | 0.80% | 4
US 5Y real yield · holdout | 499 | 0 | 4 | 8 | 18 | 1.60% | 8
US 10Y real yield · holdout | 499 | 0 | 4 | 5 | 16 | 1.00% | 5
EUR/USD · holdout | 511 | 0 | 8 | 12 | 28 | 2.35% | 12
EUR/GBP · holdout | 511 | 0 | 12 | 15 | 25 | 2.94% | 15
EUR/JPY · holdout | 511 | 0 | 8 | 13 | 27 | 2.54% | 13

Across 24 holdout months the default produced 0–19 flags per month, with a median of 2. A simultaneous move in several tenors can produce multiple flags.

All 4527 holdout scores matched prefix-only recomputation. The archive contains revised data. This checks implementation consistency and alert volume. There are no ground-truth labels for catalysts, so these results cannot establish causal accuracy or trading performance.
