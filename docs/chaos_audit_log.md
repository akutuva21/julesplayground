# Chaos Audit Log

Dated ledger of randomized end-to-end "Real Biologist" Playwright chaos audits on `akutuva21/julesplayground`.

---

## 2026-12-17

- **Session Seed:** `2026-12-17-cc9c1e89`
- **Base Ref:** `origin/main` (`f7132631`)
- **Random Entry State:** `random-gallery-model` (`Mitra 2019`, index 6 of 138 in Example Gallery) at `1440×900`
- **Randomly Permuted Category Order:** `solvers` → `analysis` → `layout_and_edge_cases` → `persistence` → `visualizations` → `editor`
- **MCP / Tool-Init Smoke:**
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` all OK)
  - `npm run test:mcp-conformance`: PASS (all scored `2026-07-28` scenarios passed; 163 passed, 30 extension-only scenarios unscored)

### Tools Exercised
- **Core Solvers:** ODE, SSA, NFsim (`bng3_nf.wasm`), cancellation path, parameter-edit re-run verification.
- **Analysis Tools:** Parameter Scan (with mid-tab model switch), Local Sensitivity (FIM), Parameter Estimation (VI), Bifurcation Analysis, What-If Compare, Steady State, Flux Analysis, Verification, Global Sensitivity (Sobol).
- **Visualizations:** Time Courses chart, Network Contact Map / Regulatory / Rules / Influence / Network Analysis (Cytoscape canvas size checks), Rule Cartoons, Trajectory Explorer (UMAP), Model Explorer (UMAP).
- **Editor:** Monaco live edits, Format BNGL, Undo (`Meta+Z`), Parameter Sliders, broken-syntax parse error handling, Designer Mode round-trip, `.bngl` file upload & same-file re-upload.
- **Persistence & Sharing:** Version History (save snapshots, semantic diff, restore via "Load This Version"), Share-Link generation + new-tab open + full page reload, Export menu (`BNGL`, `SBML`, `NET`) + SBML re-import.
- **Layout & Edge Cases:** Narrow laptop viewport (`1024×680`), Analysis dropdown bounds, dark mode toggle.

### Findings

| # | Severity | Area | Finding | Repro Steps & Evidence | Status |
|---|---|---|---|---|---|
| 1 | **High** | Persistence | **Version History "Load This Version" strands user on `"Parse a model to use version tracking."` and loses history key alignment.** | Load `vh_probe.bngl`, save 2 snapshots (`SnapA_015`, `SnapB_088`), select `SnapA_015`, click **Load This Version**. `VisualizationPanel` passed `id = ''` and `App.tsx` called `handleCodeChange` (`setModel(null)`) without re-parsing, collapsing `VersionHistoryTab` into the empty state; `VersionHistoryTab` also lacked `modelName`/`modelId` props so auto-snapshots under `vh_probe` were invisible under `untitled`. Also fixed post-simulation toast link (`Network` now opens tab 1 instead of tab 2 Parameter Scan). | **Fixed** (`d8c89034`) |
| 2 | **High** | Sharing | **Reloading a Share-Link tab loses the shared model, and uncompressed base64 share URLs are unnecessarily long.** | Generate a `#model=...` share URL → open in a new tab (`PhosR` loads) → press browser Reload. `App.tsx` called `clearModelFromUrl()` immediately on startup, stripping the hash so reload reset the workspace to the default gallery model. Fixed to retain the hash across reloads (clearing only when loading another model) and compressed share payloads via `pako.deflateRaw` + URL-safe base64 (`z.<payload>`) with full backward compatibility for legacy base64 links. | **Fixed** (`c4475c98`) |
| 3 | **Medium** | Editor | **Re-uploading the exact same `.bngl` file from disk silently does nothing.** | Load `reupload_same.bngl` → modify code in Monaco (`kf 9.99`) → re-select `reupload_same.bngl` via file input. `EditorPanel.tsx` cleared `event.target.value = ''` on the SBML/XML branch but not on the `.bngl` branch, so `onChange` never fired. | **Fixed** (`a6e0d370`) |
| 4 | **Medium** | Layout | **Network View Mode buttons (`Regulatory`, `Rules`, `Influence`, `Analysis`) and Contact Map `Circle` layout button clip horizontally past viewport at `1024×680`.** | Resize viewport to `1024×680` → open **Network** tab. Non-wrapping header flex row pushes view buttons to `right=1219px` (`vw=1024px`). | Logged for follow-up |
| 5 | **Medium** | Persistence / SBML | **Re-importing an exported SBML file reports `"SBML imported successfully!"` but leaves `model = null` (`Export NET` and `Run simulation` stay disabled until manual Parse).** | Export SBML from a valid model → re-import the downloaded `.sbml` file via Load → `handleImportSBML` calls `handleCodeChange(result.bngl)` without `handleParse`. | Logged for follow-up |
| 6 | **Low** | Solvers / UX | **Editing a parameter manually in Monaco after a simulation does not show an explicit "results out of sync" badge before re-run.** | Run ODE → edit `kf 0.15` to `kf 5.0` in Monaco without clicking Run. Fast-path parameter patch updates asynchronously for pure numeric edits, but non-parameter edits show no explicit stale-plot indicator until Parse/Run. | Logged for follow-up |
| 7 | **Low** | Gallery / Upstream | **Random gallery model `Mitra 2019` fails BNG3 parse on load.** | Load `Mitra 2019` from Example Gallery → console logs `[PARSE_ERROR] Unknown parameter dependency 'KD_LckCd28__FREE' referenced by 'KD_LckCd28'`. (Upstream RuleHub model / BNG3 parser; RuleHub intentionally untouched.) | Logged (RuleHub/BNG3 upstream) |
| — | **Intentional** | Editor / Designer | **Designer Mode generates and syncs its BNGL output into Code on switch; Format BNGL strips `#` comments and excess whitespace.** | Confirmed as intended product behavior by maintainer during PR review; left unchanged. | By design |

### Verification
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on new/modified files (`src/utils/shareUrl.ts`, `components/EditorPanel.tsx`, `tests/ui/EditorFileReload.spec.tsx`, `tests/ui/VersionHistoryRestore.spec.tsx`, `tests/shareUrl.spec.ts`): PASS (0 errors, 0 warnings)
- `npm run test:fast`: PASS (116 test files, 1,250 tests passing)
- `npm run build:quick`: PASS
- Live Playwright E2E verification (`verify-fixes-playwright.mjs`): PASS across `.bngl` same-file reload, Version History restore, and compressed `z.` Share-Link round-trip + full page reload with 0 uncaught `pageerror`s.

---

## 2026-12-18

- **Session Seed:** `2026-12-18-db0a209e`
- **Base Ref:** `origin/main` (`df510308`)
- **Random Entry State:** `blank-editor` (cleared Monaco editor + Parse check) at `1440×900`
- **Randomly Permuted Category Order:** `analysis` → `persistence` → `visualizations` → `layout_and_edge_cases` → `solvers` → `editor`
- **MCP / Tool-Init Smoke:**
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` all OK)
  - `test:mcp-conformance`: not applicable in this repo (`bionetgen mcp` lives upstream in `RuleWorld/BNG3`)

### Tools Exercised
- **Analysis Tools:** Parameter Scan (with mid-tab model switch), Local Sensitivity (FIM), Global Sensitivity (Sobol), Parameter Estimation (VI + Auto-Generate), ABC-SMC (Inference), Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory (SSA firing log), PK/PD Framework, Flux Analysis, What-If Compare, Verification, Jupyter Export.
- **Persistence & Sharing:** Version History (snapshots & restore), compressed `z.` Share-Link round-trip + full page reload, Export (`BNGL`, `SBML`, `NET`, `ODE`) + SBML round-trip re-import, ResultsChart Export dialog.
- **Visualizations:** Time Courses chart + Custom Expressions (`RatioA = PhosA / (FreeA + 1)`) across parameter edits and model switches; Network Contact Map, Regulatory, Rules, Influence, and Network Analysis (Cytoscape canvases); Rule Cartoons, Model Explorer (UMAP), Trajectory Explorer (UMAP).
- **Core Solvers:** ODE, SSA, NFsim (`bng3_nf.wasm`), Options popover switching, live numeric parameter edits in Monaco, running simulation while on Network tab.
- **Editor:** Blank-editor parse, corrupted-BNGL parse after simulation, Parameter Sliders, Designer Mode round-trip, Header inline document title rename.
- **Layout & Edge Cases:** Narrow laptop viewport (`1024×680`) with and without Project Explorer sidebar open, Analysis dropdown viewport bounds, dark mode toggle.

### Findings

| # | Severity | Area | Finding | Repro Steps & Evidence | Status |
|---|---|---|---|---|---|
| 1 | **High** | Persistence / SBML | **Re-importing an exported SBML file leaves `model = null` (`Run simulation`, `Export NET`, and `Export ODE` stay disabled) despite reporting `"SBML imported successfully!"`.** | Export SBML from a valid model → re-import `.sbml` via file input (`codeLen=2044`, `runEnabled=false`, `netDisabled=true`). `App.tsx`'s `handleImportSBML` called `handleCodeChange(result.bngl)` without invoking `handleParse(result.bngl)` or clearing `loadedModelId`. Extracted `importSbmlFile` in `src/utils/sbmlImport.ts` to auto-parse atomized BNGL and only report success when parsing succeeds. | **Fixed** (`21828f73`) |
| 2 | **High** | Analysis | **Prominent EmptyState `"Start Analysis"` buttons in ABC-SMC, Global Sensitivity (Sobol), and Profile Likelihood stay enabled when prerequisites are unmet and silently do nothing on click.** | Open ABC-SMC on any model without observables named `A, B` (default sample data) → header `Start Inference` is disabled, while central EmptyState `Start Analysis` is enabled (`disabled: false`) and hits `if (!canRun) return;` with zero feedback. Same silent no-op in Sobol (`Clear` all params) and Profile Likelihood (0 selected params). Added `disabled`/`title` support to `EmptyState` and aligned all three tabs' EmptyState CTAs with their header guards. | **Fixed** (`5ed7088f`) |
| 3 | **High** | Visualizations | **Custom Expressions leak across model switches and silently vanish from the Time Courses chart on same-model re-parse.** | Add `RatioA = PhosA / (FreeA + 1)` on Model A → edit `kf` in Monaco → `VisualizationPanel` overwrote `visibleSpecies` with only observables, hiding `RatioA` from the chart; then load Model B (`ObsX`, `ObsY`) → `RatioA` remained in `ExpressionInputPanel` referencing nonexistent observables. Reconciled `expressions` and `visibleSpecies` on model/identity changes so valid expressions stay plotted across same-model edits, invalid ones are pruned, and model switches start clean. | **Fixed** (`8d14a1d7`) |
| 4 | **Medium** | Layout | **Network View Mode buttons (`Contact Map`, `Regulatory`, `Rules`, `Influence`, `Analysis`) and Contact Map `Circle` layout button clip horizontally past `1024×680` viewports (and worse with Project Explorer open).** | Resize to `1024×680` → open **Network** tab → `Regulatory` clips at `right=1037px` (`vw=1024px`); open Project Explorer → `Contact Map` clips at `right=1094px`. Enabled `flex-wrap` on `VisualizationPanel`'s tab header + Network View Mode group and `ContactMapViewer`'s layout/action toolbar rows. | **Fixed** (`22f4fc66`) |
| 5 | **Medium** | Editor / UX | **Stale simulation chart stays displayed with no out-of-sync indicator after editing BNGL code to invalid/corrupted syntax.** | Run ODE → paste corrupted BNGL into Monaco → `.recharts-wrapper` remains visible with no stale-results badge or inline parse-error banner until manual re-parse/clear. | Logged for follow-up |
| 6 | **Low** | Upstream WASM | **`bng3_finite.wasm` emits `line 1:0 mismatched input '<EOF>'` to `stderr`/`console.error` on finite runs (3× per ODE/SSA run, amplified to 3,183× during Bifurcation continuation).** | Run ODE/SSA/Local Sensitivity/Parameter Estimation/Bifurcation → Emscripten `printErr` logs ANTLR `<EOF>` messages from `bng3_finite.wasm` without affecting numerical results. (Upstream `RuleWorld/BNG3` C++ WASM binary.) | Logged (RuleWorld/BNG3 upstream) |
| 7 | **Low** | Editor / UX | **Clicking `Run simulation` while viewing the Network tab runs the simulation in the background without switching to Time Courses (only shows a toast link).** | Open Network tab → click `▶ Run` → active tab remains `🔗 Network`. Mildly surprising if the user expects immediate trajectory feedback, though toast provides a direct `Time Courses` link. | Logged for follow-up |

### Verification
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all modified/new files (`App.tsx`, `src/utils/sbmlImport.ts`, `components/ui/EmptyState.tsx`, `components/tabs/ABCSMCTab.tsx`, `components/tabs/SobolSensitivityTab.tsx`, `components/tabs/ProfileLikelihoodTab.tsx`, `components/VisualizationPanel.tsx`, `components/ContactMapViewer.tsx`, `tests/sbmlImport.spec.ts`, `tests/ui/EmptyStateActionGuard.spec.tsx`, `tests/ui/CustomExpressionsModelSwitch.spec.tsx`, `tests/ui/NetworkToolbarResponsive.spec.tsx`): PASS (0 errors)
- `npm run test:fast`: PASS (96 test files, 934 tests passing)
- `npm run build:quick && npm run build:verify`: PASS (54 JS chunks, 7 BNG3 WASM artifacts, 0 legacy modules)
- `node scripts/check-suppression-budget.mjs`: PASS (0 new suppressions)
- Live Playwright E2E verification (`verify-fixes-2026-12-18.mjs`): PASS across SBML export/re-import auto-parse (`Run` & `Export NET` enabled, 14 curves rendered), ABC-SMC & Sobol EmptyState disabled-state parity, Custom Expressions persistence/cleanup across same-model edit (4 curves) and model switch (2 curves), and `1024×680` Network/Contact Map toolbar bounds (with and without Project Explorer) with 0 uncaught `pageerror`s.


---

## 2026-12-19

- **Session Seed:** `2026-12-19-3c2dd0f5` (supplemented with targeted entry-state probes `corrupted-bngl` & `blank-editor` under seeds `2026-12-19-288eeffb` and `2026-12-19-87cbfa39`)
- **Base Ref:** `origin/main` (`7b852d99`; deduplicated against open PRs `#1170`, `#1171`, `#1172`, `#1173`)
- **Random Entry State:** `random-gallery-model` (index 21 of 138 in Example Gallery) at `1440×900`
- **Randomly Permuted Category Order:** `solvers` → `persistence` → `analysis` → `layout_and_edge_cases` → `editor` → `visualizations`
- **MCP / Tool-Init Smoke:**
  - `npm run test:tool-init`: PASS (`ode`, `ssa`, `nf` all OK)
  - `test:mcp-conformance`: not applicable in this repo (`bionetgen mcp` lives upstream in `RuleWorld/BNG3`)

