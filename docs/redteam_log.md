# Nightly Red-Team Bug-Hunting Ledger

This ledger tracks nightly adversarial bug-hunting and bug-fixing passes on `akutuva21/julesplayground`, rotating across hunting lanes so subsequent runs avoid duplicating work.

---

## 2026-12-18

- **Branch / Base**: `fix/daily-redteam-2026-12-18` (base: `main`, previous stacked PR: none)
- **Hunted Lanes**:
  1. **Lane 1 — WASM Solver & WebWorker Lifecycle** (`services/bnglWorker.ts`, `services/bnglService.ts`, `services/BnglWorkerPool.ts`, `services/workerHandlers/*`, `services/bng3Loader.ts`)
  2. **Lane 3 — Interactive Analysis Panels & UI State** (`components/tabs/ParameterScanTab.tsx`, `components/tabs/SobolSensitivityTab.tsx`, `components/tabs/FIMTab.tsx`, `components/tabs/ProfileLikelihoodTab.tsx`, `components/tabs/ABCSMCTab.tsx`)
- **Verified Fixes (4)**:
  1. **Species & compartment override routing in BNG3 WASM worker** (`services/workerHandlers/applyParameterOverrides.ts`, `services/bnglWorker.ts`, `services/workerHandlers/simulateHandler.ts`; regression test: `tests/services/bnglWorkerSpeciesOverrides.spec.ts`):
     - Direct seed-species overrides (e.g. from `ParameterScanTab` direct initial-amount scans) were forwarded into BNG3 `parameter_overrides`, causing finite ODE simulations to fail with `[SESSION_UPDATE_ERROR] Unknown parameter override` and NFsim simulations to silently ignore the species override.
     - Added `partitionModelOverrides` to route parameter, species, and compartment overrides to BNG3's `parameter_overrides`, `species_overrides`, and `compartment_overrides` respectively while keeping unrecognized keys in `parameter_overrides` so typos still fail loudly. Also deferred caching the persistent session ID until `__baseline__` snapshot setup succeeds.
  2. **Registered BNGL source propagation in `bnglService.generateNetwork()` and `BnglWorkerPool.simulate()`, plus symbolic `.net` seed evaluation** (`services/bnglService.ts`, `services/BnglWorkerPool.ts`, `services/bnglWorker.ts`; regression test: `tests/services/workerSourcePropagation.spec.ts`):
     - `bnglService.generateNetwork()` and `BnglWorkerPool.simulate()` omitted the registered BNGL source string when posting to `bnglWorker`, causing every call on parsed models to fail with `"requires original BNGL source for BNG3 WASM execution"`.
     - `parseGeneratedNetIntoModel` parsed `.net` seed concentrations with `Number()`, turning symbolic seed expressions (e.g. `1 A() A0`) into `0`; updated it to evaluate expressions against model parameters via `evaluateSimpleNetRate`.
  3. **`BnglWorkerPool.runParameterSweep()` abort deadlock & `cacheHandler` `cachedSources` LRU leak** (`services/BnglWorkerPool.ts`, `services/workerHandlers/cacheHandler.ts`; regression test: `tests/services/workerPoolAbortAndCache.spec.ts`):
     - `runParameterSweep()` did not check `signal?.aborted` before spawning workers and unconditionally awaited `releaseModelOnWorker` in `finally`, hanging indefinitely if workers were blocked inside synchronous WASM runs when aborted; aligned it with `runEnsemble()` to reject immediately when pre-aborted and replace aborted workers on cancellation.
     - `handleCacheModel` evicted `cachedModels` entries on LRU overflow without deleting the matching `cachedSources` entry.
  4. **Stale model-switch state across Sobol, FIM, Profile Likelihood, and ABC-SMC tabs** (`components/tabs/SobolSensitivityTab.tsx`, `components/tabs/FIMTab.tsx`, `components/tabs/ProfileLikelihoodTab.tsx`, `components/tabs/ABCSMCTab.tsx`; regression test: `tests/ui/AnalysisTabsModelSwitch.spec.tsx`):
     - All four tabs guarded parameter/prior initialization with `length === 0`, retaining the previous model's parameter names (and `SobolSensitivityTab`'s focus observable and `FIMTab`'s previous results) when switching models, causing BNG3 analysis failures on the newly loaded model.
     - Fixed zero/negative parameter default bounds in `SobolSensitivityTab` and `ABCSMCTab` so `min < max` always holds, and fixed `ProfileLikelihoodTab`'s `DEFAULT_DATA` header (`# time, A, B` -> `time, A, B`) which commented out its own CSV header row.
- **Probed Clean**:
  - `Bng3WorkerSessionManager` baseline parameter/concentration reset for parameter-driven seed species (`A() A0` overridden via `parameter_overrides: { A0: 250 }` properly updates `A_tot(0)` to `250`).
  - `ParameterEstimationTab` model-switch parameter/prior reset.
