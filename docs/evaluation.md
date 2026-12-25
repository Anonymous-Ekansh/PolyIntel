# Detector evaluation

Reproduce with `npm run evaluate`. The command reads the checked-in snapshot and fails on a mismatch with the slower backward scan.

Input publication `4cc37264cb46e6342dd2a56c243adeef9b95196c72ca15803bc5a2fb7fb47f39`.

Each daily change is ranked by absolute size against the preceding 120 expected intervals of its own series. At least 100 valid changes are required. Ties count against detection. The default allows at most 2% as large, with floors of 5 bp for US yields, 0.50% for FX, 1% for Indian fund NAVs and 3% for crypto. Thresholds were specified before this evaluation in the [engineering plan](technical-design.md).

Series or period | Eligible | Warm-up | 1% flags | 2% flags | 5% flags | Default rate | Flag dates
--- | ---: | ---: | ---: | ---: | ---: | ---: | ---:
Development 2022–23 | 6049 | 1400 | 89 | 136 | 304 | 2.25% | 76
Holdout 2024–25 | 7465 | 0 | 104 | 152 | 360 | 2.04% | 85
US 2Y Treasury · holdout | 499 | 0 | 6 | 8 | 18 | 1.60% | 8
US 5Y Treasury · holdout | 499 | 0 | 6 | 8 | 20 | 1.60% | 8
US 10Y Treasury · holdout | 499 | 0 | 3 | 7 | 18 | 1.40% | 7
US 30Y Treasury · holdout | 499 | 0 | 3 | 4 | 16 | 0.80% | 4
US 5Y real yield · holdout | 499 | 0 | 4 | 8 | 18 | 1.60% | 8
US 10Y real yield · holdout | 499 | 0 | 4 | 5 | 16 | 1.00% | 5
EUR/USD · holdout | 511 | 0 | 8 | 12 | 28 | 2.35% | 12
EUR/GBP · holdout | 511 | 0 | 12 | 15 | 25 | 2.94% | 15
EUR/JPY · holdout | 511 | 0 | 8 | 13 | 27 | 2.54% | 13
Nifty 50 fund · holdout | 492 | 0 | 7 | 11 | 29 | 2.24% | 11
Nifty Next 50 fund · holdout | 492 | 0 | 8 | 11 | 29 | 2.24% | 11
Nifty Bank fund · holdout | 492 | 0 | 8 | 13 | 27 | 2.64% | 13
Bitcoin · holdout | 731 | 0 | 14 | 18 | 44 | 2.46% | 18
Ethereum · holdout | 731 | 0 | 13 | 19 | 45 | 2.60% | 19

Across 24 holdout months the default produced 0–30 flags per month, with a median of 5.5. A simultaneous move in several tenors can produce multiple flags.

All 7465 holdout scores matched prefix-only recomputation. The archive contains revised data. This checks implementation consistency and alert volume. There are no ground-truth labels for catalysts, so these results cannot establish causal accuracy or trading performance.