### Tools Exercised
- **Core Solvers:** ODE, SSA, PLA, PSA, and NFsim (`bng3_nf.wasm`) via Simulation Options popover; structural & parameter edits in Monaco followed by direct `Run` (verifying auto-parse); switching to Network tab mid-run; rapid double-click Run.
- **Persistence & Sharing:** Version History (manual labeled snapshots `ProbeSnap1`/`ProbeSnap2`, auto-snapshots, timeline selection, and `Load This Version` restore), compressed `z.` Share-Link generation + new-tab open + full page reload, Export menu (`BNGL`, `SBML`, `NET`, `ODE`) + SBML round-trip re-import, ResultsChart Export dialog.
- **Analysis Tools:** Parameter Scan (1D scan + mid-tab model switch), Steady State, Local Sensitivity (FIM), Parameter Estimation (`Auto-Generate` CSV + model switch), Global Sensitivity (Sobol), Profile Likelihood, ABC-SMC, Bifurcation Analysis, Flux Analysis (CRNT), What-If Comparison (parameter multiplier & model switch), Verification (constraints + model switch), Temporal Info Theory (SSA firing log), PK/PD Framework, Jupyter Export.
- **Visualizations:** Time Courses chart (curves, legend, linear/log axes, Export dialog), Network Contact Map, Regulatory, Rules, Influence, and Network Analysis (Cytoscape canvas size checks), Rule Cartoons, Model Explorer (UMAP), Trajectory Explorer (SSA ensemble + UMAP + model switch).
- **Editor:** Corrupted BNGL syntax-error diagnostics & Monaco markers, Parameter Sliders live chart re-simulation, structural observable rename + direct Run, Designer Mode round-trip, Header inline document title rename.
- **Layout & Edge Cases:** Narrow laptop viewport (`1024×680`) on Time Courses, Network, and Network + Project Explorer (0 overflow issues), dark mode toggle.

### Findings

| # | Severity | Area | Finding | Repro Steps & Evidence | Status |
|---|---|---|---|---|---|
| 1 | **High** | Editor / Parse Diagnostics | **BNGL syntax errors print line/column diagnostics only to browser `console.error`, leaving Monaco with 0 red markers, no `Error` badge, and no line numbers in the toast.** | Paste BNGL with syntax errors on lines 4, 7, and 16 → click **Parse**. BNG3 ANTLR printed `line 4:11 ...`, `line 7:5 missing ')'`, `line 16:10 extraneous input '->'` to Emscripten `printErr` while `sessionOpen` returned only `BNGL syntax errors in inline.bngl: 4 error(s)` and `App.tsx` called `setValidationWarnings([])` + `setEditorMarkers([])` (`markerCount: 0`, header `"BNGL EditorAB"`). Fixed by capturing per-call `printErr` ANTLR diagnostics in `Bng3HostClient` (`services/bng3Loader.ts`), extracting line/column markers in `src/utils/parseErrorMarkers.ts`, and populating Monaco error markers + editor `Error` badge in `App.tsx`. | **Fixed** (`ff91bfd6`) |
| 2 | **High** | Analysis / What-If Compare | **What-If Comparison immediately relabels old trajectories when the multiplier dropdown changes before re-running, leaves `Compare` enabled on orphaned parameters after model switches, and ignores active simulation horizon options.** | Run `kf × 2×` on Model A (`curves: 6`, badge `Modified (2×)`) → change dropdown to `10×` without clicking **Compare** → badge and legend immediately lie (`Modified (10×)`) over `2×` data. Switch to Model B (`k_on`, `k_off`) → `<select>` shows `"Select parameter..."` (`value: ""`), yet **Compare** stays enabled and fails with `"Parameter not found"`. Fixed in `components/ComparisonPanel.tsx` & `components/VisualizationPanel.tsx` by snapshotting `appliedComparison`, showing an out-of-sync prompt when controls change, resetting orphaned `selectedParam` on model switch, and forwarding active `simulationOptions`. | **Fixed** (`bda96331`) |
| 3 | **High** | Analysis / Verification | **Verification tab keeps stale `Failed ✕` badges and orphaned Model A constraints masquerading under Model B's first observable after switching models.** | On Model A (`FreeA`, `PhosA`), add constraint (`FreeA < 100`) → fails (`1 failed`). Switch to Model B (`ObsX`, `ObsXY`) and parse (no run yet) → Verification still displays `Failed ✕` and `"Verification Summary: 0 passed, 1 failed"` from Model A, while `<Select value="FreeA">` visually falls back to `ObsX` even though React state still evaluates `FreeA`. Fixed in `components/tabs/VerificationTab.tsx` by pruning constraints whose observables no longer exist on model switch and clearing verification results automatically when `results` is cleared. | **Fixed** (`f3a16cbc`) |
| 4 | **High** | Visualizations / Trajectory Explorer | **Trajectory Explorer retains Model A's completed ensemble UMAP, observable chips, and Export control after switching to Model B, and does not abort in-flight ensemble runs on model switch.** | Run SSA ensemble on Model A (`FreeA`, `BoundAB`, `PhosA`) → switch to Model B (`ObsX`, `ObsXY`) and parse → Model A's UMAP scatter, `FreeA`/`PhosA` toggles, and `📥 Export` remain displayed; an in-flight Model A ensemble can also overwrite Model B on completion. Fixed in `components/tabs/TrajectoryExplorerTab.tsx` by clearing ensemble state on `model` change and aborting in-flight `AbortController` runs on model switch or unmount. | **Fixed** (`a65ea18b`) |
| 5 | **Medium** | Analysis / Parameter Estimation | **Parameter Estimation keeps auto-generated CSV data from Model A (`time, FreeA, BoundAB, PhosA`) when switching to Model B (`ObsX, ObsXY`).** | Click **Auto-Generate** on Model A → switch to Model B (`ObsX, ObsXY`) → CSV editor still shows Model A's synthetic trajectories (`Run Estimation` stays disabled due to 0 observable overlap until user clicks **Auto-Generate** or **Clear**). Left unchanged for now to avoid unexpectedly wiping real user-pasted CSV data on minor edits; track synthetic-origin flag in a follow-up. | Logged for follow-up |
| 6 | **Low** | Upstream WASM | **`bng3_finite.wasm` still emits benign `line 1:0 mismatched input '<EOF>'` to `stderr` during finite runs.** | Observed during ODE/SSA/analysis runs (previously tracked upstream in `RuleWorld/BNG3`). | Logged (RuleWorld/BNG3 upstream) |