- **Verification**:
  - `npm run type-check`: PASS
  - `npx eslint` on all modified/added files: PASS (0 errors)
  - `npm run test:fast`: PASS (118 files, 1257 tests)
  - `npm run test:full:safe`: PASS (76 files, 808 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS
  - Note: `npm run test:tool-init` could not launch headless Chromium because Playwright browser binary revision `1260` is not installed in the local cache (`~/Library/Caches/ms-playwright`).

---

## 2026-12-19

- **Branch / Base**: `fix/daily-redteam-2026-12-19` (base: `main`, previous stacked PR: none; deduplicated against open PRs `#1170` and `#1171`)
- **Hunted Lanes**:
  1. **Lane 2 — BNGL Parser, Serialization & SBML/Export Round-Trip** (`services/bngl/BNGLWriter.ts`, `services/historical/gdatParser.ts`, `services/exportSBML.ts`, `services/exportSedML.ts`, `services/exportOMEX.ts`, `services/exportNet.ts`, `services/exportODE.ts`, `src/utils/shareUrl.ts`)
  2. **Lane 5 — Visualization & Graph Components** (`services/visualization/dynamicContactMap.ts`, `services/visualization/arGraphBuilder.ts`, `services/visualization/arGraphExporter.ts`, `services/visualization/contactMapBuilder.ts`, `services/visualization/regulatoryGraphBuilder.ts`, `services/visualization/computeInfluence.ts`)
- **Verified Fixes (4)**:
  1. **Invalid BNGL rule modifiers and unsolicited `begin reactions` block in `writeBNGL`** (`services/bngl/BNGLWriter.ts`; regression test: `tests/services/bnglWriter.spec.ts`):
     - `writeBNGL` joined multiple rule modifiers with `', '` (`DeleteMolecules, MoveConnected`), emitted the non-BioNetGen keyword `exclude_intramolecular`, omitted `TotalRate`, and unconditionally emitted a `.net`-only `begin reactions` block with species-string syntax whenever `model.reactions` was populated (true for every `parseBNGL` output), causing parse/abort errors in both `BNG2.pl` and `BNG3 WASM`.
     - Updated `writeBNGL` to emit space-separated BioNetGen modifiers (`TotalRate`, `DeleteMolecules`, `MoveConnected`, `MatchOnce`), remove invalid `exclude_intramolecular`, and gate `begin reactions` behind an explicit `includeReactions` option (default `false`), matching `BNGModel.pm::writeBNGL`.
  2. **Header-row data corruption and comment-header hijacking in `parseGdat`** (`services/historical/gdatParser.ts`; regression test: `tests/services/gdatParser.spec.ts`):
     - Unprefixed CSV/TSV/GDAT files (e.g. `time, A, B\n0, 100, 0`) left `dataStartIndex` at `0`, parsing the header row itself as a phantom all-zero first data row and preserving untrimmed whitespace in comma/tab-delimited headers.
     - Leading metadata comments containing `"time"` as a substring (e.g. `# Generated at runtime`) matched `line.toLowerCase().includes('time')` and hijacked column headers; `looksNumeric` also accepted empty/sign-only tokens (`""`, `"-"`) and rejected explicit `+` signs (`+1.5e2`).
     - Fixed token-level `"time"` header matching, advanced `dataStartIndex` past unprefixed header rows, trimmed delimited header tokens, and tightened numeric token validation.
  3. **Dynamic Contact Map `bondOccupancy` and multi-site `stateFractions` normalization errors** (`services/visualization/dynamicContactMap.ts`; regression test: `tests/visualization/dynamicContactMap.test.ts`):
     - `bondOccupancy` divided only by `molTotalForBond` (which summed exclusively over bound species), reporting `1.0` (100% occupancy) for single-bond-type models even when 90–99% of molecules were unbound, and dropped bond multiplicity in multi-bond complexes.
     - `stateFractions` normalized by molecule-wide state totals (`mol`) instead of per-component totals (`mol.comp`), deflating occupancy by `1/k` for proteins with `k` stateful sites (e.g. 100% phosphorylated at two sites reported as `0.5` each).
     - Fixed `stateFractions` to normalize per `Mol.Comp` site and `bondOccupancy` to normalize against total bound + unbound endpoint site abundance (accounting for 2× site usage on homotypic homodimer bonds and multi-bond multiplicity).
  4. **BNG2 Atom-Rule Graph positional component matching, `!+` wildcard misclassification, and bond multiplicity** (`services/visualization/arGraphBuilder.ts`; regression test: `tests/arGraphBuilder.spec.ts`):
     - `extractAtomicPatternsBNG2` paired reactant/product components by array index (`pMol.comps[cIdx]`) instead of component name, silently dropping `ChangeState` edges or corrupting state atoms whenever component order differed between reactants and products.
     - Bound wildcards (`!+`) were ignored in `flattenMols` and misclassified as free component context (`A(b)`), and set-based `rBondKeys`/`pBondKeys` missed `AddBond`/`DeleteBond` whenever another bond of the same type already existed in the rule.
     - Matched components by name (preserving order for duplicate site names), emitted `!+` wildcard atoms into context so `resolveWildcards` expands them to matching concrete bonds (while suppressing `!?`), and compared bond multiplicities for `AddBond`/`DeleteBond`.
- **Probed Clean**:
  - `src/utils/shareUrl.ts` (`tests/shareUrl.spec.ts`, `tests/urlStateCodec.spec.ts` — 27/27 tests passing).
  - `services/exportSBML.ts`, `services/exportSedML.ts`, `services/exportOMEX.ts`, `services/exportNet.ts` BNG3 interchange round-trips (`tests/serialization-sbml-bngl.spec.ts` — 4/4 tests passing).
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - `npx eslint` on all 8 modified/added files: PASS (0 errors)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS
  - `npm run test:fast`: PASS (99/99 files, 947/947 tests)
  - `npm run test:full:safe`: PASS (78/78 files, 841/841 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (54 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy WASMs)
  - Independent `BNG2.pl` oracle check on `writeBNGL` output: PASS (parsed & generated network with 0 errors)

---

## 2026-12-20

- **Branch / Base**: `fix/daily-redteam-2026-12-20` (base: `main`, previous stacked PR: none)
- **Hunted Lanes**:
  1. **Lane 4 — Tool-Init Contracts & Static Model Validation** (`scripts/tool_init_safety_check.mjs`, `services/bngl/UnreachableRules.ts`, `services/bnglLinter.ts`, `services/modelValidation.ts`, `services/analysis/pkpd/PKTemplates.ts`)
  2. **Lane 3 — Interactive Analysis Panels & Behavioral Verification** (`components/tabs/VerificationTab.tsx`, `components/tabs/BifurcationTab.tsx`, `services/analysis/bpsl.ts`)
- **Verified Fixes (4)**:
  1. **Bidirectional rule reachability false positives, duplicate-name masking, and multi-pattern observable linting** (`services/bngl/UnreachableRules.ts`, `services/bnglLinter.ts`; regression tests: `tests/services/unreachableRules.spec.ts`, `tests/bnglLinter.spec.ts`):
     - Both `findUnreachableRules` (used by `validateBNGLModel`) and `lintBNGL`'s `checkReachability` ignored the reverse direction of bidirectional (`<->`) rules, falsely flagging reversible rules and all downstream rules as unreachable whenever only product molecules were seeded. `UnreachableRules.ts` also keyed reachability by `rule.name` instead of rule index, allowing a reachable rule to mask an unreachable rule with the same name.
     - `bnglLinter.ts`'s `parsePattern` and `collectCompartments` failed to split whitespace/comma-separated multi-pattern observables (e.g. `Molecules Both @c1:A(x~u) @c2:B(badComp)`), silently dropping all patterns after the first and skipping secondary `@comp:` prefix compartments.
     - Propagated reachability across active reverse directions of bidirectional rules (skipping explicit zero reverse rates), indexed reachability per rule, filtered sink tokens consistently, and split top-level observable patterns and compartment annotations.
  2. **Broken `Initial(X)` cross-observable lookup, `NaN` tolerance breakage, loose value parsing, and duplicate constraint IDs in `VerificationTab`** (`components/tabs/VerificationTab.tsx`; regression test: `tests/ui/VerificationTab.spec.tsx`):
     - `Initial(X)` checked only `constraint.value.startsWith('Initial(')` and always compared against the constraint row's own `values[0]` instead of looking up observable `X`, silently ignoring the referenced observable (and accepting unknown observable names).
     - Clearing the Tolerance input stored `NaN` via `parseFloat('')`, bypassing `?? 0.01` and causing every `==` and `constant` constraint to fail unconditionally; `constant` also still validated the disabled Value field, `parseFloat` accepted trailing garbage (`"200abc"`), and `Date.now()` IDs collided on rapid additions.
     - Parsed `Initial(<obs>)` strictly against `results.headers` and `results.data[0][obs]`, skipped Value parsing for `constant`, handled cleared/invalid tolerance cleanly, enforced strict finite numeric parsing, and added a monotonic ID counter.
  3. **Species/observable Y-axis mismatch, unaborted Cancel button, and model-switch race in `BifurcationTab`** (`components/tabs/BifurcationTab.tsx`; regression test: `tests/ui/BifurcationTab.spec.tsx`):
     - The Y-axis selector listed seed species patterns (`model.species`) instead of `model.observables`, whereas `bnglService.parameterScan` returns values keyed by `observableNames`; `scanRes.observableNames.includes(selectedSpecies1)` therefore failed on nearly all models, silently plotting `observableNames[0]` under the user-selected species label.
     - Clicking Cancel invoked `onCancelSimulation` without aborting `BifurcationTab`'s own `bnglService.analyze`/`parameterScan` worker calls, and switching models mid-run allowed stale responses to overwrite the new model's state.
     - Populated the Y-axis selector from `model.observables` (falling back to `model.species`), stored the plotted `observableName` on continuation results, wired an `AbortController` + run-generation guard for Cancel/model-switch/unmount, and validated finite distinct parameter bounds.
  4. **Silent `satisfied: true` on malformed/missing BPSL arguments, inline `#` comment corruption, off-by-one window bounds, and empty-trajectory crashes** (`services/analysis/bpsl.ts`; regression test: `tests/services/bpsl.spec.ts`):
     - Missing or non-numeric BPSL arguments parsed to `NaN` (including omitted optional arguments on `oscillates`/`overshoot` that defeated `?? 2` / `?? 1.2` defaults), causing `<`/`>` comparisons with `NaN` to return `false` and silently report `satisfied: true` with `0` penalty.
     - Inline `#` comments were tokenized as numeric arguments, `steady_state` and `monotone_*` included intervals straddling outside the requested time window (`time[i - 1] < tStart`), `ratio` fabricated `1e6` on zero denominator, and empty trajectories threw `TypeError` in `final_value`.
     - Stripped inline `#` comments, preserved omitted optional args for defaults, validated required finite arguments and bounds, fixed interval boundary checks, reported zero-denominator ratios as unsatisfied with finite penalty, and guarded empty trajectories cleanly.
- **Probed Clean**:
  - `npm run test:tool-init` live browser BNG3 runtime safety check (`ode`, `ssa`, `nf` all initialized and ran with 0 runtime errors).
  - `services/analysis/pkpd/PKTemplates.ts`: all 7 generated PK templates (`one_compartment_iv`, `one_compartment_oral`, `two_compartment_iv`, `two_compartment_oral`, `three_compartment`, `tmdd`, `pbpk_minimal`) passed independent `BNG2.pl` oracle parse + network generation with 0 errors.
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - `npx eslint` on all 10 modified/added files: PASS (0 errors)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS
  - `npm run test:fast`: PASS (108/108 files, 1000/1000 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (58 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy WASMs)
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` OK, 0 runtime console errors)

---

## 2026-12-21

Branch `fix/daily-redteam-2026-12-21` targets `main` at `341cc5db`. No preceding open red-team PR. Lane 1 covered WebWorker model selection, cancellation, and recovery.

### Reproductions and fixes

1. An explicit slider solve for model B left its overrides attributed to source A, including after a worker restart. The service now retains the explicit model and source together with its overrides. See `tests/services/BnglServiceCache.spec.ts`.
2. After simulating a model seeded with 100 and parsing a new one seeded with 37, the real worker returned 100 for both the expanded network and the initial observable. The service now checks the active model and revision through `prepareModel` before using the cached transfer. Native BNG3 gave 37 initially and 30.29303653 at t = 1 with k = 0.2. BNG2 generated A() with A0 = 37. See `tests/services/workerSourcePropagation.spec.ts` and `tests/services/BnglServiceCache.spec.ts`.
3. Aborting a sweep discarded another pending simulation on the same worker. Replacement now rejects all outstanding requests before dropping the worker, preserving the original failure reason where available.
4. Both sweeps and ensembles hung when aborted while waiting for `cache_model` or `release_model`. Both operations now propagate cancellation through preparation and cleanup. The blocked-worker tests in `tests/services/workerPoolAbortAndCache.spec.ts` check cancellation, concurrent settlement and successful reuse of the pool.

### Verification

- Type-check, fast suite (1,048 tests), full safe suite (899 tests), quick build, dist verification, Chromium WASM smoke and tool initialization (ODE, SSA, NF) passed.
- Changed-file ESLint reported zero errors. Full lint reported 179 errors and 541 warnings on both base and candidate. The raw Knip report lists unused items. The dead-code and suppression ratchets passed.
- [CI run 50766233153](https://github.com/akutuva21/julesplayground/actions/runs/50766233153) stalled before the summary twice after 111 green file results. [An earlier run](https://github.com/akutuva21/julesplayground/actions/runs/50749970626) showed the same fork-pool stall. Switched the fast suite to isolated threads. A verbose Node 22 run matched all 111 filenames and per-file test counts from both attempts and exited cleanly. The full suite retains its separate configuration.

---

## 2026-12-22

- **Branch / Base**: `fix/daily-redteam-2026-12-22` (base: `fix/daily-redteam-2026-12-21`, previous stacked PR: `#1200`; deduplicated against open PRs `#1197`–`#1204`)
- **Hunted Lanes**:
  1. **Lane 2 — BNGL Parser, Serialization & SBML/Export Round-Trip** (`services/parseBNGL.ts`, `src/utils/jupyterExport.ts`, `services/bngl/actionParser.ts`, `services/exportODE.ts`, `services/exportSedML.ts`, `services/bngl/petabImport.ts`)
  2. **Lane 5 — Visualization & Graph Components** (`services/visualization/speciesGraphUtils.ts`, `services/visualization/contactMapBuilder.ts`, `services/visualization/regulatoryInsights.ts`, `services/visualization/buildRuleOverlays.ts`, `services/visualization/computeInfluence.ts`, `services/visualization/arGraphExporter.ts`)
- **Verified Fixes (4)**:
  1. **Compartment prefix hijacking and null-synthesis misparsing in `parseBNGL`** (`services/parseBNGL.ts`; regression test: `tests/parser/ruleLabelCompartment.spec.ts`):
     - `labelMatch` matched `^([^:]+):\s*(.*)$`, causing unlabeled compartment-prefixed rules like `@EC:L(r) + @PM:R(l) -> ...` to lose `@EC:` as `ruleName: "@EC"` and rules with a product-side compartment prefix like `0 -> @EC:L(r) 1` or `L(r) -> @EC:L(r) 0.5` to be dropped entirely (`no arrow found`). Leading null synthesis `0 -> A() 1` was also stripped as `ruleName: "0"`.
     - Aligned colon-label and numeric-index matching with `BNG2.pl`'s `RxnRule.pm` so compartment prefixes (`@COMP:`) and null-species tokens (`0 ->`, `0 +`) are preserved while valid rule labels and numeric rule indices remain supported.
  2. **Unescaped Python string literals and trailing quotes in Jupyter notebook export** (`src/utils/jupyterExport.ts`; regression test: `tests/jupyterExport.spec.ts`):
     - `escapeTripleQuoted` did not escape a trailing `"`, producing `""""` (`SyntaxError`) when exported BNGL ended with a double quote; `modelName` was interpolated raw into `model_name = "..."` and `plt.title(f'Session Results: ...')`, causing Python `SyntaxError`/`NameError` when names contained quotes, braces, backslashes, or newlines.
     - Escaped trailing quotes in triple-quoted strings and added Python double-quoted and single-quoted f-string escaping while preserving byte-identical output for standard alphanumeric model names.
  3. **Multi-pattern observable / null-token crashes in `parseSpeciesGraphs` and dropped `ruleIds` on reversed bond order in `buildContactMap`** (`services/visualization/speciesGraphUtils.ts`, `services/visualization/contactMapBuilder.ts`; regression test: `tests/visualization/contactMapAndInsights.spec.ts`):
     - `parseSpeciesGraphs` split only on top-level commas and did not filter null-species `'0'` tokens, crashing `buildRegulatoryInsights` on multi-pattern observables (e.g., `A(y~p) B(y~p)`) and crashing both `buildRegulatoryInsights` and `buildContactMap` on synthesis/degradation rules containing `'0'`.
     - `buildContactMap` keyed `edgeMap` directionally (`A_b->>B_a` vs `B_a->>A_b`), causing the deduplication pass to silently drop the second rule's `ruleIds` and `ruleLabels` whenever two rules wrote the same bond in opposite molecule order.
     - Updated `parseSpeciesGraphs` to split on top-level commas or whitespace and skip `'0'`, and canonicalized undirected bond keys in `buildContactMap` (using unambiguous `::` internal IDs and sanitized molecule names for component state keys).
  4. **Missing state-change inhibition and inverted activation sign in `computeInfluenceGraph`** (`services/visualization/ruleOverlay.ts`, `services/visualization/buildRuleOverlays.ts`, `services/visualization/computeInfluence.ts`; regression test: `tests/visualization/computeInfluence.test.ts`):
     - `RuleOverlay.center` discarded `fromState -> toState` directionality from `detectStateChanges`, and `computeInfluenceGraph` unconditionally emitted `activation` (with zero inhibition) whenever a rule modified a site tested by another rule—falsely reporting activation when a source rule destroyed a target's required state (e.g., `A(y~u) -> A(y~p)` inhibiting `A(y~u) + B(a) -> ...`).
     - Preserved directed `stateTransitions` on `RuleOverlay.center` (reversed in `reverseCenter`) and classified produced states matching `context.testedStates` as definite activation (`1`) and consumed states matching `context.testedStates` as definite inhibition (`1`).
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS
  - `npm run test:fast`: PASS (113/113 files, 1,055/1,055 tests)
  - `npm run test:full:safe`: PASS (86/86 files, 905/905 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (80 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy)
  - Python `ast.parse` verification on generated `.ipynb` with quotes/braces/backslashes/newlines: PASS (10/10 code cells)

---

## 2026-12-23

- **Branch / Base**: `fix/daily-redteam-2026-12-23` (base: `fix/daily-redteam-2026-12-22`, previous stacked PR: `#1205`; deduplicated against open PRs `#1197`–`#1208`)
- **Hunted Lanes**:
  1. **Lane 3 — Interactive Analysis Panels & UI State** (`components/tabs/ABCSMCTab.tsx`, `components/tabs/ProfileLikelihoodTab.tsx`, `components/tabs/TemporalAnalysisTab.tsx`, `components/tabs/SteadyStateTab.tsx`)
  2. **Lane 4 — Analysis Services, Optimizers & Tool-Init Contracts** (`services/analysis/optimization/differentialEvolution.ts`, `services/analysis/optimization/nelderMead.ts`, `services/analysis/inference/ABCSMC.ts`, `services/analysis/inference/posteriorAnalysis.ts`, `services/analysis/paramFitter.ts`, `scripts/tool_init_safety_check.mjs`)
- **Verified Fixes (4)**:
  1. **Unevaluated zero-fitness corruption on abort in `differentialEvolution` and `nelderMead`** (`services/analysis/optimization/differentialEvolution.ts`, `services/analysis/optimization/nelderMead.ts`; regression test: `tests/services/optimizerAbortState.spec.ts`):
     - Both optimizers allocated `Float64Array` fitness arrays zero-filled (`0`) and did not guard unevaluated entries when `AbortSignal` fired mid-batch or mid-simplex. Aborting `differentialEvolution` mid-generation left unevaluated `trialFitness` slots at `0`, causing selection to overwrite valid members with unevaluated random trials and return `value: 0`; aborting `nelderMead` during initial simplex construction similarly returned an unevaluated `0` vertex, and `shrink()` ignored `signal?.aborted`.
     - Initialized `fitness`, `trialFitness`, and `fVal` with `Infinity`, added post-batch abort checks in `differentialEvolution`, and propagated `signal` into `nelderMead`'s `shrink()` loop.
  2. **ABC-SMC importance-weight underflow `NaN`, exact-fit rejection, proposal-kernel mismatch, and degenerate `kde()`/`mode`** (`services/analysis/inference/ABCSMC.ts`, `services/analysis/inference/posteriorAnalysis.ts`; regression test: `tests/services/abcSmcNumericalStability.spec.ts`):
     - `abcSMC` computed `Math.exp(logWeight)` directly before normalization (underflowing to `0 / 0 = NaN` when regularized high-dimensional kernels yielded large `logKernelSum`), rejected exact zero-distance fits via `dist >= epsilon` when `epsilon === 0`, perturbed particles with unregularized `cov` instead of the regularized Cholesky factor `L`, and computed out-of-range `mode = minVal + 0.5` when all particles were identical. `kde()` divided by `0` when all samples were identical (`actualH === 0`) or `nPoints === 1`.
     - Normalized particle weights in log-space using `maxLogWeight` shift, changed acceptance to `dist <= epsilon`, passed `L` directly into `perturbParticle`, returned `minVal` as `mode` for constant samples, and added a positive bandwidth floor and `nPoints === 1` guard in `kde()`.
  3. **Sparse/unsorted experimental data and out-of-bounds log-encoding in `fitParameters`** (`services/analysis/paramFitter.ts`; regression test: `tests/services/paramFitterEdgeCases.spec.ts`):
     - `fitParameters` inspected only `experimentalData[0].values` for observable names (silently dropping later-appearing observables in sparse tables), coerced missing per-timepoint values to `0` (`?? 0`) in SSE/`totalPoints`, computed `tEnd` from the last array entry without sorting by time, passed `n_steps = 0` for single-timepoint endpoint data, and passed unclamped `b.initial <= 0` into `Math.log` when `b.min > 0` (`-Infinity`/`NaN`).
     - Sorted a copy of `experimentalData` by ascending `time`, collected observables across all rows, skipped `undefined` observations in SSE/`ssTot`/`totalPoints`, enforced `nSteps >= 1`, and clamped `b.initial` into `[b.min, b.max]` before log-space encoding.
  4. **Unabortable worker analyses, missing Cancel buttons, and stale-run overwrites in `ABCSMCTab`, `ProfileLikelihoodTab`, and `TemporalAnalysisTab`** (`components/tabs/ABCSMCTab.tsx`, `components/tabs/ProfileLikelihoodTab.tsx`, `components/tabs/TemporalAnalysisTab.tsx`; regression test: `tests/ui/AnalysisTabsAbortLifecycle.spec.tsx`):
     - All three tabs lacked ref-tracked `AbortController` + run-generation guards and Cancel buttons for their async worker analysis calls, allowing model/results switches or unmounts to leave worker analyses running unaborted and overwrite the new view's state on late completion.
     - Added ref-tracked `AbortController` + `runGenerationRef` lifecycle cleanup on model/results change and unmount, guarded all post-await state updates, and wired live `Cancel` controls while running.
- **Probed Clean**:
  - `npm run test:tool-init` live browser BNG3 runtime safety check (`ode`, `ssa`, `nf` all initialized cleanly with 0 runtime errors).
  - `services/analysis/AnalyzeResiduals.ts` and `services/analysis/fitDiagnostics.ts`.
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS
  - `npm run test:fast`: PASS (117/117 files, 1,069/1,069 tests)
  - `npx vitest run --config vitest.full.config.ts tests/bng3-analysis-interchange-parity.spec.ts tests/ssa-correctness.spec.ts`: PASS (2/2 files, 11/11 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` OK)

---

## 2026-12-24

Branch `fix/daily-redteam-2026-12-24` targets `main` at `ff9a96e7`. No red-team PR was open, so this does not stack on an earlier one. Checked for duplicates against open PRs #1211 (Trajectory Explorer) and #1212 (perf/UX). Lane 1 (WASM solver and WebWorker lifecycle) was the only lane not hunted in the previous two runs.

### Reproductions and fixes

1. **What-If comparisons dropped authored protocol phases.** `bnglService.simulateWithSourceOverrides` always ran one ODE phase from t = 0. For a model that simulated to t = 5, called `setConcentration("A()",100)` and continued to t = 10, the base run returned 11 rows. The comparison returned only 6 rows, ending at t = 5, so the panel's index-based merge had no comparison values after the concentration step. When the source matches the active parsed model, the service now uses the same cached `simulate` path as the base run. The comparison overrides are layered on the retained slider overrides and are not retained afterwards. With k unchanged, the comparison now matches the base run point for point. With k doubled, it gives 100·e^(−0.4·5) at t = 10. See `tests/services/comparisonSourceOverrides.spec.ts` (real BNG3 WASM). The local `BNG2.pl` oracle could not run because `run_network` is missing. The expected values are analytic.
2. **Aborting one caller cancelled a shared model-cache request.** `prepareModel` shares one `cache_model` request across concurrent callers, such as a main run alongside a slider or What-If solve, but it posted the request with the first caller's `AbortSignal`. Cancelling the main run therefore rejected the concurrent solve with `AbortError`. The shared request is now posted without a caller signal, keeping its timeout, and each caller's wait is aborted independently. See `tests/services/prepareModelSharedAbort.spec.ts`.

### Found, not fixed (needs upstream BNG3)

- When a multi-phase stochastic protocol runs in BNG3's `authored` mode, the explicit `seed` is ignored. `session_run_actions` has no seed override in that mode (`cpp/host/host_finite.cpp`, `handleSessionRunActions`). Two Trajectory Explorer ensembles run with `seed: 42` on a two-phase SSA model gave different trajectories. Members still differ within an ensemble, but results cannot be reproduced. This needs a BNG3 host-contract change: a seed override in `authored` mode.

### Probed

- `BnglWorkerPool`: abort and replace, shared-memory ensemble slots and seed offsets in `one_phase` mode. No new issues beyond those fixed on 2026-12-21.
- Persistent-session compartment overrides: a test with a zero-order synthesis rule showed no volume effect for a `compartment_overrides` change. It was inconclusive and is not reported as a bug.

### Verification

- Type-check, changed-file ESLint (0 errors), suppression budget and dead-code ratchet passed.
- Fast suite: 125 files, 1,132 tests passed. Full safe suite: 91 files, 923 tests passed.
- Quick build and `build:verify` passed (97 chunks, 7 BNG3 WASM artifacts, 0 legacy). The Chromium BNG3 smoke test passed.

---

## 2026-12-25

Branch `fix/daily-redteam-2026-12-25` targets `main` at `e57a702d`. No red-team PR was open, so this does not stack on an earlier one. Checked for duplicates against open PRs #1215 (Run-button seed and tolerance inputs) and #1216 (perf/UX). The previous two runs covered lanes 1, 3 and 4, so this run took lane 2 (parser and serialization: the editor's parameter-slider parser) and lane 5 (visualization: Compact Rules and contact-map rule overlays).

### Reproductions and fixes

1. **Parameter sliders misread BNG2 parameter syntax.** `parseParameters` (`src/utils/bnglManipulation.ts`) took `parseFloat` of the second token. For `kr 2*kf` it showed a slider at 2, and dragging rewrote the line to `5*kf`, which changed a coefficient inside the expression. `kd 1e-3/60` was shown as 0.001. The `name = value`, `name=value`, indexed (`1 kcat 4`) and labelled (`lbl: Km 7e2`) forms that BNG2's `ParamList::readString` accepts got no slider at all. Only numeric-literal parameters are now slider-editable, using the BNG2 line grammar. `ParameterPanel` now uses the shared literal rewriter instead of its own regex. The `@ts-nocheck` in the file was removed. See `tests/utils/parameterSliderGrammar.spec.ts`.
2. **Crosslinking bonds were missing from Compact Rules and rule overlays.** `extractBonds` keyed bonds only by endpoint type. A rule that adds a second bond of a type already present, such as FceRI crosslinking `Lig(l!1,l).Rec(a!1) + Rec(a) -> Lig(l!1,l!2).Rec(a!1).Rec(a!2)`, showed no bind in Compact Rules and no added bond in the overlay's reaction center. The reverse rule showed no unbind. `BondInfo` now records a count for each side, and `compactRuleBuilder` and `buildRuleOverlays` compare those counts. This is the same multiplicity problem fixed in `arGraphBuilder` on 2026-12-19. See `tests/visualization/bondMultiplicity.spec.ts`.
3. **State changes on repeated component names were dropped.** `detectStateChanges` stored one state for each component name. For `R(Y~0,Y~0) -> R(Y~P,Y~0)` the last copy of `Y` overwrote the first, so the phosphorylation did not appear in Compact Rules or in the overlay's state transitions, which feed the influence graph. A state is now kept for each copy, and copies are compared in order of appearance. See `tests/visualization/stateChangeRepeatedSites.spec.ts`.

### Probed

- `src/utils/experimentalData.ts` CSV overlay parser and `src/utils/download.ts` CSV writer: the round trip for app-exported tables is consistent. No Medium+ issue found.
- `services/visualization/regulatoryGraphBuilder.ts`: has no callers in the app (`networkGraphPayload.ts` defines its own builder), so it was not pursued.

### Verification

- Type-check, suppression budget and dead-code ratchet passed. Changed-file ESLint found 0 errors. Workspace lint still reports 166 errors, all in files this PR does not touch.
- Fast suite: 131 files, 1,162 tests passed.
- Quick build and `build:verify` passed (103 chunks, 7 BNG3 WASM artifacts, 0 legacy).

---

## 2026-12-26

- **Branch / Base**: `fix/daily-redteam-2026-12-26` (base: `fix/daily-redteam-2026-12-25`, previous stacked PR: `#1217`; deduplicated against open PRs `#1215`–`#1223`)
- **Hunted Lanes** (not hunted in the previous two runs, 2026-12-24 and 2026-12-25):
  1. **Lane 3 — Interactive Analysis Panels & UI State** (`components/tabs/FluxAnalysisTab.tsx`, `components/tabs/NetworkAnalysisTab.tsx`, `components/tabs/ParameterScanTab.tsx`, `components/tabs/SteadyStateTab.tsx`, `components/tabs/FIMTab.tsx`, `components/tabs/SobolSensitivityTab.tsx`)
  2. **Lane 4 — Analysis Services, Optimizers, Workspace Persistence & Tool-Init Contracts** (`services/analysis/optimization/projectedNM.ts`, `services/analysis/optimization/sbplx.ts`, `services/workspace/autoSaveController.ts`, `scripts/tool_init_safety_check.mjs`)
- **Verified Fixes (4)**:
  1. **Inverted log-barrier, collapsed upper-bound simplex, and abort bugs in `projectedNM`** (`services/analysis/optimization/projectedNM.ts`; regression test: `tests/services/projectedNMEdgeCases.spec.ts`):
     - When `barrierStrength > 0`, exact boundary points (`distLo <= 0 || distHi <= 0`) skipped the barrier penalty (`0`) while all interior points paid a strictly positive penalty `-barrierStrength * (ln(distLo/range) + ln(distHi/range))`, actively pulling solutions onto the boundary instead of repelling them; now returns `Infinity` on bounds when a barrier is active.
     - Starting at an upper bound (`x0[i] === ub[i]`) clamped `simplex[i + 1][i] + step` back onto `ub[i]`, collapsing the simplex and triggering immediate false convergence; now steps inward when the positive step is clipped by the upper bound.
     - Zero-initialized `fVal` returned unevaluated `0` fitness on abort during initial simplex construction, and `shrink()` ignored `AbortSignal` while over-counting `nEval`; now fills `fVal` with `Infinity`, checks `signal?.aborted` during reflection/contraction/shrink, and returns exact evaluation counts.
  2. **Missing generated species, duplicate reaction keys/chart collisions, and CRNT-coupled failure in `FluxAnalysisTab`** (`components/tabs/FluxAnalysisTab.tsx`; regression test: `tests/ui/FluxAnalysisTabRedteam.spec.tsx`):
     - The Focus Species dropdown listed only seed species (`model.species`), omitting species generated during network expansion; now includes the deduplicated union of seed species, `results.expandedSpecies`, and reactants/products from the expanded reactions.
     - Multiple concrete reactions expanded from the same rule share `rxn.name`, causing duplicate React keys (`key={f.reactionName}`) and Recharts Y-axis category collisions; now keys rows by index-scoped `reactionKey` and disambiguates duplicate rule labels (`Name (#1)`, `Name (#2)`).
     - Passed an `AbortController` signal to `bnglService.analyze` / `getPreparedNetwork` (aborted on time-point/model switch or unmount) and decoupled optional `crnt` analysis so a CRNT error no longer discards valid integrated reaction fluxes.
  3. **Stale async overwrite and missing cancellation in `NetworkAnalysisTab`** (`components/tabs/NetworkAnalysisTab.tsx`; regression test: `tests/ui/NetworkAnalysisTabRace.spec.tsx`):
     - `runAnalysis` auto-ran on `[model, graphType]` changes without an `AbortController` or generation guard, letting slower prior `exportText`/`generateNetwork`/`analyseNetwork` calls overwrite `result`, `currentPayload`, `expandedReactionModel`, `error`, and loading state after switching graph types or models.
     - Wired ref-tracked `AbortController` + `runGenerationRef` cancellation and stale-completion guards across all worker calls, model/graphType switches, and unmount.
  4. **Silent loss of `forceOverwrite` ("Keep Mine") when queued behind an in-flight write in `AutoSaveController`** (`services/workspace/autoSaveController.ts`; regression test: `tests/workspace/autoSaveForceOverwrite.spec.ts`):
     - `queuedAfterFlight` stored only a raw `string` and hardcoded `currentForce = false`, downgrading a queued `forceOverwrite` to a normal conflict-checked write and deleting it if the in-flight write triggered `pausedForConflict`.
     - Stored `{ content, force }` entries in `queuedAfterFlight` so an explicit `forceOverwrite` clears conflict pause and completes after the in-flight write settles.
- **Probed Clean**:
  - `parameterScanWithBng3` 2D grid indexing (`grid[obs][yi][xi]` matches `(xValues[xi], yValues[yi])` against real BNG3 WASM).
  - `npm run test:tool-init` live browser BNG3 runtime safety check (`ode`, `ssa`, `nf` all OK, 0 runtime console errors).
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors across all 8 modified/added `.ts`/`.tsx` files)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched)
  - `npm run test:fast`: PASS (135/135 files, 1,171/1,171 tests)
  - `npx vitest run --config vitest.full.config.ts tests/services/projectedNM.spec.ts tests/services/projectedNMEdgeCases.spec.ts`: PASS (2/2 files, 11/11 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (103 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy)
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` OK, 0 runtime console errors)

---

## 2026-12-27

- **Branch / Base**: `fix/daily-redteam-2026-12-27` (base: `fix/daily-redteam-2026-12-26`, previous stacked PR: `#1224`; deduplicated against all open PRs `#1215`–`#1231`)
- **Hunted Lanes** (not hunted in the previous two runs, 2026-12-25 and 2026-12-26):
  1. **Lane 1 — WASM Solver & WebWorker Lifecycle** (`services/bng3Loader.ts`, `services/bnglWorker.ts`, `services/bnglService.ts`, `services/BnglWorkerPool.ts`, `services/workerResultTransport.ts`)
- **Verified Fixes (4)**:
  1. **Dropped `print_functions` columns in BNG3 simulation results** (`services/bng3Loader.ts`, `services/bnglWorker.ts`; regression test: `tests/services/bng3PrintFunctions.spec.ts`):
     - When a model requested `print_functions=>1` in an authored `simulate(...)` action or `options.print_functions = true`, `bng3_finite` computed and returned a column-major `functions` buffer, but `mapHostResponseToSimulationResults` only read `time`, `observables`, `species`, and `firing_log`, silently dropping every function column (diverging from native BNG3 `.gdat` output).
     - Merged the `functions` buffer into `headers`, `data`, and `dataBySuffix` when `print_functions` is explicitly active (keeping `headers` unchanged when `print_functions` is not enabled, even when commented out in BNGL). Verified values against native BNG3 Python (`_bionetgen_cpp`) `.gdat` oracle.
  2. **Dropped `maxAgg`/`maxStoich` limits, double network expansion, and skipped rule expansion in `generate_network` and `get_prepared_network`** (`services/bng3Loader.ts`, `services/bnglWorker.ts`; regression test: `tests/services/workerGenerateNetworkLimits.spec.ts`):
     - `generate_network` ran `generateNetworkWithBng3` (with `maxAgg`, without `maxStoich`) and then opened a second BNG3 session via `exportTextWithBng3({ format: 'net', generateNetwork: true })` without `maxAgg`/`maxStoich`, causing bounded polymerization models (e.g., `maxAgg: 3`) to explode with `EXPANSION_ERROR` or return unbounded networks while expanding twice.
     - `get_prepared_network` gated expansion on `(prepared.reactions?.length ?? 0) === 0`, which was always `false` for `parseBNGL` outputs (which populate unexpanded pattern-level `reactions`), skipping BNG3 network expansion and dropping `model.networkOptions` limits.
     - Added single-session `generateNetworkAndExportNetWithBng3` and forwarded `maxAgg`/`maxStoich` through `exportTextWithBng3`, `generate_network`, and `get_prepared_network` (and reused `expandedCachedModels` when no overrides are active).
  3. **Zeroed expression-rate constants and dropped `$` constant-species flags in `parseGeneratedNetIntoModel`** (`services/bnglWorker.ts`; regression test: `tests/services/workerNetRateParsing.spec.ts`):
     - BNG3 and `BNG2.pl` emit synthetic `rateLawN`/`_rateLawN` entries in `.net` `begin parameters` for non-atomic rule rates (e.g., `k1+k2`, `(k1+k2)*0.5`), but `parseGeneratedNetIntoModel` skipped `begin parameters` and only split flat `*`/`/` expressions, turning every compiled expression rate into `rateConstant: 0`, and omitted `isConstant: true` on `$` fixed species.
     - Parsed `.net` `begin parameters` into the evaluation map, evaluated parameter/seed/reaction expressions via `evaluateParameterExpression`, and preserved `isConstant: true` for `$` species (matching `parseBNGL`).
  4. **Explicit `method: 'nf'` on mixed-method models silently running `bng3_finite`, and Auto single-phase mode ignoring option overrides** (`services/bnglWorker.ts`; regression test: `tests/services/workerMethodDispatch.spec.ts`):
     - `isNF = effectiveMethod === 'nf' && !hasMixedMethods` evaluated to `false` when a user explicitly selected NFsim on a mixed-method model, silently routing the run through `bng3_finite` (`network_free: false`, executing finite phases) instead of `bng3_nf`.
     - `singlePhaseUnmodified` omitted `sparse`, `poplevel`, `print_functions`, and `steadyStateTolerance`, keeping single-phase Auto runs in `mode: 'authored'` and discarding explicit UI overrides such as `sparse: true` (`cvode` instead of `cvode_sparse`).
     - Routed explicit `method: 'nf'` to `bng3_nf` regardless of authored mixed-method phases and checked `sparse`, `poplevel`, `print_functions`, and `steadyStateTolerance` in `singlePhaseUnmodified`.
- **Found, Not Fixed (Upstream BNG3 WASM)**:
  - The pinned `bng3_finite.wasm` (`b7f15db62e4a76ab2685366e871ea80256fc9b3c`) ignores 3D compartment volume scaling (`V_cell = 2.0`, `compartment_overrides`) during ODE integration of bimolecular `@CP:A(b) + @CP:B(a) -> @CP:A(b!1).B(a!1)` (`98.0392` vs native BNG3 C++ `96.1538` and `.net` `0.5*kf`). Needs an upstream BNG3 WASM refresh.
  - `session_generate_network` in the pinned `bng3_finite.wasm` honors authored `generate_network({max_stoich=>{A=>3}})` and request `max_agg`, but ignores request-level `max_stoich` JSON overrides; `julesplayground` now forwards `max_stoich` cleanly so it will take effect once upstream BNG3 WASM wires it.
- **Probed Clean**:
  - `Bng3WorkerSessionManager` persistent session state reset across repeated runs for generated non-seed species, `species_overrides`, parameter-driven seed species (`A0`), derived parameters (`k_eff = 2*k`), multi-phase `setParameter`/`setConcentration`, and recovery after a failed `YIELD_NF_PHASE`.
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors across all 6 modified/added `.ts` files)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched)
  - `npm run test:fast`: PASS (139/139 files, 1,185/1,185 tests)
  - `npm run test:full:safe`: PASS (102/102 files, 961/961 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (103 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy)
  - `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (1/1 in Chromium)

---

## 2026-12-28

- **Branch / Base**: `fix/daily-redteam-2026-12-28` (base: `fix/daily-redteam-2026-12-27`, previous stacked PR: `#1232`; deduplicated against all open PRs `#1215`–`#1235`)
- **Hunted Lanes** (not hunted in the previous two runs, 2026-12-26 and 2026-12-27):
  1. **Lane 2 — BNGL Parser, Serialization & SBML/Export Round-Trip** (`services/parseBNGL.ts`, `services/bngl/petabImport.ts`, `services/bngl/actionParser.ts`, `services/exportSedML.ts`, `services/exportOMEX.ts`, `src/utils/shareUrl.ts`, `src/services/routing/urlStateCodec.ts`)
  2. **Lane 5 — Visualization & Graph Components** (`src/services/figure/FigureExporter.ts`, `services/bngl/patternTokens.ts`, `services/bngl/reactionGraph.ts`, `services/networkGraphPayload.ts`, `services/visualization/applyCytoscapeRuleOverlay.ts`)
- **Verified Fixes (4)**:
  1. **BNG2 grammar parity and `^` exponentiation failures in `parseBNGL`** (`services/parseBNGL.ts`; regression test: `tests/parser/parseBNGLGrammarParity.spec.ts`):
     - `begin parameters` converted `^` to `**` before calling `SafeExpressionEvaluator.evaluateConstant` (which rejects `**` with `Unsupported binary operator: **`), silently zeroing every parameter expression using `^` (e.g., `2^3`, `a^2`, `10^-3`), dropped/zeroed valid BNG2 `ParamList::readString` syntax (`kon = 3`, `koff=0.25`, `1 kcat 4`, `lbl: km 0.5`), resolved forward references prematurely to `0`, and substituted negative values without parentheses.
     - `begin compartments` called `parseFloat(parts[2])`, replacing parameterized/expression compartment sizes (`EC 3 V_ec`, `CP 3 2 * V_ec PM`) with `1.0`.
     - `begin functions` left optional `=` separators attached to the function body (`= kon * Atot`), and `begin reaction rules` misclassified `exclude_products(...)`/`include_products(...)` as molecule products (dropping the rate) and left `MoveConnected` attached to the rate string (dropping reactions from `model.reactions`).
     - Aligned parameter, compartment, function, and rule-modifier parsing with `BNG2.pl` (`ParamList.pm`, `CompartmentList.pm`, `Function.pm`, `RxnRule.pm`) and verified against local `BNG2.pl`.
  2. **Leading-empty TSV column shift and false rejection of blank optional PEtab columns** (`services/bngl/petabImport.ts`; regression test: `tests/services/petabImportEdgeCases.spec.ts`):
     - `parseTSV` trimmed leading and trailing characters with `charCodeAt <= 32`, which stripped `\t` (ASCII 9) from rows whose first column was empty (e.g., `preequilibrationConditionId` or `parameterName`), shifting every column left by one and corrupting/rejecting valid PEtab TSVs.
     - `parseObservables`, `parseParameters`, and `parseMeasurements` used `??` on empty-string cells (`""`) produced by `parseTSV`, preventing PEtab spec defaults (`lin`, `normal`, `1`, `observableId`, `'default'`) from applying when optional columns were present and blank.
     - Preserved leading/trailing tabs for tab-delimited files (determining delimiter from the header) and switched blank optional field fallbacks to `||`.
  3. **Invalid PostScript in EPS figure export, blackened transparent RGB exports, and ignored `px`/unitless SVG dimensions** (`src/services/figure/FigureExporter.ts`; regression test: `tests/services/figure/FigureExporterRedteam.spec.ts`):
     - `exportEPS` emitted `{currentfile 3 mul string readhexstring pop} false 3 colorimage`, attempting to multiply the `currentfile` file handle by `3` and failing in Ghostscript 10.08.0 with `Error: /typecheck in --colorimage--` (exit code 1). Replaced with `/picstr ${wPx * 3} string def` + `{currentfile picstr readhexstring pop}`. Verified exit code 0 in Ghostscript 10.08.0.
     - `exportTIFF`, `exportPDF`, and `exportEPS` stripped alpha directly from transparent canvases (`[0, 0, 0, 0]` -> solid black); composited opaque RGB formats over white (`#ffffff`) while keeping PNG alpha intact.
     - Scoped `extractSVGDims` to the opening `<svg ...>` tag and added `px`/unitless `width`/`height` parsing before falling back to hardcoded `178mm x 120mm`.
  4. **Missing reverse edges on bidirectional rules, broken `@Comp::`/`$` pattern parsing in graph builders, and state/compartment key collisions in Cytoscape rule overlays** (`services/bngl/patternTokens.ts`, `services/bngl/reactionGraph.ts`, `services/visualization/applyCytoscapeRuleOverlay.ts`; regression test: `tests/visualization/graphPayloadAndOverlay.spec.ts`):
     - `patternTokens.ts` stripped only single-colon `@Comp:` prefixes and never stripped fixed-species `$` prefixes (producing `:A` / `$A` that failed molecule lookups across `buildMolecularGraph`, `buildRegulatoryGraph`, `UnreachableRules`, and `bnglLinter`), and failed on bond-before-state components (`s!1~P`).
     - `buildDirectedReactionGraph` ignored `isBidirectional`, dropping reverse edges (`products -> reactants`) from `buildRegulatoryGraph` for reversible rules.
     - `applyCytoscapeRuleOverlay` indexed all parented nodes into `molCompToNodes` rather than only `component` nodes under `molecule` parents, causing state nodes (`comp.state`) and compartmentalized molecules (`Comp.Mol`) to collide with `Mol.Comp` keys and highlight untouched molecules as `.rule-center`, and only un-dimmed 2 ancestor levels instead of `node.ancestors()`.
- **Probed Clean**:
  - `tests/shareUrl.spec.ts` and `tests/urlStateCodec.spec.ts` (27/27 tests passing).
  - `services/exportSedML.ts` and `services/exportOMEX.ts` method normalization and provenance handling.
  - Note: `npm run test:share-link` timed out on `page.waitForFunction` in `scripts/playwright_share_link_test.mjs:133` (touches `App.tsx`, which is actively modified by open PR `#1233`; left untouched to avoid merge conflicts).
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors across all 10 modified/added `.ts` files)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched)
  - `npm run test:fast`: PASS (143/143 files, 1,198/1,198 tests)
  - `npm run test:full:safe`: PASS (106/106 files, 974/974 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (103 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy)
  - `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (1/1 in Chromium)
  - Independent oracles: `BNG2.pl` EXIT 0 on test BNGL model; Ghostscript 10.08.0 (`gs -dBATCH -dNOPAUSE -dSAFER -sDEVICE=nullpage`) EXIT 0 on fixed EPS output (vs `/typecheck` EXIT 1 before fix).

---

## 2026-12-29

- **Branch / Base**: `fix/daily-redteam-2026-12-29` (base: `fix/daily-redteam-2026-12-28`, previous stacked PR: `#1236`; deduplicated against all open PRs `#1215`–`#1243`)
- **Hunted Lanes** (not hunted in the previous two runs, 2026-12-27 and 2026-12-28):
  1. **Lane 3 — Interactive Analysis Panels, Workspace Persistence & Version History State** (`services/workspace/workspaceManager.ts`, `services/workspace/autoSaveController.ts`, `services/historical/ModelVersionTracker.ts`, `services/versionHistoryStore.ts`, `components/tabs/ModelExplorerTab.tsx`)
  2. **Lane 4 — Analysis Services, Dynamic Observables, Optimizers & Tool-Init Contracts** (`services/bngl/dynamicObservable.ts`, `services/analysis/optimization/sbplx.ts`, `services/analysis/ProfileLikelihood.ts`, `services/analysis/SobolSensitivity.ts`, `services/analysis/regularization.ts`, `scripts/tool_init_safety_check.mjs`)
- **Verified Fixes (4)**:
  1. **Silent manual-save drop with auto-save disabled, orphaned directory-rename auto-saves, and concurrent external-edit/tab races in `WorkspaceManager`** (`services/workspace/workspaceManager.ts`, `services/workspace/autoSaveController.ts`; regression test: `tests/workspace/workspaceManagerRedteam.spec.ts`):
     - `saveNow()` called `autoSave.flush(path)`, which is a no-op whenever no debounced timer is pending—causing explicit manual saves (Cmd+S) to silently do nothing when `autoSaveEnabled === false` or when retrying after a transient write error (`saveState === 'error'`). Added `AutoSaveController.save(path, content)` (preserving per-file serialization and conflict guards) and routed dirty/errored tabs through it in `saveNow()`.
     - `renameEntry` only flushed/cancelled `oldNorm` instead of nested open tabs under `${oldNorm}/`, allowing armed child auto-save timers to fire post-rename and resurrect old paths while losing pending edits; it also failed to remap `expandedDirs` (and `deleteEntry` leaked deleted directory entries in `expandedDirs`).
     - `checkActiveFileExternalChange` evaluated `isClean` against a stale pre-`await` tab snapshot and never verified `this.provider === provider`, silently overwriting local edits typed while `readFile` was in flight; concurrent `openFile` calls on the same path also pushed duplicate tabs into `openTabs`. Fixed both with post-await provider/live-tab checks and deduplication.
  2. **Broken math function calls and tight binary operators in `dynamicObservable`** (`services/bngl/dynamicObservable.ts`; regression test: `tests/services/dynamicObservableExpressions.spec.ts`):
     - `TOKEN_CANDIDATE_REGEX` greedily attached `(?:\([^)]*\))?` to math function names (`sqrt`, `log`, `exp`, `max`, etc.), parsing `sqrt(A_tot)` and `exp(-kd * time)` as BNGL molecule patterns (matching 0 species and evaluating to `0`) and breaking nested calls like `log(A(b~p))` with unbalanced parentheses.
     - `*` inside `[A-Za-z0-9_*]*` merged tight multiplication (`A_tot*2`, `A(b~p)*B(a)`) into invalid molecule names, and leading `[-+]?` on numeric tokens swallowed binary `-`/`+` (`A(b~p)-1`), triggering adjacent-token syntax errors.
     - Replaced the monolithic regex with `scanExpressionTokens` so math function calls emit only their identifier (leaving argument expressions to be scanned normally), standalone `*` molecule wildcards remain intact without absorbing binary `*`, unsigned number tokens leave binary `+`/`-` as operators, and `validateObservablePattern` checks global parenthesis balance.
  3. **Premature false convergence before step shrinking and `AbortSignal` violations in `sbplx`** (`services/analysis/optimization/sbplx.ts`; regression test: `tests/services/sbplxRedteam.spec.ts`):
     - When a cycle failed to improve any subspace (e.g., oversized `initialStep` on a narrow basin), `sbplx` set `delta = 0` and halved `step *= 0.5`, then on the next iteration immediately triggered `Math.abs(prevFx - fx) < ftol` (`0 < ftol`) and `paramChangeNorm(delta, n) < xtol` (`0 < xtol`), returning `converged: true, stopReason: 'converged_f'` at the unimproved starting point without ever exploring the shrunk step sizes.
     - Pre-aborted signals still invoked `f(x0)`, and mid-run aborts inside `nelderMead` still incremented `iter`, emitted `onProgress`, and misreported `stopReason: 'maxeval'` at the `maxEval` boundary.
     - Tracked `improvedInCycle` so non-improving cycles continue shrinking until `max(|step|) < max(xtol, 1e-12)`, returned immediately before `f(x0)` when pre-aborted, and returned `'aborted'` immediately after any aborted subspace run.
  4. **Broken reversible/multi-token rule diffing, ignored `compartments`/`functions` sections, and commented block headers in `ModelVersionTracker`** (`services/historical/ModelVersionTracker.ts`; regression test: `tests/services/modelVersionTrackerDiff.spec.ts`):
     - `parseRules` and `diffMaps` split rules at the final whitespace token (`lastIndexOf(' ')` / `slice(0, -1)`), embedding forward rates into unnamed reversible rule keys (`A + B <-> C kf, kr` -> removed + added on forward-rate edit) and misclassifying named reversible, multi-token, or modifier-annotated rate edits as `'pattern change'`.
     - `extractSection` compared `begin <section>` / `end <section>` without stripping inline `#` comments, silently skipping entire commented sections, and `parseBNGL` omitted `begin compartments` and `begin functions` (plus keyed indexed parameters `1 kf 0.1` under `'1'`).
     - Added top-level `splitRulePatternAndRate` separating `+`-delimited products from trailing rates/modifiers, stripped inline comments before matching section delimiters, parsed `compartments` and `functions`, and stripped optional numeric parameter indices.
- **Probed Clean**:
  - `npm run test:tool-init` live browser BNG3 runtime safety check (`ode`, `ssa`, `nf` all OK, 0 runtime console errors).
  - `services/trajectoryEmbedding.ts` feature scaling and normalization.
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors across all 9 modified/added `.ts` files)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched)
  - `npm run test:fast`: PASS (147/147 files, 1,210/1,210 tests)
  - `npx vitest run --config vitest.full.config.ts tests/services/sbplx.spec.ts tests/services/sbplxRedteam.spec.ts`: PASS (2/2 files, 10/10 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (103 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy)
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` OK, 0 runtime console errors)

---

## 2026-12-30

- **Branch / Base**: `fix/daily-redteam-2026-12-30` (base: `fix/daily-redteam-2026-12-29`, previous stacked PR: `#1244`; deduplicated against all open PRs `#1215`–`#1247`)
- **Hunted Lanes** (not hunted in the previous two runs, 2026-12-28 and 2026-12-29):
  1. **Lane 1 — WASM Solver & WebWorker Lifecycle** (`services/bnglWorker.ts`, `services/bnglService.ts`, `services/BnglWorkerPool.ts`, `services/bng3Loader.ts`, `services/workerResultTransport.ts`)
- **Verified Fixes (4)**:
  1. **Discarded BNG3 per-node centrality and community vectors in `analyse_network`** (`services/bnglWorker.ts`; regression test: `tests/services/workerNetworkMetrics.spec.ts`):
     - `analyse_network` requested `network_metrics` with `compute_centrality: true` from `bng3_interchange.wasm`, which computes and returns `betweenness`, `closeness`, `pagerank`, `localClustering`, and `communityIds`, yet `services/bnglWorker.ts` hardcoded all five arrays to `[]`. As a result, `NetworkAnalysisTab` hid per-node centrality/community columns (`hasPerNodeCentrality` always `false`), broke default `pagerank` sorting, and exported all-zero centrality/community columns.
     - Extended the `bng3Metrics` type and mapped all five vectors safely into `IgraphAnalysisResult`, verified against exact analytical graph centrality values on undirected triangle+tail and disconnected graphs.
  2. **Zero-row Auto-mode simulations for models with non-simulate authored actions** (`services/bnglWorker.ts`; regression test: `tests/services/workerAutoNonSimulateActions.spec.ts`):
     - When a valid BNGL model contained non-simulate actions (such as `generate_network({overwrite=>1})` or `generate_network` + `setParameter`) without any `simulate*` action (`phases.length === 0`), running in Auto mode (`method: 'default'`) set `hasAuthoredActions = true` (`mode: 'authored'`), causing `bng3_finite` to execute only the non-simulate actions and return `0` trajectory rows (`data: []`).
     - Gated `hasMultiStageProtocol` and the `phases.length === 0` authored-mode fallback on `hasAuthoredSimulateAction` (`phases.length > 0 || actions.some(/^simulate(?:_|$)/i)`), so non-simulate action models run `mode: 'one_phase'` and return full trajectories.
  3. **Persistent-session `compartment_overrides` leak, unpartitioned overrides across BNG3 worker endpoints, and silent zero-row NFsim `run_actions` routing** (`services/bnglWorker.ts`, `services/bnglService.ts`; regression test: `tests/services/workerOverridesAndNfRouting.spec.ts`):
     - `runWithPersistentSession` applied `compartment_overrides` via `sessionUpdate`, while subsequent runs only invoked `resetParameters`/`resetConcentrations` (which do not restore compartment volumes), permanently leaking overridden compartment sizes across subsequent runs on the same cached model. Isolated runs carrying `compartmentOverrides` into one-shot `runFiniteActionsWithBng3` sessions.
     - `run_actions`, `bng3_eval_observable`, `bng3_parameter_scan`, `bng3_export_text`, `bng3_interchange_export`, and `bng3_analyze` passed `parameterOverrides` straight to BNG3 without calling `partitionModelOverrides` (crashing with `[OVERRIDE_ERROR] Unknown parameter override` on seed-species or compartment overrides) and dropped explicit `speciesOverrides`/`compartmentOverrides` on several endpoints. Added `resolvePartitionedWorkerOverrides` and routed all three buckets across all six handlers while still failing loudly on genuinely unknown override keys.
     - `BnglService.simulateWithSourceOverrides` (when `bnglSource !== retainedSource`) cast `method: 'nf'` onto `FinitePhaseOptions` and dropped finite/NF options, causing `bng3_finite` to return `0` rows silently. Routed `one_phase` `method: 'nf' | 'nfsim'` in `run_actions` through `runNfWithBng3` with partitioned overrides and forwarded the full option set from `simulateWithSourceOverrides`.
  4. **`BnglService.prepareModel` cache leak across worker restarts, stale `modelId` propagation, and `BnglWorkerPool` sweep/ensemble fail-fast & `workerIdx` initialization** (`services/bnglService.ts`, `services/BnglWorkerPool.ts`; regression test: `tests/services/workerLifecycleAndPoolResilience.spec.ts`):
     - When `restart()` fired while `prepareModel` awaited `release_model`, the `try/catch` swallowed `'Restarting'` and posted a leaked `cache_model` onto the newly spawned worker; `evalObservable`, `parameterScan`, `exportText`, `interchangeExport`, and `analyze` also sent stale `lastCachedModelId` after `parse()` or alongside an explicit different `bnglSource`, and pre-aborted signals in `postMessage` sent spurious `cancel` messages. Guarded `prepareModel` against worker-instance changes (`targetWorker !== this.worker`) and gated `modelId` propagation via `resolveCachedModelIdForSource`.
     - `BnglWorkerPool.runParameterSweep` and `runBoundedEnsembleTasks` continued dispatching all remaining queued points on sibling workers after one worker failed; `simulate(model, options, workerIdx)` failed with `'Worker is not initialized'` when `workerIdx >= this.workers.length`; and `withPreparedModels` attempted `release_model` on already-replaced dead workers. Added shared fail-fast stop flags (preserving in-flight settle before `release_model`), range-checked lazy initialization up to `workerIdx + 1`, and skipped dead/replaced workers during cleanup.
- **Probed Clean**:
  - `mapParameterScanResponse` 2D grid indexing (`grid[obs][yi][xi]`) verified against direct BNG3 evaluations on asymmetric `3x2` scan (`a * 1 + b * 100`).
  - `Bng3WorkerSessionManager` `resetParameters` restoration of parameter-driven compartment sizes (`V_cell`) and `authored` -> `one_phase` transitions on the same persistent session.
  - `normalizeBnglSourceForFiniteOnePhase` when `setParameter` precedes `simulate(...)` (BNG3 honors overridden `phase_options.t_end`/`n_steps`).
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors across all 7 modified/added `.ts` files)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched)
  - `npm run test:fast`: PASS (151/151 files, 1,221/1,221 tests)
  - `npm run test:full:safe`: PASS (114/114 files, 997/997 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (103 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy)
  - `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (1/1 in Chromium)





---

## 2026-12-31

- **Branch / Base**: `fix/daily-redteam-2026-12-31` (base: `fix/daily-redteam-2026-12-30`, previous stacked PR: `#1248`; deduplicated against all open PRs `#1215`–`#1250`)
- **Hunted Lanes** (not hunted in the previous two runs, 2026-12-29 and 2026-12-30):
  1. **Lane 5 — Visualization & Graph Components** (`components/VisualizationPanel.tsx`, `components/InfluenceGraphViewer.tsx`, `services/visualization/computeInfluence.ts`, `services/visualization/buildRuleOverlays.ts`, `services/visualization/contactMapBuilder.ts`, `services/visualization/speciesGraphUtils.ts`)
  2. **Lane 2 — Parser, Serialization & Export Round-Trip** (`services/bngl/BNGLWriter.ts`, `services/exportSBML.ts`, `services/exportNet.ts`, `services/exportODE.ts`, `services/exportSedML.ts`, `services/exportOMEX.ts`, `services/resultsExport.ts`, `services/historical/gdatWriter.ts`)
- **Verified Fixes (3)**:
  1. **BNG3 rule-influence nodes mapped to the wrong authored rules** (`services/visualization/influenceGraph.ts`, `components/VisualizationPanel.tsx`; regression test: `tests/visualization/bng3InfluenceMapping.spec.ts`):
     - Real BNG3 `rinf` JSON numbers rule nodes in first-firing order, omits rules that never fire, and splits reversible rules (observed labels `R3, R1, _reverse__R3, R4` for a 4-rule model). The Influence view mapped node *i* to `reactionRules[i]`, so node `R3` displayed the `Phos` rule expression, `_reverse__R3` displayed the forward binding expression, and edges with missing ids were silently re-pointed at node 0.
     - Extracted `mapBng3RuleInfluenceGraph`, which resolves labels (positional `R<n>`, `_reverse__`/`__reverse__` prefixes, comma-joined origins, authored names), renders reverse nodes as `<name> (rev)` with reversed expressions, and drops edges that reference unknown node ids. Verified against real `bng3_export_text` output in the test.
  2. **Influence-graph selection highlighted both directions of a reversible rule** (`components/InfluenceGraphViewer.tsx`; regression test: `tests/ui/InfluenceGraphViewerSelection.spec.tsx`):
     - Tap selection and highlighting were keyed by `ruleIndex`, which the forward and reverse nodes share; tapping one direction selected both nodes and un-dimmed all of their edges. Selection is now keyed by graph node position (headless Cytoscape test fails pre-fix with `['rule-0','rule-1']`).
  3. **Local structural influence graph produced no edges for component-less molecules and bind/unbind pairs** (`services/visualization/ruleOverlay.ts`, `services/visualization/buildRuleOverlays.ts`, `services/visualization/computeInfluence.ts`; regression test: `tests/visualization/computeInfluenceTargetNeeds.spec.ts`):
     - Molecule tests matched only `Mol.comp` keys, so `0 -> A()`, `A() + B() -> C()`, `C() -> 0` yielded an empty graph; and a target rule's own reaction center (bonds it breaks, molecules it degrades) was excluded from what it needs, so `Bind` never activated a separate `Unbind` rule and a reversible rule's forward direction only "possibly" activated its reverse.
     - Added `testedMolecules` to reactant/product contexts and included the target's consumed bonds (`bondsRemoved`, or `bondsAdded` for reverse targets) in its needed bonds.
- **Probed Clean**:
  - `buildContactMap` with suffix/prefix compartments, cross-compartment bonds, self-bonds (`A(a!1).A(a!1)`), intramolecular bonds, `!+` wildcards, `%` labels, repeated components, and molecule-type-only models.
  - `detectStateChanges` with reordered products and reordered components.
  - SBML/NET/ODE/SED-ML/OMEX exporters (thin BNG3 interchange wrappers that forward current parameter overrides).
- **Candidates noted, not fixed (no isolated empirical repro this run)**:
  - `App.tsx` SED-ML/OMEX export handlers forward only `method`/`t_end`/`n_steps`, dropping user/model ODE `atol`/`rtol` (BNG3 OMEX `simulation_options` also ignores tolerances).
  - `gdatFromResults` writes `NaN` for `±Infinity` while `toCsvTable` preserves `Infinity`.
  - `extractAtoms` treats `A(b!+)` as a free-site atom `A.b`.
- **Verification**:
  - `npm run type-check`: PASS
  - `npx eslint` on all modified/added files: PASS (0 errors)
  - `node scripts/check-suppression-budget.mjs`: PASS (no new suppressions)
  - `npm run test:fast`: PASS (154/154 files, 1,228/1,228 tests)
  - `npm run build:quick`: PASS


---

## 2027-01-01

- **Branch / Base**: `fix/daily-redteam-2027-01-01` (base: `fix/daily-redteam-2026-12-31`, previous stacked PR: `#1251`; deduplicated against all open PRs `#1215`–`#1258` with zero file overlap)
- **Hunted Lanes** (not hunted in the previous two runs, 2026-12-30 and 2026-12-31):
  1. **Lane 3 — Interactive Analysis Panels & UI State / Search Services** (`services/analysis/ProfileLikelihood.ts`, `services/semanticSearch.ts`, `services/grammar/parser.ts`, `services/grammar/generator.ts`)
  2. **Lane 4 — Analysis Services, Static Linter & Tool-Init Contracts** (`services/bnglLinter.ts`, `services/analysis/SobolSensitivity.ts`, `services/analysis/regularization.ts`, `services/historical/provenance/*`, `scripts/tool_init_safety_check.mjs`)
- **Verified Fixes (4)**:
  1. **Scale-blind `1e6` out-of-bounds penalty, finite `1e12` crossing spikes, and single-parameter budget overcount in `ProfileLikelihood`** (`services/analysis/ProfileLikelihood.ts`; regression test: `tests/services/profileLikelihoodRedteam.spec.ts`):
     - Stepping outside nuisance bounds in `evaluateAt` returned a hardcoded `1e6 * (1 + violation^2)` penalty without simulating; whenever true SSR exceeded `1e6` (common for BioNetGen models with $10^3$–$10^5$ molecules), Nelder-Mead stepped slightly out-of-bounds to obtain a fabricated `minSSR = 1e6 << baselineSSR` and misclassified identifiable parameters as unidentifiable. Failed simulations inside `objective` also returned finite `1e12` instead of `Infinity`, leaking bogus `1e12` spikes into `bisectCrossing` points.
     - Returned `Infinity` for out-of-bounds/non-finite parameters and failed simulations, passed inward-directed `initialStep` vectors so upper-bound initializations never collapse the simplex, evaluated `crossingVal` directly at the end of `bisectCrossing` (falling back to `threshold` if non-finite), and excluded each profiled parameter from its own nuisance count in `validateConfiguration` so single-parameter profiles are no longer falsely rejected by `MAX_PROFILE_SIMULATIONS`.
  2. **False-positive `DIVISION_BY_ZERO` on decimal divisors `< 1`, broken `@Comp::` / `$` pattern parsing, and missed parameter/compartment checks in `bnglLinter`** (`services/bnglLinter.ts`; regression test: `tests/services/bnglLinterRedteam.spec.ts`):
     - `checkRateExpressions` matched `/\/\s*0\b/`, which fires between `0` and `.` on every valid rate dividing by a decimal `< 1` (`kf / 0.5`, `kr / 0.05`), reporting false `severity: 'error'` `DIVISION_BY_ZERO` diagnostics while skipping `reverseRate`.
     - `parsePattern` / `parseSingleMolecule` only stripped single-colon `@Comp:` prefixes and never stripped fixed-species `$` prefixes (and sliced inside parentheses on `@`), causing false `UNUSED_MOLECULE_TYPE` warnings and missed undefined molecule/component/state errors on valid BNG2/BNG3 `@EC::A(b)` and `@EC:$B(a)` patterns.
     - Fixed zero-divisor detection for both forward and reverse rates, supported `@Comp::` and `$` prefixes plus parenthesis-safe molecule compartment suffixes, scanned derived parameter RHS and compartment size expressions in `checkUnusedParameters`, and stopped skipping `UNDEFINED_COMPARTMENT` when no `begin compartments` block is declared.
  3. **Broken `"at site X"`, `+`-exponent scientific notation, trailing `"molecules"`/`"copies"`, dropped compartments, and invalid natural-language observables in Designer Mode** (`services/grammar/parser.ts`, `services/grammar/generator.ts`; regression test: `tests/services/designerGrammarRedteam.spec.ts`):
     - `BioParser` failed on its own suggested examples: `"Kinase phosphorylates Substrate at site Y with rate 1e+2"` captured `site: "site"` and dropped `1e+2`; `"Initialize 50 Substrate molecules"` left `"Substrate molecules"` as the species name (producing an empty `begin seed species` block); and `1e+2` / `e` were misclassified by `isNumericToken`.
     - `BNGLGenerator` silently discarded valid `COMPARTMENT` sentences, failed to prefix seed/synthesis species with the default compartment (required by `BNG2.pl`), and emitted raw English phrases like `Molecules pSub phosphorylated Substrate()`.
     - Aligned numeric/rate token patterns with `validator.ts`, added optional `site` keyword and trailing count-noun stripping, emitted `begin compartments` with default compartment prefixes on seed/synthesis species, and translated natural-language observable modifiers (`phosphorylated`, `total`, `active`, etc.) into valid BNGL patterns verified against `BNG2.pl` (`EXIT 0`).
  4. **Stale `loadError` poisoning concurrent retries, duplicate index fetches, and broken `topK <= 0` / `NaN` ranking in `semanticSearch`** (`services/semanticSearch.ts`; regression test: `tests/services/semanticSearchRedteam.spec.ts`):
     - After a transient embedder load failure set `loadError`, retries never cleared `loadError`, causing concurrent waiting callers to throw the stale error even after the retry succeeded. Concurrent `getEmbeddingsIndex()` calls also fired duplicate `fetch('model-embeddings.json')` requests, negative `topK` sliced from the end of the array instead of returning `[]`, and `NaN` cosine similarity scores corrupted sort order.
     - Cleared `loadError` on retry, deduplicated in-flight embedder and index promises, guarded `topK <= 0` / non-finite limits, and coerced non-finite similarity scores cleanly.
- **Probed Clean**:
  - `npm run test:tool-init` live browser BNG3 runtime safety check (`ode`, `ssa`, `nf` all OK, 0 runtime console errors).
  - `services/bngl/mathUtils.ts` (`jacobiEigenDecomposition` rotation sign & convergence), `services/trajectoryEmbedding.ts`, `services/historical/provenance/ProvJsonLD.ts`, `services/historical/provenance/ROCrate.ts`.
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors across all 9 modified/added `.ts` files)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched)
  - `npm run test:fast`: PASS (158/158 files, 1,245/1,245 tests)
  - `npx vitest run --config vitest.full.config.ts tests/analysis/workerMath.spec.ts`: PASS (7/7 real BNG3 WASM parity tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (103 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy)
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` OK, 0 runtime console errors)
  - Independent `BNG2.pl` oracle: EXIT 0 on Designer-generated compartmentalized BNGL and on `@EC::A(b)` / `@EC:$B(a)` / `kf/0.5` model.

---

## 2027-01-02

- **Branch / Base**: `fix/daily-redteam-2027-01-02` (base: `fix/daily-redteam-2027-01-01`, previous stacked PR: `#1259`; deduplicated against all open PRs `#1215`–`#1262` with zero file overlap)
- **Hunted Lanes** (not hunted in the previous two runs, 2026-12-31 and 2027-01-01):
  1. **Lane 1 — WASM Solver & WebWorker Lifecycle** (`services/bng3Loader.ts`, `services/bnglWorker.ts`, `services/BnglWorkerPool.ts`, `services/bnglService.ts`, `services/modelSourceRegistry.ts`, `services/workerResultTransport.ts`)
- **Verified Fixes (4)**:
  1. **Dropped `YIELD_NF_PHASE` trajectories and failed `ODE -> NF (continue=>1)` continuation handoffs in `runFiniteActionsWithSession`** (`services/bng3Loader.ts`; regression test: `tests/services/bng3YieldNfPhase.spec.ts`):
     - `runFiniteActionsWithSession` forwarded `continue: true` into `nfClient.nfRun(...)` during `YIELD_NF_PHASE` even though `bng3_finite` had already materialized the prior phase's terminal species into `nfYield.bngl_source` + `species_overrides` and set `t_start`, causing every `ODE -> NF (continue=>1)` protocol to fail with `[UNSUPPORTED_OPTION]`.
     - Even when `continue` was `false` (or NF-only in `authored` mode), `runFiniteActionsWithSession` discarded `nfCall.response` and `nfCall.buffers` after calling `sessionResume`, dropping all NFsim rows, `dataBySuffix` entries, phase summaries, warnings, `terminalState`, and `lastValidTime`.
     - Omitted `continue` from the standalone `nfRun` call when handing off materialized state, added `mergeYieldedNfPhases` to splice finite and yielded NF phases in chronological `phase_index` order with recomputed `row_start`/`row_count` and suffix maps, and added best-effort `sessionResume({ ok: false })` cleanup on NF phase failure.
  2. **Unbounded `saveConcentrations` hangs, stale network reuse across limit changes, and dropped `networkOptions` in `bng3_export_text`** (`services/bnglWorker.ts`; regression test: `tests/services/workerPersistentSessionLimits.spec.ts`):
     - `runWithPersistentSession` ran `sessionUpdate({ actions: [saveParameters, saveConcentrations] })` before `session_run_actions` received `maxSpecies`/`maxReactions`/`maxIterations`/`maxAgg`, triggering unbounded network expansion (ignoring `maxAgg: 2` on finite chains and hanging on unbounded polymerizing models) and silently reusing the previously expanded network when limits changed across runs.
     - Isolated expansion-limited runs into one-shot `runFiniteActionsWithBng3` (matching `compartmentOverrides` isolation), forwarded `model.networkOptions` defaults (`maxSpecies`, `maxReactions`, `maxIter`, `maxAgg`) into simulation `actionParams`, and forwarded cached `model.networkOptions` (`maxSpecies`, `maxReactions`, `maxIter`, `maxAgg`, `maxStoich`) into `exportTextWithBng3` for `bng3_export_text`.
  3. **Silent loss of `speciesData`/`firingLog`/`dataBySuffix` and variable-length trajectory crashes in `BnglWorkerPool.runEnsemble` `SharedArrayBuffer` path** (`services/BnglWorkerPool.ts`, `services/bnglWorker.ts`; regression test: `tests/services/workerPoolEnsembleSharedFallback.spec.ts`):
     - `BnglWorkerPool.runEnsemble` entered the fixed-shape `SharedArrayBuffer` path whenever pilot runs had matching `(rowCount, headers)`—even when callers requested `includeSpeciesData` or `recordFirings` (or pilot runs included `speciesData`, `firingLog`, `dataBySuffix`, or `truncated`), silently dropping all rich payload fields.
     - On variable-length trajectories (`steadyState`, `stop_if`, `maxEvents`, `maxSteps`, or late stochastic early termination), `writeResultsToSharedOutput` threw `Shared ensemble row count mismatch` and crashed the entire ensemble.
     - Gated the fixed-shape shared path against rich payloads and variable-length configurations, and added graceful fallback in `bnglWorker.ts` (`simulate_success` on shape mismatch) and `BnglWorkerPool.ts` (materializing completed shared slots + merging fallback runs into ordered `SimulationResults[]`).
  4. **Dropped slider/inferred parameter overrides in `bnglService.parameterScan`, `bnglService.generateNetwork`, and `BnglWorkerPool`** (`services/modelSourceRegistry.ts`, `services/bnglService.ts`, `services/BnglWorkerPool.ts`, `services/bnglWorker.ts`; regression test: `tests/services/workerSliderOverridePropagation.spec.ts`):
     - `bnglService.parameterScan` omitted `this.getParameterOverridesForSource(source)` (unlike `evalObservable`, `exportText`, `interchangeExport`, and `analyze`), silently scanning with pre-slider BNGL parameters after `simulatePreparedWithOverrides`.
     - `bnglService.generateNetwork` and `BnglWorkerPool` (`simulate`, `runEnsemble`, `runParameterSweep`) did not infer parameter edits from modified `model.parameters` relative to the parsed baseline snapshot, and `bnglWorker.ts` ignored `parameterOverrides` in direct-model `simulate` and `generate_network` payloads.
     - Added `inferRegisteredModelParameterOverrides` in `modelSourceRegistry.ts` (guarded against independently edited inline sources), propagated retained/inferred overrides through `parameterScan`, `generateNetwork`, and `BnglWorkerPool` (letting per-point sweep overrides win over baseline edits), and applied them in `bnglWorker.ts`.
- **Probed Clean**:
  - `Bng3WorkerSessionManager` persistent-session reset across `species_overrides` -> `parameter_overrides` -> no overrides on parameter-driven seed species (`A() A0`: 500 -> 250 -> 100).
  - `YIELD_INTERCHANGE_OP` (`writeSBML()` followed by `simulate(...)` in authored actions).
  - `normalizeBnglSourceForFiniteOnePhase` with `setParameter`/`setConcentration`/`setOption` preceding `simulate(...)`.
  - Note: in `bng3_finite`, `seed: 0` is treated as unseeded/random for `ssa`/`pla`/`psa` while `seed >= 1` is deterministic (`TrajectoryExplorerTab` already enforces `seed >= 1` and existing `BnglWorkerPool.spec.ts` locks default seed indexing `[0, 1, ...]`).
- **Verification**:
  - `npm run type-check`: PASS (0 errors)
  - Changed-file `npx eslint`: PASS (0 errors across all 9 modified/added `.ts` files)
  - `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched)
  - `npm run test:fast`: PASS (162/162 files, 1,255/1,255 tests)
  - `npm run test:full:safe`: PASS (124/124 files, 1,030/1,030 tests)
  - `npm run build:quick` + `npm run build:verify`: PASS (103 dist JS chunks, 7 BNG3 WASM artifacts, 0 legacy)
  - `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (1/1 in Chromium)
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` OK, 0 runtime console errors)