### Verification
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 11 modified/added `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS
- `npm run test:fast`: PASS (101 test files, 945 tests passing)
- `npm run test:full:safe`: PASS (77 test files, 836 tests passing)
- `npm run build:quick && npm run build:verify`: PASS
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (1/1)
- Live Playwright E2E verification (`verify_fixes_2026_12_19.mjs`): PASS across BNG3 parse-error Monaco markers (`markerCount: 4` on lines `[4, 4, 7, 16]`, `Error` badge, `Line 4:11:` toast), What-If Comparison applied-multiplier snapshot + model-switch reset, Verification Tab orphaned-constraint pruning + summary reset, and Trajectory Explorer model-switch cleanup, with 0 uncaught `pageerror`s.

## 2026-12-20 · Evening chaos audit

**Seed** `2026-12-20-6ee4daf52dd5534979824ab7` (local date plus 96 random bits). Python `random.Random(seed)` chose from blank, gallery, partial, share and narrow, then shuffled editor, solvers, analysis, visual, persistence and tool-init. **Entry** was a blank Monaco buffer in Chromium at 1440 × 900 on local Vite. Base was `main` at `341cc5db`. The only open PR, #1197, replaced the WASM bundle. No pending ledger existed.

### Journey and evidence

The main model used `A(b,p~u) + B(a) <-> A(b!1,p~u).B(a!1) kf, kr` and catalytic release to `A(b,p~p) + B(a)` at `kcat`. Initial counts were 100 and 80, rates 0.1, 0.05 and 0.2, and the ODE action used 40 time units and 80 steps. Its observables were FreeA, BoundAB and PhosA. The replacement model bound X to Y with observables ObsX and ObsXY. Focused Playwright runs repeated menu, solver, fitting and chart actions using their accessible names.

1. **Tool initialization** passed ODE, SSA and NFsim via `npm run test:tool-init`. No `test:mcp-conformance` script exists in this checkout.
2. **Persistence** saved SnapOne, edited kf to 0.88, parsed, saved SnapTwo, compared and restored 0.1. A shared kf of 0.42 survived a new tab and full reload. Exported BNGL (612 bytes), SBML (4,304 bytes), NET and ODE. Reloaded BNGL and SBML through the editor. Downloaded current-view GDAT and SVG in the chart ZIP.
3. **Visualization** dragged to zoom, hid and restored a legend series (3 → 2 → 3 curves), toggled log scale and visited Contact Map, Regulatory, Rules, Influence, reaction network Analysis and Rule Cartoons. Switched Model Explorer between 2D and 3D, dragged and zoomed its 426-model canvas. Ran an SSA ensemble and selected Run #0 in Trajectory Explorer's three-input UMAP.
4. **Solvers** ran ODE, SSA, NFsim, PLA, PSA and Auto with three curves each. Switched to Network during Run and rapidly re-ran. Increased counts to 5,000,000 and 4,000,000, edited kf to 0.98 during SSA and clicked Cancel. The UI reported “Simulation cancelled.” and enabled Run. Undo/redo returned 0.1 then 0.98. A fresh ODE run completed.
5. **Analysis** ran a 1D scan, steady state, local sensitivity, bifurcation continuation, parameter estimation, SSA firing log and What-If (kf × 2, six base/modified curves). Switched models during analysis checks. Inspected Sobol, profile likelihood, ABC-SMC, flux/CRNT, verification, PK/PD and Jupyter export controls.
6. **Editor and layout** changed a slider and edited kf to 5.0, each changing the chart. Direct Run after renaming PhosA produced the PhosA_NEW legend button. An empty Recharts legend selector was a probe error. Corrupt BNGL produced four markers on lines 4, 4, 7 and 10, cleared curves and disabled Run. Switched Designer/Code, renamed the document and toggled dark mode. No horizontal control overflow at 1024 × 680 in Time Courses or Network with/without Explorer.

### Reproduced findings

| Severity | Steps and observed evidence | Resolution and replay |
|---|---|---|
| High | Parameter Estimation → PEtab → Auto-Generate. Remove all PhosA measurement rows, then erase the textarea. The preview remained “using uploaded files” with “11 TP \| 3 Obs” and Run Estimation enabled. Generated in-memory files shadowed edits. | `efee508e` keeps generated PEtab in combined text. Replay showed 2 Obs after removal and disabled fitting on erase. Vitest checks an edited value of 42 reaches the worker. |
| High | Auto-generate CSV and PEtab, then parse X/Y while the fitting tab stays open. CSV still began `time, FreeA, BoundAB, PhosA` alongside “No matching observables!”. PEtab retained 11 time points and enabled fitting. | `220a0f03` clears synthetic inputs and cancels obsolete generation. Replay cleared both generated formats and preserved user edits. Tests also cover pending requests and failed generation. |
| Medium | Export Time Courses → Current view → GDAT, unzip and paste `current-view.gdat` in fitting. The header `# time` followed by tab-separated observables was discarded. The UI showed “Invalid time value on line 1”. | `f4ce34a7` reads Playground GDAT with strict numeric and time validation. Replay matched all 81 time points and 3 observables and rendered the fit. A 50-evaluation trial reported 51 evaluations and “Did not converge”. The budget overrun remains for upstream investigation. |
| Medium | Parse a parameter change and save a labeled copy immediately. The five-entry timeline called SnapTwo (HEAD, 0 changes) “Initial version — no changes.” | `b6ac4189` checks ancestry. Replay showed “No semantic changes since the previous version.” and a separate baseline comparison showed 0.1 → 0.88. |
| Low | Run a valid finite simulation and inspect the console. Repeated `line 1:0 mismatched input '<EOF>'` stderr accompanied successful charts. | Previously observed upstream WASM diagnostic. No engine changes. |

The full trace had zero uncaught page errors or failed requests. Five other console errors corresponded to the deliberate invalid parse. The app automatically fetched the public RuleHub manifest and default AB example via GET. The dedicated 3D replay intercepted external catalog reads and used local embeddings. No RuleHub changes or sync.

### Local verification

Type-check, fast tests (1,051), full safe suite (896), quick build, dist verification, browser WASM smoke (Chromium), dead-code and suppression gates passed. All four fixes passed focused browser replays. Workspace lint exited nonzero with 179 errors outside the diff. ESLint on all six changed TypeScript files reported zero errors and four existing warnings.

## 2026-12-21 · Evening chaos audit

**Seed** `2026-12-21-df73a50429c6c17b76864fdd` combines the New York date and 96 random bits. The first little-endian uint32 of SHA-256(seed) initialized a generator with `s = (1664525*s + 1013904223) mod 2^32`. Each draw picked index `floor(s*n/2^32)`. Drew from blank, gallery, partial, share, narrow, then sampled editor, solvers, analysis, visual, persistence, init without replacement. Chromium started at **1024 × 680** on local Vite preview. Focused replays used 1440 × 900.

**Base** was #1198 at `2bc59275`, the newest mergeable chaos PR. Reviewed #1197–1202 and excluded the WASM updates, fitting/history fixes, accessibility and loading work, worker and override fixes, and the validation, cancellation and empty-ensemble export fixes. No pending ledger. Playwright intercepted remote catalog requests with local fixtures. No gallery sync.

### Journey

Used A(b,p~u~p) and B(a) at 100 and 80. Reversible binding used kf = 0.1 and kr = 0.05. Catalytic release produced phosphorylated A at kcat = 0.2. The action specified ODE to 40 with 80 steps. Observables were FreeA, BoundAB and PhosA.

1. **Analysis.** Ran a 1D parameter scan, steady state, local sensitivity (FIM), fitting data generation, bifurcation continuation, What-If Compare (kf × 2, six curves) and SSA firing log. Reparsed an X/Y model with ObsX and ObsXY between tools. The old scan cleared. Inspected Sobol, profile likelihood, ABC-SMC, flux/CRNT, verification, PK/PD and Jupyter controls. Ran fitting with exported data in step 4.
2. **Visualizations.** Dragged to zoom, toggled a legend series (three curves to two and back) and log scale. Opened Contact Map, Regulatory, Rules, Influence, reaction network Analysis and Rule Cartoons. Rotated and zoomed Model Explorer in 3D, then switched to 2D (426 local embeddings). Ran an SSA ensemble and selected Run #5 in the three-input trajectory UMAP.
3. **Tool initialization.** `npm run test:tool-init` passed ODE, SSA and NFsim on the existing preview. No `test:mcp-conformance` script exists.
4. **Persistence.** Saved labeled versions around a kf change from 0.1 to 0.88, compared the diff and restored 0.1. Shared 0.42 survived opening a new tab and reloading. Exported and reloaded BNGL (612 bytes) and SBML (4,304 bytes), also downloaded NET and ODE. Exported chart GDAT with SVG, unzipped and pasted GDAT in Parameter Estimation. Preview showed “81 TP | 3 Matching Obs”. A 50-evaluation fit rendered three experimental and three fitted series.
5. **Solvers.** ODE, SSA, NFsim, PLA, PSA and Auto each rendered three curves. Switched to Network after starting a run. With 5,000,000 A and 4,000,000 B, edited kf to 0.98 while SSA was running. Cancel showed “Simulation cancelled.” and enabled Run. Undo and redo returned 0.1 and 0.98. Rapid ODE reruns completed with three curves.
6. **Editor and layout.** Slider edits changed code and curves. Editing kf to 5 and directly running changed the plot. Renaming PhosA produced the PhosA_NEW legend button. A malformed expression, incomplete molecule and doubled arrow produced markers on lines 4, 4, 7 and 10, cleared curves and disabled Run. Switched Designer/Code, renamed the document, toggled dark mode and checked Time Courses and Network with and without Explorer. Document width stayed 1024 px with no horizontal control overflow.

### Reproductions and verified fixes

| Severity | Steps and evidence before the fix | Replay on rebuilt preview |
|---|---|---|
| High | Parameter Scan → 1D → kf, ODE, t_end 12, five default points → Run Scan. Change to kr, SSA and 72 without running again. Export Full result. The CSV still said kf at 0.09–0.11, but both `manifest.json` and `analysis/settings.json` claimed kr at 0.045–0.055, SSA and 72. | `bb4aa729` keeps settings with the scan and flags pending edits. Both files recorded kf, ODE and 12. The CSV was byte-identical. |
| High | Bifurcation → kf, FreeA, Max Steps 16 → Run Continuation. Change to kr, PhosA and 57. Export Full result. The diagram axes still said kf and FreeA, but both settings files claimed kr, PhosA and 57. | `f3e05638` exports the actual parameter, plotted observable and run limits. Both files recorded kf, FreeA and 16 with identical branch CSV and an inline notice about unapplied edits. |
| Medium | Run the 1D scan above with FreeA. Select PhosA. The selector read PhosA while legend buttons still read “Hide series FreeA” and “Show series PhosA”. | `0748aebd` switches the curve. The buttons reversed and all five Current view rows contained only PhosA. |
| Medium | In that scan hide the only visible series. In What-If Compare run kf × 2 and hide all six. Each panel had zero visible curves. Export Current view silently downloaded all three scan observables or all six comparison columns. | `919e0b79` disables empty current downloads and explains how to proceed. Both Full result ZIPs remained available. Showing FreeA again exported only FreeA in the scan and only FreeA (base) alongside time in comparison. |

### Other findings and verification

- **Low.** At 1024 × 680, run ODE and immediately open Parameter Scan. The success alert at bottom right intercepted Run Scan for the 3.5-second click window. Waiting for dismissal let the same click succeed.
- **Medium, previously logged.** The GDAT fit above showed 51 objective evaluations for a budget of 50 and “Did not converge”. **Low, previously logged.** Valid finite runs still emit `line 1:0 mismatched input '<EOF>'` on stderr. Engine behavior was unchanged.
- Traces showed zero uncaught page errors or failed requests. Four syntax diagnostics and a worker parse error followed deliberate corruption. An empty default catalog prevented initial tool startup, and an object-shaped mock caused `manifest.forEach is not a function` in Model Explorer. Replays with the appropriate local fixtures passed. An empty Recharts legend query was a probe error confirmed via the accessible series buttons.
- All five new regression cases failed before their fixes. Focused tests (19), type-check, fast (1,056), full safe (896), quick build, dist guard (80 chunks, seven WASM artifacts), Chromium WASM smoke, tool-init, dead-code and suppression gates passed. Stopped the journey preview before rerunning smoke because Vite's per-project preview lock blocked its second server. Changed-file ESLint had zero errors and three existing warnings. Repository lint reported 178 errors outside this diff (179 on base). Raw Knip still lists unused items within budget.

---

## 2026-12-22

**Seed** `2026-12-22-c1420a5a85160cad9938662b` combines the New York date with 96 random bits. Python `random.Random(seed)` chose from blank, gallery, partial, share, narrow and shuffled editor, solver, analysis, visual, persistence, smoke. The last eight hex digits scaled by 2⁻³² picked gallery card 3 of 4. Chromium used local Vite preview at 1440 × 900. The gallery served local binding and phosphorylation fixtures under AB, ABC, ABp and ABC_ssa. The selected ABC_ssa fixture had A0 = 200. No remote catalog was needed.

**Base** #1203 at `c5538bf4` was the newest non-conflicting chaos PR. Reviewed #1197–1198 and #1199–1206, including the prior fitting, scan, comparison, graph, validation, worker and WASM changes. No pending reports.

### Journey in drawn order

1. **Analysis.** Used A0 = 100, B0 = 80, kf = 0.1, kr = 0.05, kcat = 0.2, 80 steps through t = 40. Ran 1D Scan, Steady State, local sensitivity (FIM), fit Auto-Generate, bifurcation continuation, What-If comparison and temporal firing analysis. Switching to an X/Y model cleared the scan curve and old labels. Inspected Sobol, Profile Likelihood, ABC-SMC, Verification, PK/PD and Jupyter Export without running them. Probed automatic Flux Analysis separately below.
2. **Persistence.** Saved alpha01 and beta88, compared kf 0.1 → 0.88 and restored 0.1. Shared 0.42 in a new page and retained it through full reload. Exported and re-imported BNGL (612 bytes) and SBML (4,304 bytes) with Run enabled. Downloaded NET, ODE and the chart ZIP. Pasted its GDAT into fitting, matched 81 times × 3 observables and ran Nelder-Mead.
3. **Solvers.** Switched to Network during the run sequence. ODE, SSA, NFsim, PLA, PSA and Auto each rendered three curves. With A0 = 5,000,000 and B0 = 4,000,000, edited kf to 0.98 during SSA, cancelled, saw “Simulation cancelled.” and regained Run. Undo/redo restored 0.1/0.98. A rapid ODE double-click returned three curves.
4. **Editor.** Sliders changed code and plot. Running directly after changing kf to 5 changed the curve and renaming PhosA showed PhosA_NEW. Broken syntax on lines 4, 7 and 10 produced four markers, cleared three curves and disabled Run. Switched to Designer and renamed the document.
5. **Initialization.** `npm run test:tool-init` passed ODE, SSA and NF using the local fixture. No `test:mcp-conformance` script exists.
6. **Visualization.** Drag zoom changed the x-axis to 2–34. Legend toggling reduced three curves to two. Checked log scale, chart export, Contact Map, Regulatory, Rules, Influence, Network Analysis and Rule Cartoons. Explicit Reaction → Run Analysis replay produced 4 nodes, 5 edges and 3 visible canvases. Rotated and zoomed Model Explorer, toggled 3D/2D and confirmed “3D • 426 models”. Ran an ensemble and selected Run #0 in trajectory UMAP. At 1024 × 680, Time Courses and Network with Explorer closed/open had 1024 px document width and no detected clipped controls. Toggled dark mode.

### Reproduced flux issues and rebuilt-preview checks

For all four, define k = 0.1 and 56 molecule types M0() through M55(), each seeded at 10. Observe M0(). Add 55 rules Step0 through Step54 converting Mi() to M(i+1)(), plus Gain and Loss as below, all at k. Run ODE to 2 over 10 steps. Open Analysis → Flux Analysis. Compare the DOM, Current view CSV and Full result ZIP.

| Severity | Reproduction and evidence on base | Verified result |
|---|---|---|
| High | Focus M0(). Gain M0() → M0() + M0() was blue and exported as neutral. Focus M1(). Loss M1() + M1() → M1() was also neutral. Checking presence on each side ignored copy counts. | `63a6891e` counts exact species. Gain became green/production and Loss red/consumption. Equal copies remain neutral. |
| High | Download either CSV and inspect the full flux-result JSON. The rate constant was 0.1 but the rate field was 0 because the UI parsed k as a float. | `e52d1a3f` preserves the rate expression as text. All 57 rows and JSON entries retained k. A scaled expression is covered by the regression test. |
| Medium | Select Top N → All. The channel count and full CSV had 57 reactions, but the table and Current view CSV stopped at 50. The settings recorded 50. | `f74ba6b4` showed and downloaded 57 and recorded all. Returning to 5 limited both views. |
| High | Change Time Point from index 10 to 1. Immediately after the change event the heading said [0, 0.2000] but Loss still showed 7.109e+0 from t = 2 and Export remained enabled. It later changed to 1.669e+0. Help also called the integral an instantaneous rate. | `ee13b34a` removed the stale heading, table and Export synchronously. The new result showed 1.669e+0 and restored Export. Help describes the integration interval. Failed and mismatched responses show errors. |

### Other observations and verification

- **Medium, previously logged.** Run the GDAT fit above with budget 50. The result reported 51 objective evaluations and “Did not converge”. **Low, previously logged.** Valid finite runs still print `line 1:0 mismatched input '<EOF>'` (465 entries in the main trace). Both remain open.
- The trace had no page errors or failed requests. Four syntax errors and one worker diagnostic followed the deliberate corruption. Five 200 ms probe timeouts checked for absent textareas. An initial fixture used IDs missing from the gallery and a legacy legend query returned an empty list. Replayed the seeded journey with registered IDs and accessible series buttons.
- Six focused Vitest cases passed. The original behavior failed targeted checks before each fix. All 57 reaction names and integrated values matched between full downloads before and after. Type-check, changed-file ESLint, fast (1,062), full safe (896), quick build, dist verification (80 chunks, seven WASM artifacts), Chromium WASM smoke, tool-init, dead-code and suppression gates passed. Full ESLint output matched the untouched base byte for byte (178 errors and 541 warnings). Raw Knip reported unused items within the existing budget.

---

## 2026-12-23 · Evening chaos audit

**Seed** `2026-12-23-ae831b9d1255960d756581d4` combines the New York date and 96 random bits. Python `random.Random(seed)` chose from blank, gallery, partial, share and narrow, then shuffled editor, solvers, analysis, visual, persistence and tool-init. There were no open PRs at either check, so the base was `main` at `ff9a96e7`. No pending entries.

### Journey in drawn order

Chromium opened a base64 `#model=` link at 1440 × 900 on a local Vite production preview. The editor showed 536 characters including PhosA. Browser requests for the remote catalog were intercepted with local fixtures.

For reproduction, seed A(b,p~u) at 100 and B(a) at 80. Bind A(b,p~u) + B(a) reversibly to A(b!1,p~u).B(a!1) with kf = 0.1 and kr = 0.05. Catalyze the complex to A(b,p~p) + B(a) at kcat = 0.2. Observe FreeA, BoundAB and PhosA. Run to t = 40 over 80 steps.

1. **Solvers.** ODE, SSA, NFsim, PLA, PSA and Auto each drew three curves. Switched to Network during rapid runs. Raised A0/B0 to 5,000,000/4,000,000, changed kf to 0.98 in flight and cancelled SSA. The toast said “Simulation cancelled.” Run was enabled. Undo and redo restored 0.1 and 0.98. Double-clicking ODE Run returned three curves.
2. **Visualization.** Drag zoom changed the displayed ticks to 2–34. Toggling the legend reduced three curves to two, then restored all three. Tested log scale, Contact Map, Regulatory, Rules, Influence, Network Analysis, Rule Cartoons and the reaction graph (four nodes, five edges). Rotated and zoomed Model Explorer in 3D and returned to 2D (426 models). Ran Trajectory Explorer and selected a UMAP point. The first point said “Run #0”, prompting the download checks below.
3. **Editor.** Sliders changed code and chart. Direct Run after kf = 5 changed the curve. Renaming PhosA changed the legend. Malformed expressions, molecule syntax and reaction arrows produced Monaco markers on lines 4, 4, 7 and 10, removed all curves and disabled Run. Restored the model, switched to Designer and back and renamed the document.
4. **Initialization.** `npm run test:tool-init` passed ODE, SSA and NFsim against the preview. This checkout has no `test:mcp-conformance` script.
5. **Persistence.** Saved SnapOne and SnapTwo and restored kf = 0.1. Compared alpha01 with beta88 and saw the 0.1 → 0.88 change. A second page retained kf = 0.42 across share and full reload. Exported and re-imported BNGL (612 bytes) and SBML (4,304 bytes) with Run enabled. Downloaded NET and ODE. Exported the chart as GDAT and imported it into fitting (81 time points, three matching observables).
6. **Analysis.** Ran Nelder–Mead on the GDAT, 1D Parameter Scan, steady state, local sensitivity/FIM, fit Auto-Generate, bifurcation continuation, What-If comparison and temporal firing. Switching to an X/Y model cleared the scan curve and previous labels. Inspected Sobol, Profile Likelihood, ABC-SMC, Flux, Verification, PK/PD and Jupyter Export controls. At 1024 × 680, Time Courses and Network with and without the explorer had no detected overflow. Switched to dark mode.

### Reproduced Trajectory Explorer defects

Use the model above. In Analysis → Trajectory Explorer choose Run Ensemble after each configuration change.

| Severity | Steps and evidence on main | Verified on rebuilt preview |
|---|---|---|
| High | Run six SSA trajectories with seed 149. Press Enter on the second point. The heading said “Run #1”. Export Current view and Full result. The selected GDAT matched `run_0002.gdat` byte for byte and differed from `run_0001.gdat`. Map labels ran 0–5 while embedding.csv numbered them 1–6. | `395dc1ac` numbers the points 1–6. The heading reads “Run #2” and the selected file still matches run 2. |
| High | Clear Seed, run three SSA trajectories and download Full result twice from separate runs. Runs 2 and 3 each repeated byte for byte despite the Random placeholder. The worker pool defaulted missing seeds to array indices. | `6063b042` draws a fresh positive base seed per blank submission. All three pairs differed. Explicit seeds still pass through unchanged. |
| High | With size 2 and seed 149, enter PSA Pop Level `1e2`, then NFsim UTL `1e3` in a second run. Export Full result after each. The inputs retained those strings but manifest.json recorded 1 for both. Export used integer parsing while the worker received 100 and 1000. | `187f737e` uses the submitted numeric options. Manifests show 100 and 1000. All ten explicitly seeded GDAT files across SSA, PSA and NFsim stayed byte-identical to base. |
| Medium | Run three SSA trajectories. The map said “A trajectory map needs at least four completed runs.” The adjacent panel directed users to click a point. The DOM contained zero run buttons and no alternative selector. | `2adb2d8a` offers a run selector when the map is unavailable. Choosing Run #3 displayed three curves. Tests also cover one run and clearing selection. |

### Remaining observation and verification

- **Medium, previously logged.** Import the 81-row GDAT above, choose Nelder–Mead, set Evaluation budget to 50 and run. The result showed 51 objective evaluations, RMSE 1.16e-7 and “Did not converge”. This budget discrepancy remains open.
- The main trace recorded no page errors or failed requests. Four syntax diagnostics and a worker parse error followed deliberate corruption. Five 200 ms timeouts came from probing for optional analysis textareas.
- All six new cases failed before their fixes. All 20 focused tests, 1,136 fast tests and 921 full safe tests passed. Type-check, quick build, dist verification (98 JS chunks, seven WASM artifacts), Chromium BNG3 smoke, suppression budget and dead-code budget passed. Full Knip still lists existing debt. Repository ESLint reported 167 errors in untouched files. Changed-file ESLint had zero errors and the same three warnings as the base component.

## 2026-12-24 · Main simulation controls

**Seed** `2026-12-24-492e516a` (New York date and four random bytes). FNV-1a over the seed string initialized a 32-bit LCG (1664525, 1013904223). The first uniform draw picked share from blank, gallery, partial, share, narrow. Fisher–Yates shuffled editor, solvers, analysis, visual, persistence, init. Both open-PR queries were empty. Base was `main` at `e57a702d`. No pending entries.

Chromium opened a base64 `#model=` link named ChaosSharedModel at 1440 × 900 on a local Vite production preview. The editor contained 536 characters. Catalog requests used local fixtures. To reproduce, use the Dec 23 binding/catalysis model above with A0 = 100, B0 = 80, kf = 0.1, kr = 0.05, kcat = 0.2, observables FreeA, BoundAB and PhosA, and ODE to t = 40 over 80 steps.

### Journey in drawn order

1. **Visualizations.** Drag zoom narrowed time to 2–34. A legend toggle took three curves to two. Tested log scale, Cytoscape Contact Map, Regulatory, Rules, Influence, Network Analysis and Rule Cartoons. Reaction → Run Analysis showed 4 nodes, 5 edges and 3 visible canvases. Rotated and zoomed Model Explorer, switched 3D/2D and confirmed “3D • 426 models” after loading. Ran the trajectory ensemble and selected Run #23 on UMAP.
2. **Persistence.** Saved SnapOne and SnapTwo, restored kf = 0.1 and compared alpha01 to beta88 (kf 0.1 → 0.88 and observable rename). The first generic Share selector timed out. Replayed using “Share this model” and “Shareable Link”. The compressed link preserved kf = 0.42 in a second page and on full reload. Exported BNGL (612 bytes) and SBML (4,304 bytes), re-imported both with Run enabled, downloaded NET and ODE, and re-imported the chart GDAT into fitting (81 time points, three matched observables).
3. **Solvers.** ODE, SSA, NFsim, PLA, PSA and Auto each produced three curves. Switched to Network during rapid runs. Increased A0/B0 to 5M/4M, edited kf during SSA, cancelled and saw “Simulation cancelled.” Run was enabled. Undo/redo returned 0.1 then 0.98. Rapid ODE rerun recovered three curves.
4. **Editor.** Moving a slider updated source and chart. Running immediately after editing kf to 5 changed the curve. Renaming PhosA updated the legend. Deliberately invalid syntax produced Monaco markers on lines 4, 4, 7 and 10, cleared the chart and disabled Run. Restored valid code, switched to Designer and back, and renamed the model.
5. **Analysis.** Ran a 1D parameter scan, steady state, local sensitivity/FIM, fitting (Auto-Generate and Nelder–Mead on GDAT), bifurcation continuation, What-If comparison (seven curves) and temporal firing. Switching to X/Y removed the scan curve and old labels. Inspected Sobol, profile likelihood, ABC-SMC, flux, verification, PK/PD and Jupyter export controls.
6. **Initialization and layout.** `npm run test:tool-init` reused the preview and passed ODE, SSA and NFsim. No `test:mcp-conformance` script exists. At 1024 × 680, Time Courses and Network with Explorer closed/open had 1024 px document width and no detected clipping. Toggled dark mode.

### Reproduced defects and replay

Open Configure simulation options on the shared model. Select each method, fill the fields, close options and press Run. A Playwright observer recorded the DOM and outgoing Worker simulate payload without changing it. These defects affected the main Run button, independently of yesterday’s trajectory export fixes.

| Severity | Reproduction and evidence on main | Rebuilt preview |
|---|---|---|
| High | Enter Seed `2e3` for SSA, PLA, PSA and NFsim, PSA Pop Level `1e2`, NFsim UTL `1e3` and GML `1e6`. Integer prefix parsing sent seed 2, threshold 1 and both limits 1. NFsim failed with “molecule limit (-gml 1) exceeded” for A. SSA accepted 7.9 as seed 7. | `d87baac1` sent 2000, 100, 1000 and 1000000. NFsim completed with three curves. Seed 7.9 showed a whole-number alert and sent no simulation. |
| High | Fill all four Seed fields as above, return to SSA, press Reset, then revisit each method. All four inputs still read `2e3`. Reset omitted temporary overrides. A focused test also reproduced seed 123 crossing file boundaries. | `8785539a` left all four fields empty. Tests verify method switches and reparses retain intentional overrides, while Reset and file changes clear them. |
| High | Choose ODE, set atol to `1e-6mM` and rtol to `1e-`. The app reported success and sent 0.000001 and 1. Switch to SSA with seed 42 and both values still appear. Enter valid ODE tolerances 1e-7 and 2e-4, then choose Auto. It inherited both hidden overrides. | `cd0fcc58` showed separate atol and rtol alerts and dispatched no invalid run. The corrected ODE request carried both tolerances. SSA and Auto omitted both. |

**Open, medium.** Import the GDAT above, select Nelder–Mead, set Evaluation budget to 50 and run. The display reported 51 objective evaluations, RMSE 1.16e-7 and “Did not converge”. The app passes max_evaluations = 50 to BNG3. The previously logged discrepancy remains.

**Verification.** The main trace recorded zero page errors or failed requests. Four syntax diagnostics and one worker error followed deliberate corruption. Five brief selector timeouts probed optional textareas. All 26 simulation control tests passed, including 20 new cases. Type-check, 1,173 fast tests, 933 full safe tests, quick build, dist verification (103 JS chunks, seven WASM artifacts), Chromium BNG3 smoke, suppression and dead-code budgets passed. Changed-file ESLint had zero errors and four existing warnings. Repository ESLint reported 167 errors outside the changed files. Full Knip listed existing debt.

## 2026-12-25 · What measurements did my fit actually use?

Seed `2026-12-25-f56da07f35f5069d998d` (New York date plus 80 random bits). Python Random chose a blank editor and shuffled the six groups below. Chromium ran the Vite production preview at 1440 × 900 with local catalog fixtures. Base was #1215 at `50b576f8`. Checked the descriptions of #1215–1218 for duplicate fixes.

### Journey in drawn order

1. **Solvers.** Cleared Monaco, then loaded the Dec 23 binding/catalysis example with A0 = 100, B0 = 80, kf = 0.1, kr = 0.05, kcat = 0.2 and FreeA, BoundAB, PhosA. Simulated through 40 over 80 steps. ODE, SSA, WASM NFsim, PLA, PSA and Auto each drew three curves. Switched to Network during reruns. At A0 = 5,000,000 and B0 = 4,000,000, edited kf to 0.98 during SSA. Cancel showed “Simulation cancelled.” Undo/redo restored 0.1 then 0.98. Rapid ODE reruns recovered three curves.
2. **Persistence.** Saved SnapOne and SnapTwo, restored kf = 0.1 and verified a shared kf = 0.42 in a second page and after full reload. Exported and re-imported BNGL (612 bytes) and SBML (4,304 bytes) with Run enabled. Downloaded NET, ODE and chart GDAT. Follow-up history diff alpha01 → beta88 showed kf 0.1 → 0.88 and PhosA_NEW → PhosA.
3. **Editor.** Moving a slider changed source and plot. Direct Run after typing kf = 5 changed the curve, and renaming PhosA updated the legend. Corrupt syntax produced markers on lines 4, 4, 7 and 10, disabled Run and cleared the plot. Restored valid source, opened Designer and renamed the model.
4. **Visualizations.** Drag zoom showed times 2–34. Hiding one series took three curves to two. Toggled log scale, opened Cytoscape Contact Map, Regulatory, Rules, Influence and Analysis, and inspected Rule Cartoons. Reaction analysis reported four nodes and five edges. Rotated and zoomed Model Explorer, switched 3D/2D, confirmed 426 models and selected trajectory #45 in the ensemble UMAP.
5. **Initialization.** `npm run test:tool-init` passed ODE, SSA and NFsim. No MCP conformance script in this checkout.
6. **Analysis.** Re-imported GDAT into Parameter Estimation (81 times, three matches), ran Nelder–Mead and tried Auto-Generate. Ran 1D Scan, steady state, local sensitivity/FIM, bifurcation continuation, What-If comparison (seven curves) and temporal firing. Switching to the X/Y model cleared the scan and old labels. Inspected Sobol, profile likelihood, ABC-SMC, flux, verification, PK/PD and Jupyter controls.

At 1024 × 680, Time Courses and Network with Explorer closed/open had no detected overflow. Toggled dark mode. The main trace had no page errors or failed requests. Five console errors matched the deliberate syntax corruption. Five 200 ms selector timeouts checked for optional textareas.

### Targeted Playwright reproductions and rebuilt preview

Use the model above in Parameter Estimation. A read-only Worker message observer captured the actual requests. Each case failed its focused Vitest check on the original behavior.

| Severity | Reproduction and evidence | Replay |
|---|---|---|
| High | Paste CSV headed `time,FreeA,PhosTypo` with rows `0,100,99`, `1,90,100`, `2,80,111`. Run Nelder–Mead at 50 and export Full result. Preview said “1 Matching Obs”. The worker used only FreeA but `data/experimental-data.csv` labeled both columns as used. | `0ac9a8ee` named the excluded column. The ZIP contained only time and FreeA with values 100, 90, 80. |
| High | Paste combined PEtab with kf estimated on a linear scale, nominal 0.12 and bounds 0.04–0.17. Use FreeA = 100, 80, 70 at 0, 1, 2. Set sidebar kf Max to 0.105. Run stayed enabled and sent 0.17, with three sidebar parameters selected but only kf fitted. | `7ca26e0f` replaced the inactive controls with “kf: 0.12 (0.04 – 0.17)” matching the worker. CSV drafts remain separate. |
| High | Fit FreeA = 100, 90, 80 at 0, 1, 2 with Differential Evolution and 5000 evaluations. During fitting paste 222, 111, 70 instead. On completion the editor vanished. Change only budget to 50 and run again. The second request silently used 222, 111, 70. | `1178460c` locked measurements until completion or cancellation. Both requests used 100, 90, 80. |
| Medium | Fit the exported GDAT at 50 with Nelder–Mead. The result said 51 evaluations, RMSE 1.16e-7, “Did not converge”. Change budget to 500, kf Max to 0.25 and algorithm to Differential Evolution. The old chart and export remained without a warning. | `e4dfd96c` flagged the previous fit and preserved the requested budget of 50 in the export. **Upstream limitation** — BNG3 still reports 51 evaluations for this request. The app now explicitly reports the overrun. |

**Local checks.** All 17 focused tests, 1,177 fast tests, 933 full safe tests, Chromium WASM smoke, type-check, changed-file ESLint, suppression and dead-code budgets, quick build and dist verification passed (103 JS chunks, seven BNG3 artifacts). Workspace ESLint reported 167 errors outside changed files. Full Knip reported existing unused code. No budgets or existing tests changed.

## 2026-12-26 · When five stochastic runs give four trajectories

Seed `2026-12-26-ac56990f5bbb3c0e47bcb57e` (New York date plus 96 random bits). Python Random chose a narrow laptop, then shuffled the six categories in the order below. Chromium started at 1024 × 680 against a local Vite production preview with catalog requests fulfilled by local fixtures. Base #1222 at `157614c3`. Reviewed #1215–1218 and #1222–1225 for overlap, including #1215’s scientific-notation and reset fixes.

### Journey

1. **Solvers.** Used the Dec 25 binding and catalysis model (kf 0.1, kr 0.05, kcat 0.2, A0 100, B0 80, end 40, 80 steps). ODE, SSA, NFsim, PLA, PSA and Auto each drew FreeA, BoundAB and PhosA. Switched to Network during rapid reruns. Raised A0/B0 to 5,000,000/4,000,000, edited kf to 0.98 during SSA, cancelled (“Simulation cancelled.”), then undid and redid the edit. A rapid ODE rerun recovered three curves.
2. **Tool initialization.** `npm run test:tool-init` passed ODE, SSA and NFsim. This checkout has no `test:mcp-conformance` script.
3. **Visualizations.** Drag zoom showed 3–30, hiding a series reduced three curves to two, and toggling log scale rendered three. Inspected Contact Map, Regulatory, Rules, Influence, Network Analysis and Reaction graphs, Rule Cartoons, Model Explorer (3D showed 426 models) and Trajectory Explorer UMAP.
4. **Persistence.** Saved SnapOne and SnapTwo and restored kf 0.1. Shared kf 0.42 survived a new page and reload. Exported BNGL (612 bytes) and SBML (4,304 bytes) and re-imported each with Run enabled. Downloaded NET, ODE and the chart’s current-view GDAT. Follow-up history diff alpha01 → beta88 showed kf 0.1 → 0.88 and PhosA_NEW → PhosA.
5. **Analysis.** Re-imported GDAT into Parameter Estimation (81 time points, three matches). Nelder–Mead reported RMSE 1.16e-7 and the known upstream 51 evaluations for 50 requested, with the #1222 warning. Ran 1D Parameter Scan, Steady State, local sensitivity/FIM, Bifurcation and What-If Compare. Switching to the X/Y model cleared the scan curve and old labels. Tried Temporal Firing Analysis. Opened Sobol, Profile Likelihood, ABC-SMC, Flux, Verification, PK/PD and Jupyter Export without running those additional analyses.
6. **Editor.** A slider changed both source and chart. Direct Run after editing kf to 5 changed the curve, and renaming PhosA changed the legend. Pasting malformed BNGL cleared the plot, marked lines 4, 4, 7 and 10 and disabled Run. Recovered valid code and opened Designer.

The main trace showed zero page errors or failed requests. Five console errors matched deliberate syntax corruption. Five 200 ms timeouts came from probing optional textareas. Time Courses and Network with Explorer closed/open had no detected horizontal overflow. Toggled dark mode.

### Targeted Chromium reproductions and rebuilt-preview results

Observed outgoing Worker options and compared GDAT bytes from Export → Full result. The pinned BNG3 Host ABI declares unsigned 32-bit seeds. The ensemble pool adds the zero-based run index.

| Severity | Reproduction and evidence on #1222 | Verified fix |
|---|---|---|
| High | In Trajectory Explorer choose SSA, size 5, seed 4294967292. Run and export. Runs 4 and 5 were identical (SHA-256 prefix `879022772`). Seed 9007199254740992 produced only three distinct worker seed values and five identical files. | `0010ab20` blocked both before dispatch, showed the maximum 4294967291 and accepted that boundary. The five files were distinct and matched the valid baseline byte for byte. |
| High | In main simulation options set SSA Seed to 4294967295, then 4294967296 and 4294967297. All three requests completed with identical SVG path digest `5152a71412b9`. NFsim returned generic `INVALID_NUMERIC_OPTION` errors for the last two. PLA and PSA also dispatched both invalid values. | `c23abd56` named Seed and its limit in the alert. Across all four methods the eight invalid attempts sent zero simulation requests. The maximum and 149 still ran. |
| Medium | In Trajectory Explorer run five SSA trajectories with seed 149. Change size to 50, method to PSA and end time to 7. Five UMAP points and Export remained without a settings warning. | `12e4a241` identified the previous five SSA runs, end time 40 and 80 steps. The downloaded manifest and all five GDATs matched the original run. Live scaling changes do not trigger a stale warning. |

**Verification.** Six new cases failed on the base. All 38 focused tests, 1,183 fast tests, 933 full safe tests, Chromium WASM smoke, type-check, quick build, dist verification (103 JS chunks and seven BNG3 artifacts), suppression and dead-code gates passed. Changed files had zero lint errors. Workspace ESLint reported 167 errors elsewhere and full Knip listed existing debt. No test or budget was relaxed.

## 2026-12-27 · Parameter scan ranges and sensitivity results

Seed `2026-12-27-2abe0949f80840bd` combines the New York date with 64 random bits. Python Random chose a 1024 × 680 laptop viewport and shuffled the six categories below. Chromium used a local Vite production preview with local catalog fixtures. Supplementary probes ran at 1440 × 900. The newest eligible base was #1226 at `f14b91ca`. Checked the descriptions of #1215–1218, #1222–1226 and #1227–1233 for overlap. In particular, #1233 covers guidance for models with no parameters.

### Journey

The binding and catalysis fixture uses A(b,p~u) + B(a) ⇌ A(b!1,p~u).B(a!1) → A(b,p~p) + B(a), kf 0.1, kr 0.05, kcat 0.2, A0 100, B0 80, end 40, 80 steps. Its observables are FreeA, BoundAB and PhosA.

1. **Persistence and sharing.** Saved SnapOne and SnapTwo and restored kf 0.1. Compared alpha01 to beta88, showing kf 0.1 → 0.88 and PhosA_NEW → PhosA. Edited kf to 0.42 and opened the generated link in a new page. Both load and full reload retained 0.42. Exported and re-imported BNGL (612 bytes) and SBML (4,304 bytes) with Run enabled. Downloaded NET, ODE and current-view GDAT.
2. **Analysis.** Loaded the GDAT into Parameter Estimation. All 81 time points and three observables matched. Nelder–Mead reported RMSE 1.16e-7 and “Did not converge”. The known upstream budget overrun persisted (51 evaluations requested as 50, warning visible, tracked in #1222). Ran 1D and 2D Parameter Scan, Steady State, Local Sensitivity, Bifurcation and What-If Compare. Switching to the X/Y model cleared the scan curve and previous labels. Tried Temporal Firing Analysis. Opened Sobol, Profile Likelihood, ABC-SMC, Flux, Verification, PK/PD and Jupyter Export without running them.
3. **Visualizations.** Zoomed to 3–30, toggled the legend from three curves to two and tested log scale. Inspected Contact Map, Regulatory, Reaction, Rules, Influence, Network Analysis and Rule Cartoons. Used Model Explorer in 2D and 3D (426 models), rotated and zoomed the canvas, ran a Trajectory Explorer ensemble and clicked a UMAP point.
4. **Editor.** A slider changed source and chart. Running directly after editing kf to 5 updated the curve. Renaming PhosA updated the legend. Invalid BNGL cleared the three curves, disabled Run and marked lines 4, 4, 7 and 10. Recovered valid code and opened Designer.
5. **Solvers.** ODE, SSA, NFsim, PLA, PSA and Auto each drew three curves. Switched to Network during rapid runs. Increased A0/B0 to 5,000,000/4,000,000 and edited kf to 0.98 while SSA was running. Cancel showed “Simulation cancelled.” Undo and redo returned 0.1 and 0.98. A rapid ODE rerun recovered three curves.
6. **Tool initialization.** `npm run test:tool-init` passed ODE, SSA and NFsim. No `test:mcp-conformance` script is defined here.

The main trace showed zero page errors or failed requests. The five console errors came from the deliberately broken model. Five 200 ms timeouts were optional textarea probes. No horizontal overflow was detected in Time Courses or Network with Explorer closed or open. Toggled dark mode.

### Reproductions and rebuilt Chromium replay

| Severity | Steps and evidence on #1226 | Verified behavior |
|---|---|---|
| High | In Parameter Scan choose kf. Type `1e` into Start value and click Run Scan. Chromium exposed an empty value with `badInput=true`, yet Run stayed enabled. The results table started at 9.00e-2, the placeholder. | `84182359` disabled Run and sent zero requests. Completing `1e-2` sent kf values from 0.01 to 0.11. Clearing the field still opts into the suggested bound. |
| High | In 2D Scan choose kf and kr. Give kr bounds 0.005–0.025. Change the first axis to kr. The second selector silently changed to A0 and Run produced “Heatmap of FreeA across kr and A0” with the rate range on the initial amount. | `883b7e60` kept both kr selections and the bounds, disabled Run and showed “Select two different parameters for a 2D scan.” |
| High | With kr on the second axis, enable Show species initial amounts, select direct A(b,p~u) on the first axis and enter 700–800. Hide species again. The first selector showed A0 with placeholders 90–110 but retained 700–800 and allowed Run. | `2d925288` cleared the hidden species bounds. The worker received A0 [90,95,100,105,110] and kr [0.005,0.01,0.015,0.02,0.025]. |
| Medium | Run Local Sensitivity with all five parameters and log sensitivities. Uncheck kf and log sensitivities. “Selected: 4 / 5” appeared above “Rank: 5 / 5”, the kf row, “Std error (ln p)” and Export without a warning. | `6f895f93` identified the previous five-parameter log analysis for results and exports. Rerunning sent four names and `log_parameters=false`, gave rank 4/4 and cleared the warning. |

**Local verification.** All seven new cases failed before their fixes. All 37 focused, 1,190 fast and 933 full safe tests passed, along with type-check, Chromium WASM smoke, quick build, dist verification (103 chunks, seven WASM artifacts), suppression and dead-code gates. Changed-file ESLint had zero errors and two existing warnings. Workspace lint reported 167 errors elsewhere. Full Knip listed existing unused code. No budgets, workflows or existing assertions were relaxed.

## 2026-12-28 — Inference measurements and result identity

**Seed** `2026-12-28-5e6c2d0f6d95304d` (local date plus 64 random bits, Python Random choice then sample). Blank Monaco at 1440×900. Chromium against local Vite preview of #1234 (`9563547f`, BNG3 `b7f15db6`). Reviewed all 21 open PRs. Used local fixtures for catalog requests. No RuleHub sync.

### Journey in sampled order

1. **Solvers.** Used reversible A–B binding and catalytic phosphorylation (kf 0.1, kr 0.05, kcat 0.2, A0 100, B0 80, end 40, 80 steps). ODE, SSA, NFsim, PLA, PSA and Auto drew FreeA, BoundAB and PhosA. Switched to Network during rapid runs. At A0/B0 of 5,000,000/4,000,000, edited kf to 0.98 during SSA, cancelled (“Simulation cancelled.”), undid to 0.1, redid to 0.98 and double-clicked ODE Run. Three curves returned.
2. **Editor.** A slider changed source and chart. Running directly after editing kf to 5 changed the path. Renaming PhosA changed the legend. Broken BNGL marked lines 4, 4, 7 and 10, removed all curves and disabled Run. Recovered, opened Designer and renamed the model.
3. **Persistence.** Saved, compared and restored versions (kf 0.1 and 0.88). Share link retained kf 0.42 on opening and full reload. Exported BNGL, SBML, NET, ODE and GDAT. BNGL and SBML re-import enabled Run. Reused the GDAT in fitting.
4. **Visualizations.** Drag zoom showed 2–34, legend toggle reduced three curves to two, tested log scale. Visited Contact Map, Regulatory, Rules, Influence, Analysis and Rule Cartoons. Ran Reaction network analysis. Rotated and zoomed Model Explorer in 3D and switched to 2D (426 models). Ran a Trajectory Explorer ensemble and selected a UMAP point.
5. **Analysis.** GDAT matched 81 times and three observables in Parameter Estimation. Nelder–Mead reported RMSE 1.16e-7 and “Did not converge”. The known 51 evaluations for a request of 50 were flagged (#1222). Exercised Auto-Generate, 1D Parameter Scan, Steady State, Local Sensitivity, Bifurcation, What-If Compare and Temporal Firing Analysis. Switching to the X/Y model cleared scan curves. Opened Sobol, Flux, Verification, PK/PD and Jupyter Export. Ran targeted Profile Likelihood and ABC-SMC probes below.
6. **Tool initialization.** ODE, SSA and NFsim passed `npm run test:tool-init`. No `test:mcp-conformance` script. At 1024×680 no horizontal overflow in Time Courses or Network with Explorer closed/open. Toggled dark mode.

Main trace had zero uncaught page errors and zero failed requests. Five console errors came from intentional syntax errors. Five 200 ms timeouts were optional textarea queries on panels without one. Targeted failures were visible in DOM state and downloaded files.

### Reproduction and rebuilt Chromium replay

Use the model above and CSV `time,FreeA,PhossA` with rows `0,100,999`, `1,27,888`, `2,21,777`. PhossA deliberately differs from PhosA.

| Severity | Steps and base evidence | Verified change |
|---|---|---|
| High | Profile Likelihood, kf and kr, grid 5, range 10, nuisance re-optimization off. Paste CSV and start. “✓ 3 TP \| 1 Matching Obs” permitted a baseline fit, then “Profile likelihood baseline simulation is missing observable "PhossA".” | `9a7afcc8` names PhossA as excluded. Fit, profile and export all use FreeA. “Analysis Complete” appeared. |
| High | ABC-SMC, A0 and B0, 10 particles, one population. Paste CSV, Start Inference, Export → Full result. Only one observable matched, yet data/experimental-data.csv claimed PhossA and 999, 888, 777 as measurements used. | `84def065` warns before running. Both rebuilt full ZIPs contained only time and FreeA (100, 27, 21), consistent with analysis/settings.json. |
| High | ABC-SMC with 5,000 particles and FreeA at times 0 and 1. Click Clear while processing. The disabled textarea became empty. Auto-Generate was also enabled. During Auto-Generate ABC still allowed typing and offered no Cancel. Profile generation allowed Clear. | `20e6131d` locked all measurement edits while busy. Replayed both generators with 20,000 steps, cancelled and added row 2,16. It remained after five seconds. Deferred-promise tests also cover late completions after switching models. |
| Medium | After ABC above, change particles to 200 and FreeA to 500,400. After profiling with FreeA alone, change grid 5 to 35 and enable nuisance re-optimization. Both retained old charts and Export without a notice. | `265f0fac` labels previous results and exports. Replay showed the original 10 particles or five grid points and fixed nuisance parameters. ZIP settings retained those values. Regression tests cover reverting edits and rerunning. |

**Verification.** Nine focused tests passed, including eight that failed before their fixes and a generation success/error check. Type-check, fast (1,199), full safe (933), Chromium WASM smoke, quick build, dist verification (104 JS chunks, seven WASM artifacts), suppression and dead-code gates passed. Changed-file ESLint had zero errors and three existing warnings. Workspace lint had 167 errors in other files. Full Knip reported existing unused code. No test, workflow or budget was relaxed.

## 2026-12-29 — Model Verification

**Seed** `2026-12-29-a0257c8f816d6f3a` combines the New York date with 64 random bits. Python Random chose the entry and sampled six categories without replacement. The low 32 bits picked card 3 of 4, “Load ABC SSA” (local gallery fixture, A0 200). Chromium at 1440×900 used local Vite preview of #1242 (`f0cad3ca`, BNG3 `b7f15db6`). Reviewed 25 open PR descriptions including the separate Verification tooltip and contrast changes. Catalog requests used fixtures. No RuleHub sync.

### Journey in draw order

1. **Visualizations.** Used the binding model below with end time 40. Drag zoom showed 2–34, toggling a legend entry reduced three curves to two, and log scale rendered three. Opened Contact Map, Regulatory, Rules, Influence, Analysis and Rule Cartoons. Inspected reaction network hub metrics. Rotated and zoomed the 3D Model Explorer and switched to 2D (426 models). Ran Trajectory Explorer and selected UMAP run 26.
2. **Solvers.** ODE, SSA, NFsim, PLA, PSA and Auto returned three curves. Switched to Network during repeat runs. At A0/B0 of 5000000/4000000 edited kf to 0.98 while SSA was active, cancelled (“Simulation cancelled.”), undid to 0.1 and redid to 0.98. Restored the small model and double-clicked ODE Run. Three curves returned.
3. **Analysis.** Ran Parameter Scan, Steady State, Local Sensitivity, fitting data generation, Bifurcation, What-If Compare and Temporal firing logging. Switching to X/Y cleared the scan curve and old labels. Inspected Sobol, Profile Likelihood, ABC-SMC, Flux, Verification, PK/PD and Jupyter Export. Targeted verification probes follow below.
4. **Editor.** A slider changed both source and plot. Running directly after changing kf to 5 or renaming PhosA updated the curve and legend. Invalid BNGL marked lines 4, 4, 7 and 10, cleared the plot and disabled Run. Recovered, opened Designer and renamed the model.
5. **Persistence.** Saved, restored and compared versions. The diff showed PhosA_NEW → PhosA and kf 0.1 → 0.88. Shared kf 0.42 survived opening and reloading. Exported BNGL, SBML, NET, ODE and chart SVG/GDAT. BNGL and SBML re-import enabled Run. Parameter Estimation read 81 GDAT times and three observables. Nelder–Mead reported RMSE 1.16e-7 and “Did not converge”. The known 51 evaluations for 50 requested were flagged (#1222).
6. **Tool initialization.** `npm run test:tool-init` passed ODE, SSA and NFsim. No MCP conformance script. At 1024×680 Time Courses and Network with Explorer open/closed showed no horizontal overflow. Toggled dark mode.

The main trace had zero page errors and failed requests. All five console errors came from deliberate invalid BNGL. Five 200 ms locator timeouts were optional textarea probes. Low severity, still present — immediately after ODE completion, open Verification, add a constraint and click Run Verification. The bottom-right success alert intercepted the click for the 4.5 s probe timeout. Dismiss or wait for its five-second expiry.

### Verification reproducer and rebuilt replay

Run this short ODE and open Analysis → Verification → + Add Constraint. Keep FreeA, enter `typo` in Value and switch the operator to Constant. Each failure was visible in the DOM or downloaded files.

```bngl
begin model
begin parameters
  kf 0.1
  kr 0.05
  kcat 0.2
  A0 100
  B0 80
end parameters
begin molecule types
  A(b,p~u~p)
  B(a)
end molecule types
begin seed species
  A(b,p~u) A0
  B(a) B0
end seed species
begin observables
  Molecules FreeA A(b,p~u)
  Molecules BoundAB A(b!1).B(a!1)
  Molecules PhosA A(p~p)
end observables
begin reaction rules
  Bind: A(b,p~u) + B(a) <-> A(b!1,p~u).B(a!1) kf, kr
  Catalyze: A(b!1,p~u).B(a!1) -> A(b,p~p) + B(a) kcat
end reaction rules
end model
simulate({method=>"ode",t_end=>0.0000008,n_steps=>80})
```

| Severity | Base steps and evidence | Rebuilt Chromium replay |
|---|---|---|
| High | Set tolerance to 0, clear it, then type `1e`. The browser reported badInput, but Verification showed “1 passed” and allowed Run and Export using 0.01. | `ab3017bb` preserves the draft, marks it invalid, hides the verdict and Export, and disables Run. Completing `1e-9` yields one failure. Clearing deliberately still uses 0.01. |
| High | Clear tolerance, add FreeA ≤ 100, run and export Full result. Both passed. The disabled target and both JSON and CSV said `typo`. JSON omitted the constant tolerance and both formats assigned 0.01 to the inequality. | `aae97164` shows and exports Initial(FreeA) with 0.01. The inequality has no tolerance. Switching back restores the draft. Both CSV scopes have regression coverage. |
| Medium | Set tolerance to 0 and run. Failure Details said “Failed at t=0.0000: FreeA = 100.0000, expected constant (initial = 100.0000)”. | `d158dc8e` shows t=1e-8 and FreeA = 99.99999200000084. The exported diagnostic uses the same precision. |

**Local checks.** Six new cases failed on base. All 19 focused, 1,205 fast and 933 full safe tests passed after fixes. Type-check, changed-file ESLint, suppression and Knip budgets, quick build, dist verification (104 JS chunks and seven WASM artifacts), Chromium WASM smoke and targeted browser replay passed. Workspace lint reported 167 errors outside the changed files. Full Knip reported existing unused code.

## 2026-12-30 — SSA firing logs and temporal analysis

**Seed** `2026-12-30-8007e0141c13160b` (New York date and eight random bytes). Starting at counter 0, hash `seed-counter` with SHA-256 and take the first unsigned big-endian 32 bits modulo the remaining choices. The entry draw from blank, gallery, partial, share and narrow selected **blank**. Draw without replacement from editor, solvers, analysis, visuals, sharing and tool initialization. Chromium ran against a local Vite preview of #1246 at `9c5c3314`. Reviewed descriptions and file lists for all 29 open PRs. #1218 covers temporal setup guidance. These four issues concern completed results.

### Journey in draw order

1. Cleared Monaco at 1440×900. Loaded the A/B binding and catalysis model from the December 29 entry with `t_end=>40,n_steps=>80`. Ran ODE, SSA, NFsim, PLA, PSA and Auto. Each rendered three curves. Switched to Network during a run. Raised A0/B0 to 5,000,000/4,000,000, edited kf during SSA and cancelled. The cancellation toast appeared and Run re-enabled. Undid and redid the edit, restored the small model and double-clicked ODE Run.
2. `npm run test:tool-init` passed ODE, SSA and NFsim on the same server. No `test:mcp-conformance` script. Catalog requests used local fixtures throughout.
3. Moved a slider, edited kf from 0.1 to 5, renamed PhosA and ran directly. Curves and legend updated. Malformed BNGL cleared three curves and disabled Run. The trace contained four intentional parser diagnostics (lines 4, 4, 7 and 10) and their worker error. No uncaught page errors or failed requests. Opened Designer and renamed the document.
4. Ran a 1D scan, steady state, local sensitivity, fitting, bifurcation, What-If comparison and temporal SSA. Checked model switches for leftover labels. Inspected Sobol, Profile Likelihood, ABC-SMC, Flux, Verification, PK/PD and Jupyter controls. The separate temporal stress test below exercised both SSA and channel analysis.
5. Hid a legend entry (three curves to two), changed scale and drag-zoomed. Exercised Contact, Regulatory, Rules, Influence, Reaction analysis and Rule Cartoons. Switched the 426-model UMAP between 2D and 3D and ran a trajectory ensemble.
6. Saved, compared and restored versions. A shared kf of 0.42 survived navigation and reload. Exported and re-imported BNGL and SBML. Exported NET, ODE and a chart with GDAT. Reused the GDAT in Parameter Estimation (81 time points, three matching observables, RMSE 1.16e-7). At 1024×680, Time Courses, Network and Network with Explorer had no detected horizontal overflow. Toggled dark mode.

### Temporal reproducer and rebuilt Chromium replay

Create 26 independent molecule types `S0()` through `S25()`. Set parameter `k 1`, seed S0 with 9000 and the others with 10 each. Add `Molecules Remain S0()` and one rule per index, e.g. `loss0: S0() -> 0 k`. Append `simulate({method=>"ssa",t_end=>20,n_steps=>40,seed=>42})` after the model. Parse, open Temporal, click **Run SSA with Firing Log** then **Analyze Information Flow**. No console errors on either replay.

| Severity | Reproduction and evidence on base | Rebuilt result |
|---|---|---|
| High | Export Full result. Every CSV and JSON event claimed propensity 1, even as S0 depleted. The binary record contains only time, reaction index and rule index. | `ec146111` leaves the CSV field blank and omits the JSON property for all 9,250 events. Recorded values remain exportable. |
| High | Read BNG3 Channels and Active Channels, then compare the JSON summary. Both views reported 27 total and 26 active for 26 reactions. | `a819b732` reports 26 and 26. Tests also cover inactive and higher-index channels. |
| High | Choose Show all 26. Focus the End slider and press Home (end about 0.010129). Current view contained 101 loss0 events among 103 total. The row drew 34 ticks and said 9,000 because sampling preceded filtering. | `15ad9cbc` draws and counts 101. Reset restores 9,000 with an explained 3,000-tick display limit. |
| Medium | At full range with “Showing 25 of 26”, export Current view, then Show all 26 and repeat. Both CSVs included 9,250 events from 26 channels. | `3a6788be` exports 9,240 events from 25 channels by default. Show all and Full result preserve all 9,250. |

**Verification.** Five regression cases failed on the base. Passed 16 focused tests, 1,210 fast tests, 933 full safe tests, Chromium WASM smoke, type-check, changed-file ESLint (five warnings), suppression and dead-code budgets, quick build and dist verification (104 JS chunks and seven WASM artifacts). Compared exported rows before and after the rebuild. All event indices, times and channel indices matched. Workspace lint reported 167 errors outside modified files. Full Knip reported existing unused code.

## 2026-12-31 — Time courses and steady-state exports

**Seed** `2026-12-31-ff89e04376ebe4cec8da905e` (New York date plus 12 random bytes). Draw the first unsigned big-endian 32 bits of SHA-256 of `seed:counter`, starting at 0, modulo the choice count. Entry choices were blank, gallery, partial, share and narrow. The first draw picked **blank**. Apply descending Fisher–Yates to editor, solvers, analysis, views, persist and tools with the remaining draws. Chromium used Vite preview of #1250 at `606e8f50` with local catalog fixtures. Reviewed the descriptions and file lists of 33 open PRs, including #1225 on expression entry and #1237 on Reset View.

### Journey in draw order

1. Cleared Monaco at 1440×900. Moved a parameter slider, changed kf from 0.1 to 5 and renamed PhosA before Run. The curves and legend changed. Pasted malformed BNGL. The three curves cleared and Run disabled. The trace contained four expected syntax diagnostics on lines 4, 4, 7 and 10 plus the worker parse error. Opened Designer and renamed the file.
2. Drag-zoomed to ticks 2–34, hid a series (three paths to two), changed Y scale, exercised Contact Map, Regulatory, Rules, Influence, Reaction network analysis and Rule Cartoons. Rotated the 426-model UMAP, switched between 3D and 2D, ran a trajectory ensemble and selected Run #1.
3. Saved, diffed and restored versions. Shared kf 0.42, opened the link and reloaded. Both loads preserved the value. Exported and re-imported BNGL and SBML, exported NET and ODE and downloaded the chart ZIP. Reused its GDAT in Parameter Estimation (81 time points, three matched observables, RMSE 1.16e-7).
4. `npm run test:tool-init` passed ODE, SSA and NFsim. No `test:mcp-conformance` script exists.
5. Ran a 1D parameter scan, steady state, local sensitivity, fitting data generation, bifurcation, What-If Compare and temporal SSA. Checked model switches and inspected Sobol, Profile Likelihood, ABC-SMC, Flux, Verification, PK/PD and Jupyter controls.
6. ODE, SSA, NFsim, PLA, PSA and Auto each produced three curves. Switched to Network on a rapid rerun. Raised A0/B0 to 5,000,000/4,000,000, edited kf to 0.98 while SSA was running and cancelled. Run re-enabled. Undo and redo returned 0.1 and 0.98. Restored the small model and double-clicked ODE Run. No uncaught page errors or failed network requests. At 1024×680 the horizontal overflow checks passed on Time Courses, Network and Network with Explorer. Toggled dark mode.

### Targeted Playwright findings and rebuilt replay

Parse and run the following model. For each download choose Export → Current view → Data → GDAT and inspect the file inside the ZIP if a figure is included. The four discrepancies produced no console errors.

```bngl
begin model
begin parameters
  kf 0.1
  kr 0.05
  kcat 0.2
  A0 100
  B0 80
end parameters
begin molecule types
  A(b,p~u~p)
  B(a)
end molecule types
begin seed species
  A(b,p~u) A0
  B(a) B0
end seed species
begin observables
  Molecules FreeA A(b,p~u)
  Molecules BoundAB A(b!1).B(a!1)
  Molecules PhosA A(p~p)
end observables
begin reaction rules
  Bind: A(b,p~u) + B(a) <-> A(b!1,p~u).B(a!1) kf, kr
  Catalyze: A(b!1,p~u).B(a!1) -> A(b,p~p) + B(a) kcat
end reaction rules
end model
simulate({method=>"ode",t_end=>40,n_steps=>80})
```

| Severity | Reproduction and evidence on base | Verified after rebuild |
|---|---|---|
| High | Open Steady State after the ODE run. At the displayed endpoint t = 40 the CSV listed PhosA, BoundAB and FreeA. GDAT gave three rows beginning with NaN under “observable value” because it sent the ranked text labels to a numeric writer. | `fb840ea2` writes one row at 40 under time, PhosA, BoundAB and FreeA. The values still match the ranked CSV. |
| High | In Time Courses add the math expression Rate = FreeA / time. The dashed path started at (86, 312) and the first GDAT row was 0, 100, 0, 0, 0. The evaluator's undefined result became a measured zero. | `fc04ea95` shows a warning and starts the curve at t = 0.5 (x = 92.525). GDAT records NaN at zero and 53.76427535871662 at 0.5. CSV leaves the missing cell empty. |
| Medium | On the original linear chart toggle X to Log, without zoom. The plot excluded t = 0 but Current view still had 81 rows starting at zero. | `6f7066f5` exports 80 samples starting at 0.5 in original units. Returning to linear restores all 81. |
| High | With Rate visible on the linear chart, click Search and enter BoundAB. The legend and GDAT contained only BoundAB but the DOM had two path.recharts-line-curve elements. The extra dashed line had no legend entry. | `206a767b` leaves one path, one legend entry and one observable column. The regression also checks searching for Rate and returning to All. |
| Low, open | Immediately after consecutive successful exports at 1440×900, return to Time Courses, expand Custom Expressions and click Add. The bottom-right success alert intercepted the pointer for the first 4.5-second attempt. | Retrying with a longer wait allowed the toast to clear. No toast change in this PR. |

**Local verification.** Each new test failed before its fix and passed afterward. Four focused tests, 1,214 fast and 933 full safe tests, type-check, quick build, dist verification (104 JS chunks, seven WASM artifacts), Chromium WASM smoke, suppression and dead-code budgets passed. All four targeted browser assertions passed against the rebuilt preview. Changed-file ESLint reported zero errors and eight warnings. Workspace lint reported 167 errors elsewhere. Full Knip listed existing unused items.

## 2027-01-01 — What-If exports, chart scales and status messages

**Seed** `2027-01-01-32ab6ae0b72dc441383d665b` combined the New York date with 12 random bytes. Starting at counter 0, take the first unsigned big-endian 32 bits of SHA-256(`seed:counter`) modulo the number of choices. Draw from blank, gallery, partial, share, narrow, then shuffle editor, solvers, analysis, views, persist, tools with descending Fisher–Yates. Chromium started at **1024×680** on a local Vite preview of #1257 (`fb0f1b6a`). Used local catalog fixtures. Reviewed 37 open PRs including #1218 (comparison cancellation), #1216 (decimation), #1257 (Time Courses exports) and #1258 (comparison code splitting).

### Journey in draw order

1. **Views.** Used the December 31 BNGL block above throughout unless noted. Dragged Time Courses to ticks 3–30, hid and restored a legend item (three paths to two), toggled log Y, opened Contact Map, Regulatory, Rules, Influence, Reaction network analysis and Rule Cartoons. Switched the 426-model UMAP between 3D and 2D, dragged and zoomed it, ran a trajectory ensemble and selected Run #45.
2. **Editor.** Moved the first of five sliders, changed kf from 0.1 to 5 and renamed PhosA before Run. Both chart and legend updated. Pasted malformed BNGL with a broken expression, missing parenthesis and extra arrow. All three curves disappeared and Run disabled. Trace inspection found only four expected syntax diagnostics (lines 4, 4, 7, 10) and the worker parse error. Recovered and opened Designer.
3. **Initialization.** `npm run test:tool-init` passed ODE, SSA and NFsim on the preview. This checkout has no `test:mcp-conformance` script.
4. **Persistence.** Saved and restored versions, verified the diff from kf 0.1 to 0.88 and loaded a 439-character share link with kf 0.42 before and after reload. Re-imported downloaded BNGL and SBML successfully, exported NET and ODE and loaded the Current view GDAT into Parameter Estimation. All 81 times and three observables matched.
5. **Analysis.** Ran a 1D parameter scan, steady state, local sensitivity/FIM, fit data generation, Nelder–Mead, bifurcation continuation, What-If kf × 2 and temporal SSA. Checked model transitions for old labels. Inspected Sobol, Profile Likelihood, ABC-SMC, Flux, Verification, PK/PD and Jupyter panels without running them.
6. **Solvers.** ODE, SSA, NFsim, PLA, PSA and Auto each produced three curves. Switched to Network on rapid rerun. At A0/B0 of 5,000,000/4,000,000 edited kf to 0.98 during SSA and cancelled. Run re-enabled, undo and redo restored 0.1 and 0.98 respectively. Double-clicked ODE Run on the small model. No page errors, failed requests or HTTP errors. At 1024×680 Time Courses, Network and Network with Explorer had no unscrollable horizontal overflow. Toggled dark mode.

### Reproductions and rebuilt Chromium replay

At 1440×900 run the same model and select Analysis → What-If Compare → kf → 2× → Compare. These issues produced no console exceptions.

| Severity | Steps and evidence before repair | Replay |
|---|---|---|
| High | Drag across the middle half of the plot. Ticks read 10–30. Export → Current view → CSV still wrote 81 rows from 0 to 40. Switch X to log and repeat. The hidden zero row remained. | `919bd222` exported exactly 41 times from 10 through 30, then 80 from 0.5 through 40. Vitest also verified a reversed log zoom, reset and untrimmed Full result. |
| Medium | On Time Courses or What-If drag from the first sample to the midpoint. Ticks stayed at 0–40. Change t_end to 0.0004, rerun and drag across the middle half. Both charts kept the entire range. Zero failed a truthiness check and the fixed 0.001 cutoff exceeded the whole run. | `80801774` zoomed to 0–20 and 0.0001–0.0003 on both plots. A click without motion still leaves the range alone. |
| Medium | Toggle Y to log and double-click PhosA (base). Six paths dropped to one, yet the ticks still began at 0.001. The first positive value was 5.3001. Hidden FreeA and log gaps converted to numeric zero distorted the bounds. | `8595bb1e` uses finite plotted values from visible series. The isolated chart dropped the 0.001 tick. |
| Medium | Immediately after Run, switch between Network and Time Courses every second. The five-second success alert was still present at 6.388 s. On a quick comparison it intercepted Reset View clicks for 4.5 s. A new close handler restarted the timer on each parent render. | `d8b55b35` kept the original deadline and used the latest handler. Visible at 4.269 s, gone by 5.343 s. Reset View worked during replay. A new notice still gets five seconds. |
| Low, known | In Parameter Estimation paste the downloaded GDAT, request 50 evaluations and run Nelder–Mead. The panel reported RMSE 1.16e-7, 51 evaluations, the explicit budget warning and “Did not converge”. | Previously tracked by #1222. The upstream count and warning remain unchanged. |

**Verification.** Each regression failed before its fix. Seven focused tests and all four targeted Playwright replays passed, along with type-check, 1,221 fast tests, 933 full safe tests, quick build, dist verification (104 JS chunks and seven WASM artifacts), Chromium BNG3 smoke, suppression and dead-code budgets. Changed-file ESLint reported zero errors and eight warnings. Full workspace lint reported 167 errors in unchanged files and standalone Knip listed existing unused items.
