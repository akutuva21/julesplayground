# Live Site Audit Log (`https://ruleworld.github.io/bngplayground/`)

Daily exploratory "first-time beginner" audit ledger for the live deployed BNG Playground site.

---

## 2026-12-19 — Exploratory Live-Site Audit & Fixes

- **Target:** `https://ruleworld.github.io/bngplayground/` (BNG3 `0995e171`), viewport `1280x800` (with Explorer closed and open).
- **Open PRs checked for deduplication:** `#1170` (`fix/audit-2026-12-19`), `#1171` (`perf-ux/daily-opt-2026-12-19`), `#1172` (`fix/daily-redteam-2026-12-19`).
- **Prior pending note folded in:** Earlier 2026-12-19 automation verification smoke run on default model `AB` (`0px` horizontal overflow with Explorer closed/open, BNG3 WASM `0995e171`, `simulation-results_2026-12-19_0505.zip` inspected cleanly, `0` page errors).
- **Random models tested (seeded `2026-12-19-8a59bbcb` / `2026-12-19-p3-entropy`):**
  - Default `AB` (ODE, plus careless empty/whitespace/gibberish/broken-rule/undefined-parameter editor abuse & negative/zero/blank/huge `T End`/`Steps` abuse)
  - `Compartment Endocytosis` (Feature Demos & NFsim; compartmental ODE)
  - `Compartment Nuclear Transport` (Feature Demos & NFsim; compartmental ODE, CSV export verified)
  - `Interferon Signaling` (Immunology)
  - `LR` (Tutorials; ODE, CSV export verified, full post-simulation Analysis sweep)
  - `Mitra 2019` (`Fcerig (fceri gamma2)`, Published Models — uses PyBioNetFit `kp1__FREE` placeholder parameters; flagged as upstream RuleHub model note)
- **Controls & tabs exercised:**
  - **Header:** Code / Designer Mode (including natural-language input check), Explorer toggle, inline rename (including blank rename guard), Share modal, BNGL Syntax Guide, About, Contact Us (`mailto:`), Theme toggle.
  - **Editor toolbar & exports:** Models gallery (categories + semantic & keyword search), Format, Parse, Run, Simulation Options popover (`Auto`/`ODE`/`SSA`/`PLA`/`PSA`/`NFsim`, `T End`, `Steps`), Parameter Sliders (rapid drags), Export BNGL / SBML / SED-ML / OMEX / NET / ODE.
  - **Time Courses:** Legend toggle & double-click isolate, All, X/Y Linear/Log scale toggles, Custom Expressions (invalid & valid math expressions), Reset View, Export current view CSV.
  - **Network (all 5 subtabs):** Contact Map, Regulatory, Rules Inspector, Influence, Analysis.
  - **Analysis dropdown (all 18 tabs, pre- and post-simulation):** Parameter Scan, Local Sensitivity, Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory, Trajectory Explorer, Flux Analysis, Rule Cartoons, What-If Compare, Verification, Model Explorer, Jupyter Export (`.ipynb` download verified), Version History, PK/PD Framework.
  - **Workspace (OPFS):** Opened Explorer (`0px` horizontal overflow at `1280x800`), created Browser Project (`AuditProject2026`), opened New File input, closed project, verified Recent Projects entry.

### Findings Fixed in This PR

1. **[HIGH] `Export SED-ML` and `Export OMEX` fail 100% of the time on default `Auto` method (and ignore live Options method switches)**
   - **Repro:** Load any model on the default `Auto` method (or switch method in `Options` without re-running) -> click `Export` -> click `Export SED-ML` or `Export OMEX`.
   - **Observed:** Zero file downloaded; worker fails with `[EXPORT_ERROR] (interchange) Unsupported SED-ML simulation method: default`, while UI shows a generic error with no recovery hint.
   - **Fix:** Added `normalizeSedMLMethod(method, model)` in `services/exportSedML.ts` (shared with `services/exportOMEX.ts` and `App.tsx`) using `resolveAutoMethod` to resolve `'default'` -> `'ode' | 'ssa' | 'nf'` and map `'nfsim'` -> `'nf'`, wired live method changes from `SimulationControls` -> `EditorPanel` -> `App.tsx`, and surfaced actionable errors when unsupported methods (`PLA`/`PSA`) are selected.
2. **[HIGH] Clearing the editor -> `Parse` leaves `▶ Run` enabled with misleading warning -> `Run` fails with internal developer jargon**
   - **Repro:** Clear the editor (empty or whitespace-only) -> click `Parse` -> click `▶ Run`.
   - **Observed:** `Parse` reports `"Model parsed with validation issues. Review the warnings panel."` and leaves `▶ Run` enabled; clicking `▶ Run` throws `"Simulation requires original BNGL source for BNG3 WASM execution; legacy TS simulation fallback has been removed."`.
   - **Fix:** Guarded empty/whitespace source upfront in `App.tsx` (`handleParse` and `handleSimulate`) to clear `model` (disabling `▶ Run`) and display `"Editor is empty. Enter a BNGL model or click Models to load an example."`.
3. **[HIGH] Invalid `T End` (`<= 0`, blank) and `Steps` (`< 1`, non-integer, blank) silently fall back with a misleading green `"Simulation completed"` toast**
   - **Repro:** Open `Options`, enter `T End = -10` and `Steps = 0`, close popover, click `▶ Run`.
   - **Observed:** No validation message; silently falls back while leaving `-10` and `0` in the fields and flashing `"Simulation (ode) completed"`.
   - **Fix:** Added `validateSimulationControlOptions` in `components/SimulationControls.tsx` with `min`/`step`/`aria-invalid`, inline `role="alert"` messages, a red indicator on the `Options` button when invalid, and reopening the Options popover instead of running when the user clicks `▶ Run` with invalid inputs.
4. **[MEDIUM] Model Gallery primary search returns 18–19 unrelated models for gibberish queries (`"zzzzznotamodel"`)**
   - **Repro:** Click `Models` -> type `"zzzzznotamodel"` in the primary search box.
   - **Observed:** Displays `"Found 19 semantically similar models"` (`Wacky Zombie Infection`, `Wacky Alchemy Stone`, etc.) with no cosine similarity floor and hides the keyword filter.
   - **Fix:** Added `MIN_SEMANTIC_SIMILARITY_SCORE = 0.35` (empirically separating real biological queries `>= 0.47` from gibberish `<= 0.31`) in `components/ExampleGalleryModal.tsx`, added `onQueryChange` to `components/SemanticSearchInput.tsx`, added keyword fallback when semantic hits fall below threshold, rendered `"No models match \"<query>\""` with a working `"Clear & browse categories"` reset, and cleaned up two `react-hooks/set-state-in-effect` lint errors in both components.

### Remaining Non-Blocking / Upstream Observations

- **[LOW / Upstream RuleHub]** First card in `Published Models` (`Mitra 2019` / `Fcerig (fceri gamma2)`) contains PyBioNetFit placeholder parameters (`kp1__FREE`) that fail parsing; out of scope because RuleHub models are not modified here.
- **[LOW / Upstream BNG3 WASM]** Upstream BNG3 WASM logs ANTLR stderr (`line 1:0 mismatched input '<EOF>'`) to `console.error` during routine parsing/simulation; `0` uncaught `pageerror`s occurred.

---

## 2026-12-20 — Exploratory Live-Site Audit & Fixes

- **Target:** `https://ruleworld.github.io/bngplayground/` (BNG3 `0995e171`), viewport `1280x800` (Explorer closed and open, verified `0px` horizontal overflow, `0` clipped buttons, `0` overlapping controls).
- **Open PRs checked for deduplication:** `#1190` (`perf-ux/daily-opt-2026-12-20`), `#1191` (`fix/daily-redteam-2026-12-20`).
- **Random models & stress inputs tested (seeded `2026-12-20-84c790f5` / `2026-12-20-7488a7ff` / `2026-12-20-p4-88581176`):**
  - Default `AB` (ODE, plus careless empty/broken-rule/unparsed edits, negative/zero Options inputs, rapid parameter slider drags, full export matrix)
  - `NFsim Hybrid Particle Field` (Feature Demos & NFsim)
  - `ABp Approx` (Tutorials)
  - `E2f Rb Cell Cycle Switch` (Cell Cycle)
  - `Faeder 2003` (Published Models — 19 rules; Full Result Export ZIP inspected cleanly)
  - Custom two-stage equilibration + stimulation model (`suffix=>"equil"` + `suffix=>"stim"`, `continue=>1`; Full Result Export ZIP verified `observables_equil.gdat`, `observables_stim.gdat`, `species_equil.csv`, `species_stim.csv`, and `manifest.json`)
  - Designer Mode clueless plain-English input + `Code <-> Designer Mode` round-trip
- **Controls & tabs exercised:**
  - **Header:** Code / Designer Mode, Explorer toggle, inline rename (including blank rename guard), Share modal, BNGL Syntax Guide, About, Help & Resources, Theme toggle.
  - **Editor toolbar & exports:** Models gallery (categories + search), Load (`BioModels` import modal invalid-ID & Escape check), Export BNGL / SBML / SED-ML / OMEX / NET / ODE, Format, Parse, Run, Options popover, Parameter Sliders, Hide/Expand panel.
  - **Time Courses:** Legend toggle/isolate, All, Search filter (including no-match check), X/Y Linear/Log scale, Custom Expressions (invalid & valid), Reset View, Results Export Dialog (Current View ZIP + Full Result ZIP inspected with `jszip`).
  - **Network (all 5 subtabs):** Contact Map, Regulatory, Rules, Influence, Analysis.
  - **Analysis dropdown (all 18 tabs, pre- and post-simulation + interactive runs & model-switch stale-state checks):** Parameter Scan, Local Sensitivity, Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory, Trajectory Explorer (5-trajectory ensemble + ZIP export verified), Flux Analysis, Rule Cartoons, What-If Compare, Verification, Model Explorer (`umap.html` iframe verified), Jupyter Export (`.ipynb` 20-cell JSON verified), Version History, PK/PD Framework.
  - **Workspace (OPFS):** Created Browser Project (`RoundTrip2026`), created `second.bngl`, customized Simulation Options (`T End = 77`, `Steps = 150`), exported project ZIP (`['second.bngl', 'AB.bngl']`), closed project, reopened from Recent Projects, verified both files and persisted Simulation Options.

### Findings Fixed in This PR

1. **[HIGH] Clicking `Designer Mode` silently overwrites Code Mode's BNGL source with the default `Lck/TCR` template and permanently wipes model name/ID to `Untitled.bngl`**
   - **Repro:** Load `AB` (or edit/rename any model in Code Mode) -> click `Designer Mode` in the header -> click `Code` without syncing anything.
   - **Observed:** `DesignerPanelContent` runs an unconditional mount `useEffect` that calls `onCodeChange(lastGeneratedCode)` with `DEFAULT_TEXT`, destroying the user's Code Mode BNGL, while `App.tsx`'s `handleViewModeChange` sets `loadedModelId(null)` and `loadedModelName(null)` and never restores them on return to `Code` (breaking header title, export filenames, share links, and version history keys).
   - **Fix:** Removed the automatic mount-time `onCodeChange` `useEffect` from `components/DesignerPanelContent.tsx` (explicit `Sync and Visualize` / INDRA actions still push generated code), and preserved/restored Code Mode's `{ name, id }` in `App.tsx` across `Code <-> Designer Mode` switches unless the user explicitly commits a Designer-generated model.
2. **[HIGH] Obsolete `window.confirm("⚠️ Large Model Detected ... 30-60 seconds")` gate blocks fast BNG3 models (<1s) and silently breaks `▶ Run` in sandboxed Share embeds**
   - **Repro:** Load `E2f Rb Cell Cycle Switch` (9 rules) or `Faeder 2003` (19 rules) -> click `▶ Run`.
   - **Observed:** Legacy pre-WASM heuristic (`seedCount * ruleCount^1.5 * molTypeCount > 150`) triggers a blocking browser `window.confirm` popup claiming a 30–60s freeze even though BNG3 WASM completes both models in `0.5s`–`0.9s`; in sandboxed `<iframe src="...">` Share embeds where `window.confirm` is suppressed (`false`), `▶ Run` becomes a silent dead click.
   - **Fix:** Removed the obsolete blocking `window.confirm` complexity gate in `App.tsx` so BNG3 WASM runs non-blockingly in the Web Worker with live progress and `Cancel`.
3. **[HIGH] `ProfileLikelihoodTab` accepts invalid/negative `Grid Resolution` and `Range Factor`, shows `[val/-5 to val*-5]`, reports bogus `✅ Analysis Complete` (`PRACTICALLY UNIDENTIFIABLE`), and references nonexistent `'Generate Synthetic Data'` button**
   - **Repro:** Open `Analysis -> Profile Likelihood`, enter `Grid Resolution = 0` and `Range Factor = -5`, click `Start Analysis` (or click `Clear` on Experimental Data and click `Start Analysis`).
   - **Observed:** Renders `Scan range: [val/-5 to val*-5]`, runs with `num_grid_points: 0`, and displays `✅ Analysis Complete` declaring all parameters `PRACTICALLY UNIDENTIFIABLE`; empty-data error tells beginners to click `'Generate Synthetic Data'` instead of `'Auto-Generate'`.
   - **Fix:** Added `validateProfileLikelihoodConfig` (`3 <= nGrid <= 200` integer, `1 < rangeFactor <= 1000` finite) with `min`/`max`/`aria-invalid` and inline `role="alert"` messages in `components/tabs/ProfileLikelihoodTab.tsx`, disabled both `Start Analysis` CTAs when invalid, suppressed nonsensical range previews, and updated the empty-data error to reference `'Auto-Generate'`.
4. **[HIGH] `ABCSMCTab` selects 0 priors on non-`AB` models and accepts invalid/empty `Particle Count`, `Populations`, or inverted prior bounds (`min >= max`), risking `NaN` worker inputs**
   - **Repro:** Load `LR` (parameters `L_tot`, `R_tot`, `kp1`, `km1`) -> open `Analysis -> ABC-SMC` -> 0 priors active and `Start Inference` disabled with no sidebar explanation; or on `AB`, enter `Particle Count = 0` / invert `ka` prior `min >= max`.
   - **Observed:** Parameter activation heuristic only matched `ka`/`kd`/`*0`; invalid numeric inputs coerced to `0`/`NaN` (`Math.max(10, NaN) === NaN`) and `Math.log` posterior marker broke when `spec.min <= 0`.
   - **Fix:** Added `buildInitialAbcPriors` (falling back to the first 2 model parameters when none match `ka`/`kd`/`*0`) and `validateAbcSmcConfig` (`10 <= nParticles <= 5000`, `1 <= nPopulations <= 50`, finite `min < max` per active prior) with inline `role="alert"` validation, visible disabled-reason guidance under `Start Inference`, and linear fallback for non-positive prior range indicators in `components/tabs/ABCSMCTab.tsx`.

### Live-Only Issues Already Fixed on `origin/main` (Not Re-Fixed)

- `Share` modal ignoring `Escape`, `Export SED-ML`/`Export OMEX` failing on default `Auto` method, and invalid `T End`/`Steps` silently running with green toast were observed on the live GitHub Pages deploy but verified already fixed on `origin/main` preview.


## 2026-12-21 — Live Site Exploratory Audit (`https://ruleworld.github.io/bngplayground/`)

- **Base commit:** `origin/main` (`341cc5db`, no open `fix/live-audit-*` PRs; skipped items already covered by open PRs `#1197`, `#1198`, `#1199`, `#1200`).
- **Random seed:** `2026-12-21-87127c32cf31`
- **Random models tested from live Model Gallery (plus default `AB` and gallery `TLR4`/`LR` search hit):**
  1. `Feature Synthesis Degradation Ss` (*Feature Demos & NFsim* — ODE): parsed, simulated (`1.5s`), Time Courses (Y Log/Linear, legend toggle/isolate/All, search filter, Custom Expressions, Reset View, Current View ZIP with 201 rows verified via `jszip`), all 6 Editor exports (`BNGL`, `SBML`, `SED-ML`, `OMEX` 4-entry archive, `NET`, `ODE`), and all 5 Network subtabs (`Contact Map`, `Regulatory`, `Rules`, `Influence`, `Analysis`).
  2. `Ordyan 2020` / `CaMKII_holo` (*Published Models* — NFsim, `gml=>1000000, t_end=>600, n_steps=>100000`): loaded and parsed, then crashed Chromium tab (`Target crashed`) during simulation (logged for follow-up below).
  3. `Organelle Transport Struct` (*Tutorials* — ODE): parsed and simulated cleanly (`chartVisible: true`).
- **Controls & tabs exercised:**
  - **Header & layout:** `1280x800` and cramped `1024x720` with Explorer open (0 horizontal overflow, 0 clipped buttons), Code <-> Designer Mode round-trip (code & model title preserved), inline rename (blank guard + valid rename), Theme toggle, Share / About / Syntax Guide modals (`Escape` check), Hide Editor -> Split restore.
  - **Editor toolbar & careless inputs:** Blank editor (`Format`, `Parse`, `Run`), broken BNGL with unresolved parameter, Simulation Options popover (`T End = -5`, `Steps = 0` inline alerts), Parameter Sliders drag + Reset, BioModels invalid-ID check, all 6 Editor exports.
  - **All 18 Analysis dropdown tabs (pre- and post-simulation + bad-input hammering):** Parameter Scan, Local Sensitivity, Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC (Inference), Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory (`Run SSA with Firing Log`), Trajectory Explorer (3-run ensemble + Export ZIP modal), Flux Analysis, Rule Cartoons, What-If Compare, Verification, Model Explorer (`umap.html` iframe), Jupyter Export (`.ipynb` 20-cell JSON verified), Version History (snapshot save), PK/PD Framework.
  - **Workspace (OPFS):** Opened Explorer, created Browser Project (`LiveAuditOPFS`), verified file/folder/archive/settings/close controls.

### Findings Fixed in This PR

1. **[HIGH] `SobolSensitivityTab` has no Cancel button and never aborts in-flight worker sweeps on tab switch or model switch, freezing subsequent simulations**
   - **Repro:** Open `Analysis -> Global Sensitivity (Sobol)`, start a sweep (`N = 1024` or on a large model), then try to cancel or switch to `Steady State` -> `Run to Steady State`.
   - **Observed:** `handleRun` created a local `AbortController` that was never stored in a ref or aborted on unmount/model change, and rendered no `Cancel` control. Switching tabs left heavy Sobol runs saturating the worker and locking subsequent actions behind a stuck `Simulation progress` overlay; inverted bounds also stayed clickable until submit.
   - **Fix:** Added `abortControllerRef`, `runGenerationRef`, `useEffect(..., [model])` cleanup on unmount/model switch, a live `Cancel` button while running, and inline parameter-bound validation disabling both `Start Analysis` CTAs in `components/tabs/SobolSensitivityTab.tsx`.
2. **[HIGH] `ResultsExportDialogBody` opens to an empty disabled `Current view` after running `Trajectory Explorer` (`<=3` runs / unselected run), and `TrajectoryExplorerTab` silently coerces invalid `Ensemble Size`, `T End`, and `Steps`**
   - **Repro:** Open `Analysis -> Trajectory Explorer`, enter `Ensemble Size = 0`, `T End = -5`, `Steps = 0` (button stays enabled with no alert); then run 3 trajectories and click `📥 Export` -> modal opens on `Current view` displaying `"No completed result is available for this scope yet. 0 items selected"` with `Export current view` disabled.
   - **Fix:** Updated `components/ResultsExportDialogBody.tsx` to default to `'full'` scope whenever `'current'` has 0 available artifacts and `'full'` has completed output (plus plain-English guidance if manually switching to an empty scope). Added `validateTrajectoryExplorerConfig` with raw string `Ensemble Size` state, `aria-invalid`, inline `role="alert"` feedback, and disabled `☄️ Run Ensemble` state in `components/tabs/TrajectoryExplorerTab.tsx`.
3. **[HIGH] `PKPDTab` accepts negative/zero `Dose`, invalid `Drug Name`, non-positive `Infusion Duration`, and inverted `Therapeutic Window`, silently overwriting the editor with `Dose -100` and reporting `"Simulation (ode) completed"`**
   - **Repro:** Open `Analysis -> PK/PD Framework`, set `Dose (mg) = -100`, click `Generate Model`.
   - **Observed:** Generated `Dose -100 # mg` into the live BNGL editor and auto-ran ODE simulation with negative concentrations; changing `Dose` also left the Dosing Schedule card displaying stale `100mg` amounts.
   - **Fix:** Added `validatePKPDConfig` in `components/tabs/PKPDTab.tsx` checking valid BNGL `Drug Name`, positive `Dose`, positive `Infusion Duration` (`iv_infusion`), and ordered non-negative `Therapeutic Window`, with inline `role="alert"` feedback, `aria-invalid`, disabled `Generate Model` when invalid, derived dosing event amounts synced to `Dose`, and guarded `<ReferenceArea>` + async NCA computation.
4. **[HIGH] `BifurcationTab` accepts inverted `Start Value >= End Value` and `Max Steps <= 0` / blank (`NaN`), passing invalid `param_min > param_max` and `num_steps: 0`/`NaN` to BNG3**
   - **Repro:** Open `Analysis -> Bifurcation Analysis`, set `Start Value = 50`, `End Value = 5`, `Max Steps = 0`.
   - **Observed:** `Run Continuation` stayed enabled with no inline validation; `maxSteps` was never validated and blank input coerced to `NaN` (`Array.from({ length: NaN })`).
   - **Fix:** Added `validateBifurcationConfig` (`Start Value < End Value`, integer `2 <= Max Steps <= 5000`) with raw string inputs, `aria-invalid`, inline `role="alert"` banner, and disabled `Run Continuation` button in `components/tabs/BifurcationTab.tsx`.

### Remaining Observations Logged for Follow-Up

- **[HIGH] `Ordyan 2020` (`CaMKII_holo`) NFsim action with `n_steps=>100000` crashed Chromium tab (`Target crashed`)** during live simulation (likely memory pressure from 100k output rows across many observables in WASM/worker serialization or chart rendering).
- **[MEDIUM] Gallery models containing file-backed BNG2 actions (e.g., `writemfile` on TLR4/Toggle, `writesbml`/`writexml`/`readfile`) fail in hosted WASM mode with cryptic error `[RESUME_ERROR] (simulation) HOST_FS_UNSUPPORTED: file-backed action 'writemfile' is disabled in hosted mode`** — needs plain-English beginner recovery guidance or hosted-mode handling.
- **[LOW] Model Gallery `Published Models` shows 6 cards all titled `"Mitra 2019"`** without differentiating variant subtitles in the card title, making them hard to distinguish at a glance.


---

## 2026-12-22 — Live Site Exploratory Audit (`https://ruleworld.github.io/bngplayground/`)

- **Base commit:** `origin/fix/live-audit-2026-12-21` (`6fb34fe9`, stacked on open PR `#1201`; deduplicated against open PRs `#1197`–`#1205`).
- **Random seed:** `2026-12-22-01b22788799d` (plus earlier crawl seed `2026-12-22-bb8a6aaf1fae`).
- **Random models tested from live Model Gallery (plus default `AB`, `LR`, and multi-stage `writeMfile()` stress model):**
  1. `P53 Mdm2 Oscillator` (*Cell Cycle*): loaded, parsed, simulated cleanly (`404ms`, chart rendered).
  2. `Complement Activation Cascade` (*Example Models*): loaded, parsed, simulated cleanly (`404ms`, chart rendered).
  3. `Feature Global Functions Scan` (*Feature Demos & NFsim*): loaded, parsed, simulated cleanly (`403ms`, chart rendered).
  4. Earlier crawl models also verified: `Viral Sensing Innate Immunity` (*Immunology*), `Compartment Organelle Exchange` (*Feature Demos & NFsim*), and `Cs Regex Nfa` (*Example Models*) — all simulated cleanly.
- **Controls & tabs exercised:**
  - **Header & layout:** `1280x800` and cramped `1024x720` with Explorer closed and open, Code <-> Designer Mode (with plain-English clueless input), inline rename (blank guard + valid rename `CluelessTestModel`), Share modal + live Share URL round-trip in a second page (`title="CluelessTestModel"`, 0 errors), Syntax Guide, About, Theme toggle, Hide/Show Editor.
  - **Editor toolbar & exports:** Models gallery (category switching + search), Load (`BioModels` invalid-ID check), all 6 Editor exports (`BNGL`, `SBML`, `SED-ML`, `OMEX` 4-entry archive, `NET`, `ODE`), Format, Parse, Run, Parameter Sliders (rapid drag + Reset).
  - **Time Courses:** X/Y Linear & Log scales, Reset View, Custom Expressions (`1 / 0 + ???`, `NonExistentVar + 5`, `A / 0`), Results Export Dialog (`Current View` ZIP + `Full Result` ZIP verified via `jszip`: `manifest.json`, `observables.gdat`, `species.csv`, `model.bngl`, `settings.json`).
  - **Network (all 5 subtabs):** Contact Map, Regulatory (`ARGraphViewer`), Rules, Influence (`InfluenceGraphViewer`), Analysis (`NetworkAnalysisTab`) — checked layout clipping with Explorer open at `1280x800` and `1024x720`.
  - **Analysis dropdown (all 18 tabs, bad-input hammering + model-switch checks):** Parameter Scan (1D & 2D), Local Sensitivity (`FIMTab`), Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory (`Run SSA with Firing Log`), Trajectory Explorer, Flux Analysis, Rule Cartoons, What-If Compare, Verification, Model Explorer, Jupyter Export, Version History, PK/PD Framework.
  - **Workspace (OPFS):** Opened Explorer, created Browser Project (`AuditProjectDec22`), added file (`extra_model.bngl`), checked cramped layout and Explorer controls.

### Findings Fixed in This PR

1. **[HIGH] `ParameterEstimationTab` snaps cleared `Nominal`/`Min`/`Max` inputs to `0`, leaves `Run Estimation` enabled on invalid bounds/budget, references nonexistent `"Generate from Simulation"` button, and swallows `Auto-Generate` failures**
   - **Repro:** Open `Analysis -> Parameter Estimation (VI)` -> default textarea says `"Click Generate from Simulation"` while `Run Estimation` is disabled with no hint; clear `Min` (`pe-min-*`) -> snaps to `0` (`Max` blank -> `0`, inverting bounds); enter `Evaluation budget = -5` -> `Run Estimation` stays enabled with no inline `role="alert"`.
   - **Fix:** Added raw string bound drafts (`priorDrafts`) and exported `validateParameterEstimationConfig` in `components/tabs/ParameterEstimationTab.tsx` validating integer `50 <= Evaluation budget <= 5000`, finite `Min < Max` and `Min <= Nominal <= Max` per selected parameter, and PEtab preview errors, with `aria-invalid`, inline `role="alert"`, disabled-reason guidance below `Run Estimation`, corrected `"Auto-Generate"` placeholder copy, and visible error reporting if `Auto-Generate` fails.
2. **[HIGH] `ParameterScanTab` leaves `Run Scan` enabled with zero inline alerts on invalid `Scan points` (`<= 0`, `> 400`, 2D product `> 400`), non-positive/blank `t_end`, and invalid `Steps`**
   - **Repro:** Open `Analysis -> Parameter Scan`, enter `Scan points = 0`, `t_end = -5`, `Steps = ""` (or enable `Log scale` with `Start = 0`).
   - **Observed:** `Run Scan` remained enabled on invalid `Scan points`/`t_end`/`Steps` with zero `aria-invalid` or `role="alert"` feedback until clicking Run.
   - **Fix:** Added exported `validateParameterScanConfig` in `components/tabs/ParameterScanTab.tsx` (preserving intentional decreasing scan ranges `Start > End`), wired `aria-invalid` on range/step/horizon inputs, disabled `Run Scan` when invalid, rendered inline `role="alert"` messages directly beneath controls, and eliminated a cascading `setState`-in-`useEffect` on `selectedObservable`.
3. **[HIGH] Hosted-mode file-backed action error (`HOST_FS_UNSUPPORTED`) exposes raw engine jargon (`[RESUME_ERROR] (simulation) HOST_FS_UNSUPPORTED: file-backed action 'writemfile' is disabled in hosted mode`), and `ExpressionInputPanel` lacks `role="alert"` / `aria-invalid` / finite guard**
   - **Repro:** Run any model with a multi-stage action block containing `writeMfile()` -> status banner prints raw `[RESUME_ERROR] (simulation) HOST_FS_UNSUPPORTED: ...` with no recovery instructions; enter `A / 0` in Time Courses -> `Custom Expressions` -> error div lacks `role="alert"` and `aria-invalid`, and `evaluateExpression` checked only `isNaN` instead of `Number.isFinite`.
   - **Fix:** Added `formatSimulationErrorMessage` (`services/simulationErrorFormatter.ts`, wired in `App.tsx`) translating `HOST_FS_UNSUPPORTED` into plain English telling beginners to comment out/remove `'<action>(...)'` or use the toolbar Export menu; hardened `evaluateExpression` to `Number.isFinite` and added `role="alert"`, `aria-invalid`, and clear-on-edit in `components/ExpressionInputPanel.tsx`.
4. **[MEDIUM] `ARGraphViewer` & `InfluenceGraphViewer` toolbars clip layout buttons (`◎ Rings`, `⊢ Tree`, `○ Circle`) off-screen when Explorer is open, and `FIMTab` never aborts in-flight worker sweeps on unmount/model switch**
   - **Repro:** Open Explorer at `1280x800` or `1024x720` -> `Network -> Regulatory` or `Influence` -> `○ Circle` clips past `1280px` (`right: 1306px`) and `◎ Rings`, `⊢ Tree`, `○ Circle` clip past `1024px`. Open `Analysis -> Local Sensitivity`, click `Clear` -> hero CTA button remains enabled; start a run and switch tabs/models -> worker request is never aborted.
   - **Fix:** Added `flex-wrap` to both toolbar rows in `components/ARGraphViewer.tsx` (also moving render-time ref mutations into `useEffect`) and `components/InfluenceGraphViewer.tsx`. Refactored `components/tabs/FIMTab.tsx` to store `AbortController` in `abortControllerRef` + `runGenerationRef` with `useEffect(..., [model])` cleanup, disabled the hero CTA when 0 parameters are selected, and added a live `Cancel` button while computing.

### Remaining Observations Logged for Follow-Up

- **[HIGH] `Ordyan 2020` (`CaMKII_holo`) NFsim action with `n_steps=>100000`** remains tracked from 2026-12-21 for high-row-count memory pressure investigation.
- **[LOW] Model Gallery `Published Models` shows 6 cards all titled `"Mitra 2019"`** without differentiating variant subtitles in the card title (tracked from 2026-12-21).

---

## 2026-12-23 — Live Site Exploratory Audit (`https://ruleworld.github.io/bngplayground/`)

- **Base commit:** `origin/fix/live-audit-2026-12-22` (`0a6e9f2c`, stacked on open PR `#1206`; deduplicated against open PRs `#1197`–`#1209`).
- **Random seeds:** `2026-12-23-eaf10d1804aa` (Pass 1) / `2026-12-23-p2-12232026` (Pass 2) + Pass 3 deep interactive probes.
- **Random models tested from live Model Gallery (plus default `AB` and `LR`):**
  1. `Compartment Nested Transport` (*Feature Demos & NFsim* — compartmental ODE): loaded, parsed, simulated cleanly (`642ms`, chart rendered).
  2. `Competitive Enzyme Inhibition` (*Metabolism* — ODE): loaded, parsed, simulated cleanly (`641ms`, chart rendered).
  3. `CircadianOscillator` (*Tutorials* — SSA / oscillating): loaded, parsed, simulated cleanly (`620ms`, chart rendered), and probed under `Steady State`.
- **Controls & tabs exercised (`1280x800`, Explorer closed & open — `0px` horizontal overflow, `0` uncaught `pageerror`s):**
  - **Header & modals:** Code / Designer Mode, Explorer toggle, inline rename (blank guard), Share, BNGL Syntax Guide, About BNG Playground, Theme toggle, Hide Editor / Split restore.
  - **Editor toolbar & exports:** Models gallery (Example Gallery + BioModels Repository search/categories/keyword filter/card click), Load -> BioModels modal (invalid ID validation), Format, Parse, Run, Parameter Sliders, and all 6 Editor exports (`AB.bngl`, `AB.sbml`, `AB.sedml`, `AB.omex`, `AB.net`, `AB.ode`).
  - **Time Courses:** X/Y Linear & Log scale toggles, Search filter (including no-match check), Reset View, Results Export Dialog (`Current view` ZIP & `Full result` ZIP inspected via `jszip`: `manifest.json`, `observables.gdat`, `species.csv`, `current-view.csv`, `current-view.svg`, `settings.json`, `model.bngl`).
  - **Network (all 5 subtabs):** Contact Map (`Rule Overlay`, layout buttons), Regulatory, Rules Inspector, Influence, Network Analysis (`Molecule`/`Reaction`/`Regulatory`, metrics & layout buttons).
  - **Analysis dropdown (all 18 tabs):** Parameter Scan, Local Sensitivity, Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State (`Run to Steady State` + model switch), Bifurcation Analysis, Temporal Info Theory (`Run SSA with Firing Log` -> `Analyze Information Flow` — 769 firing events), Trajectory Explorer, Flux Analysis, Rule Cartoons, What-If Compare (`Compare` + model switch), Verification (`+ Add Constraint`, bad/blank values & negative tolerance), Model Explorer, Jupyter Export, Version History, PK/PD Framework.
  - **Designer Mode:** Empty input & nonsense text (`Local Grammar`) + `Code <-> Designer Mode` round-trip.
  - **Workspace (OPFS):** Created Browser Project (`RoundTripAudit23`), tested file filter, `Project archive actions -> Export project as ZIP` (inspected with `jszip`), `Close Project`, and reopen from Recent Projects.

### Findings Fixed in This PR

1. **[HIGH] `VerificationTab` leaves Tolerance editable (and failing) on strict inequalities, lacks inline `aria-invalid`/`role="alert"` validation on blank/invalid targets or negative tolerance, and disables `Run Verification` pre-simulation with zero explanation**
   - **Repro:** Open `Analysis -> Verification` before running a simulation -> click `+ Add Constraint` -> `Run Verification` is disabled with no hint. After simulating, leave default operator `<` -> Tolerance input stays enabled and entering `-50` fails `<` with `"Invalid tolerance"`; clearing `Value` or entering negative tolerance on `==` renders no `aria-invalid` or `role="alert"` and leaves `Run Verification` and `Export` active.
   - **Fix:** Added exported `operatorUsesTolerance` and `validateVerificationConstraint` in `components/tabs/VerificationTab.tsx`, disabled Tolerance for `<`/`<=`/`>`/`>=` (and skipped tolerance checks in `evaluateConstraint` for those operators), wired `aria-invalid` and an inline `role="alert"` summary banner, gated `Run Verification` and `Export` when inputs are invalid, and added plain-English pre-simulation guidance (`"Run a simulation first to verify constraints."`).
2. **[HIGH] `SteadyStateTab` presents regular short-horizon/SSA simulation endpoints as `"Final Concentrations"`, gives no settled vs. unsettled convergence status on oscillating models, and mislabels observables as `"species"`**
   - **Repro:** Run regular `AB` simulation (`t_end = 10`) or an oscillating model -> open `Analysis -> Steady State` -> immediately displays `"Final Concentrations — Last reported time point: t = 10"` and `"Showing 3 species, sorted by abundance"` with no indication that steady-state integration has not run or did not settle.
   - **Fix:** Added exported `assessSteadyStateConvergence` in `components/tabs/SteadyStateTab.tsx` distinguishing regular simulation endpoints (`"Latest Simulation Endpoint"` + amber prompt to click `"Run to Steady State"`), numerically settled steady-state runs (emerald confirmation), and unsettled/oscillating runs reaching `t_end` (amber warning), added an NFsim caveat banner when the model declares `method: 'nf'`, fixed `"observables"` wording and capitalized `'Time'`/non-finite filtering, and scaled bar-chart height to observable count.
3. **[MEDIUM] `ExampleGalleryModal` card clicks are dead clicks, duplicate `"Author Year"` cards (`Mitra 2019` × 12) lack distinguishing variant labels, keyword zero-match hides categories with no Clear button, and `BioModelsSearch` allows empty dead-click searches with no empty-results state**
   - **Repro:** Click `Models` -> `Published Models` shows 12+ identical `<h3>Mitra 2019</h3>` cards; clicking a card heading/body does nothing (only the `Load Model` button works); typing a non-matching keyword into `"Or filter by keyword..."` hides category tabs with no reset button; in `BioModels Repository`, `Search` is enabled while empty and 0-hit queries display nothing.
   - **Fix:** Made gallery cards clickable (`handleLoadExample`, preserving button `stopPropagation`), added exported `formatExampleVariantLabel` displaying a compact variant badge whenever multiple displayed cards share the same title (plus descriptive button `aria-label`s), added inline `✕` clear and `"Clear filter & browse categories"` reset for keyword search in `components/ExampleGalleryModal.tsx`, and disabled empty `Search` + added `role="alert"` errors and a `"No SBML models found"` status message in `components/BioModelsSearch.tsx`.
4. **[MEDIUM] `FileNavigator` retains stale file filters across Close/Reopen project switches, mislabels `.bngl`-filtered empty views as `"Empty folder"`, silently discards invalid filenames, and relies on blocking `window.confirm` for delete**
   - **Repro:** Open Explorer -> create Browser Project -> type `"nonexistent_filter"` in `Filter files…` -> `Close Project` -> reopen from Recent Projects -> project opens showing `"No matching files"` with the stale filter intact; toggle `.bngl` only on a folder with non-`.bngl` files -> displays `"Empty folder"`; submit `../bad.bngl` in New File -> no inline validation alert.
   - **Fix:** Reset `filterText`, `bnglOnly`, and transient inline create/rename/delete states whenever `snapshot.workspace?.id` changes in `components/workspace/FileNavigator.tsx`, added accurate `"No .bngl files in this view"` copy + `"Clear filters"` and inline `✕` clear controls, added exported `validateWorkspaceEntryName` with `aria-invalid` and inline `role="alert"` feedback, and replaced native `window.confirm` with an inline two-step delete confirmation bar.

### Remaining Non-Blocking Observations

- **[HIGH / Tracked]** `Ordyan 2020` (`CaMKII_holo`) NFsim `n_steps=>100000` memory-pressure crash remains tracked from 2026-12-21.
- **[LOW / Upstream BNG3 WASM]** Upstream BNG3 WASM still logs ANTLR `<EOF>` stderr to `console.error` during routine runs (`0` uncaught `pageerror`s).


---

## 2026-12-24 — Live Site Exploratory Audit (`https://ruleworld.github.io/bngplayground/`)

- **Base commit:** `origin/main` (`ff9a96e7`; no open `fix/live-audit-*` PRs; deduplicated against open PRs `#1211`, `#1212`, `#1213`).
- **Random models tested from live Model Gallery (plus default `AB` and broken/empty editor inputs):**
  1. `Compartment Organelle Exchange` (*Feature Demos & NFsim* — compartmental ODE): loaded, parsed, simulated cleanly (`observables.gdat`: 203 lines, `species.csv`: 202 lines, ZIP verified via `jszip`).
  2. `Barua 2013` (*Published Models* — ODE): loaded, parsed, simulated cleanly (`observables.gdat`: 2,503 lines, ZIP verified via `jszip`).
  3. `ABp Approx` (*Tutorials* — ODE): loaded, parsed, simulated cleanly (`observables.gdat`: 1,003 lines, `species.csv`: 1,002 lines, all 6 editor exports `BNGL`/`SBML`/`SED-ML`/`OMEX`/`NET`/`ODE` verified).
  4. `Stites 2015` (*Feature Demos & NFsim* — unbounded polymerization): parsed with 0 errors and surfaced clear memory-exhaustion guidance (`max_iter`/`max_agg`/`simulate_nf`).
- **Controls & tabs exercised (`1280x800`, Explorer closed & open — `0` uncaught `pageerror`s):**
  - **Header & modals:** Code / Designer Mode, Explorer toggle, inline rename (blank guard), Share, BNGL Syntax Guide, About, Theme toggle, Hide/Expand panels.
  - **Editor toolbar, options & broken inputs:** Models gallery (categories + search), Format, Parse, Run, Simulation Options popover (`T End`/`Steps` negative/blank fuzzing + valid override check), Parameter Sliders, all 6 Editor exports (`BNGL`, `SBML`, `SED-ML`, `OMEX`, `NET`, `ODE`), empty editor, gibberish syntax, and undeclared product rule.
  - **Time Courses & Network (all 5 subtabs):** Linear/Log scales, Reset View, Results Export Dialog (`Current view` & `Full result` ZIP inspected via `jszip`), Contact Map, Regulatory, Rules, Influence, Analysis.
  - **Analysis dropdown (all 18 tabs, pre-run & post-run + numeric fuzzing + Explorer-open clipping check):** Parameter Scan, Local Sensitivity, Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory (`Run SSA with Firing Log` — 767 firing events), Trajectory Explorer, Flux Analysis, Rule Cartoons, What-If Compare, Verification, Model Explorer, Jupyter Export, Version History, PK/PD Framework.
  - **Workspace (OPFS):** Created Browser Project (`roundtrip_test`), tweaked Simulation Options (`T End = 42`, `Steps = 84`), closed project, reopened from Recent Projects, verified Simulation Options persisted.

### Findings Fixed in This PR

1. **[HIGH / Scientific & UX] `bng3_finite` `mode: 'one_phase'` silently ignores `t_end`/`n_steps` and crashes on `sample_times` whenever a model's first action is `simulate*` without a preceding `generate_network` — breaking default `AB` Simulation Options, `Profile Likelihood`, `Parameter Scan`, `Parameter Estimation`, and `Steady State`**
   - **Repro:** On the default `AB` model (`simulate({method=>"ode",t_end=>10,n_steps=>200})`, no `generate_network`), set `T End = 50, Steps = 50` in Options and click `Run` -> exported `observables.gdat` still stops at `t = 10` (`201` rows). Open `Analysis -> Profile Likelihood` on `AB` and click `Start Analysis` -> immediately crashes with `[SIMULATION_ERROR] (simulation) sample_times cannot extend beyond t_end`. On `A() -> 0` (`k=0.1, A0=100`, authored `t_end=>10`), `parameterScanWithBng3(mode: 'one_phase', t_end: 50)` returned `A(10) = 36.79` instead of `A(50) = 0.674`.
   - **Fix:** Added exported `normalizeBnglSourceForFiniteOnePhase` in `services/bng3Loader.ts` (prepends `generate_network({overwrite=>1})` immediately before a leading `simulate*(` action only when no preceding action exists) and applied it for `mode: 'one_phase'` in `runFiniteActionsWithBng3`, `parameterScanWithBng3`, and `runWithPersistentSession` (`services/bnglWorker.ts`, keyed separately from `authored` sessions).
2. **[HIGH / Layout & Clickability] `ProfileLikelihoodTab`, `ABCSMCTab`, and `ParameterEstimationTab` break layout at `1280x800` — making `Auto-Generate` unclickable under `Waiting for Analysis` and clipping `Auto-Generate`/`Clear` off-screen (`right: 1417px`) when Explorer is open**
   - **Repro:** At `1280x800` with Explorer closed, open `Analysis -> Profile Likelihood` -> `xl:flex-row` + nested `xl:grid-cols-2` squeezes `Experimental Data Editor` into ~122px so `Waiting for Analysis` covers and intercepts clicks on `Auto-Generate`. With Explorer open, `Auto-Generate` (`right: 1351px`) and `Clear` (`right: 1417px`) clip past `1280px` in all three inference tabs.
   - **Fix:** Marked the Visualization Panel content region as `@container` (`components/VisualizationPanel.tsx`), switched `ProfileLikelihoodTab`, `ABCSMCTab`, and `ParameterEstimationTab` from viewport breakpoints (`lg:`/`xl:`) to container-width breakpoints (`@[900px]:flex-row`, `@[900px]:w-80`, `@[960px]:grid-cols-2`), added `min-w-0` on main panes and `flex-wrap gap-2` on editor headers, and surfaced `Auto-Generate` failures in `ABCSMCTab` via `setError(...)` instead of silently overwriting with `DEFAULT_DATA`.
3. **[HIGH / Beginner UX] `ProfileLikelihoodTab` lacks pre-run data/observable mismatch guards and disabled-button guidance**
   - **Repro:** Load any model whose observables are not `A, B` (or clear CSV data, or uncheck all parameters) in `Analysis -> Profile Likelihood` -> `Start Analysis` either stays enabled until crashing or disables with zero tooltip/inline hint.
   - **Fix:** Added reactive CSV/observable validation and plain-English `disabledReason` in `components/tabs/ProfileLikelihoodTab.tsx`, wired `disabled={!canRun}` and `title={disabledReason}` on both sidebar and `EmptyState` `Start Analysis` buttons, and rendered an inline `role="alert"` guidance message whenever inputs are incomplete or mismatched.
4. **[HIGH / Beginner UX] `Designer Mode` (`DesignerPanelContent`) snaps cleared text back to the default template and dead-clicks `Sync and Visualize` on unrecognized input with zero feedback**
   - **Repro:** Switch to `Designer Mode`, clear the `Natural Language Input` textarea -> `useEffect` immediately overwrites it back to the Lck/TCR starter template. Type unrecognized text (`"totally invalid random gibberish 12345 ???"`) -> `Sync and Visualize` remains enabled and clicking it silently does nothing.
   - **Fix:** Initialized `DEFAULT_TEXT` only once on initial mount in `components/DesignerPanelContent.tsx` so clearing stays empty (with a one-click `Load Example` button), added exported `getDesignerGrammarSyncState`, disabled both expanded and collapsed `Sync and Visualize` buttons with `title={reason}` when no valid statements exist, and rendered an inline `role="alert"` / `role="status"` banner explaining what to fix.

### Remaining Non-Blocking Observations

- **[HIGH / Tracked]** `Ordyan 2020` (`CaMKII_holo`) NFsim `n_steps=>100000` memory-pressure crash remains tracked from 2026-12-21.
- **[MEDIUM / RuleHub Data]** A `Mitra 2019` gallery variant failed parse with `Unknown parameter dependency 'a0__FREE' referenced by 'a0'` (RuleHub model fixture, out of scope for BNG Playground repo edits).
- **[LOW / Upstream BNG3 WASM]** Upstream `bng3_finite` `mode: 'one_phase'` quirk (workaround implemented in `services/bng3Loader.ts`) should also be fixed upstream in `RuleWorld/BNG3`.

---

## 2026-12-25 — Live Site Exploratory Audit (`https://ruleworld.github.io/bngplayground/`)

- **Base commit:** `origin/main` (`e57a702d`; no open `fix/live-audit-*` PRs; deduplicated against open PRs `#1215`, `#1216`, `#1217`).
- **Random seeds:** `2026-12-25-b188f108` (Pass 1), `2026-12-25-full-40b2dea5` (Pass 2/3), `2026-12-25-p4-1a4f9814` (Pass 4).
- **Random models tested from live Model Gallery (plus default `AB` and broken/gibberish inputs):**
  1. `Process Cell Adhesion Strength` (*Feature Demos & NFsim*) — loaded & parsed cleanly.
  2. `Repressilator` (*Tutorials*) — loaded & parsed cleanly (0 errors, 3 linter warnings).
  3. `Inflammasome Activation` (*Immunology*) — loaded & parsed cleanly.
  4. `Compartment Nested Transport` (*Feature Demos & NFsim* — compartmental ODE) — loaded, parsed, simulated cleanly (3 curves).
  5. `Korwek 2023` (*Published Models* — ODE) — loaded, parsed, simulated cleanly (42 curves).
  6. `Autophagy Regulation` (*Metabolism* — ODE) — loaded, parsed, simulated cleanly (5 curves; verified inside OPFS project ZIP export).
- **Controls & tabs exercised (`1280x800`, Explorer closed & open — `0` uncaught `pageerror`s):**
  - **Header & modals:** Code / Designer Mode (including gibberish input check), Explorer toggle, Share modal, BNGL Syntax Guide, About BNG Playground, Theme toggle, Escape dismissal on `ResultsExportDialog`.
  - **Editor toolbar & exports:** Models gallery (categories + random sampling), Format, Parse, Run, Parameter Sliders, all 6 Editor exports (`AB.bngl`, `AB.sbml`, `AB.sedml`, `AB.omex`, `AB.net`, `AB.ode`).
  - **Time Courses & Network:** Current View & Full Result Export ZIPs (verified via `jszip`: `manifest.json`, `README.md`, `current-view.csv`, `current-view.svg`, `observables.gdat`, `species.csv`, `settings.json`, `model.bngl`), Contact Map, Regulatory, Rules, Influence, Analysis.
  - **Analysis dropdown (all 18 tabs, post-run + numeric fuzzing + Explorer-open clipping check):** Parameter Scan, Local Sensitivity, Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory, Trajectory Explorer, Flux Analysis (verified BNG3 CRNT + integrated fluxes), Rule Cartoons, What-If Compare, Verification, Model Explorer (`umap.html` iframe), Jupyter Export (`model_analysis.ipynb`, 18 cells, nbformat 4), Version History, PK/PD Framework.
  - **Workspace (OPFS):** Created Browser Project (`AuditProjDec25`), verified ZIP export (`AuditProjDec25.zip`) via `jszip`.

### Findings Fixed in This PR

1. **[HIGH / Destructive User Data Loss] Editor `Format` button (`formatBNGLMini`) silently deletes every `#` comment in the user's BNGL model and breaks nested block indentation**
   - **Repro:** On the default `AB` model (or any commented model), click `Format` in the editor toolbar -> all 4 `#` comments are deleted (`629` chars -> `416` chars, `0` comments), `begin parameters` loses nesting under `begin model`, and single-line `setOption(...)` was misclassified as a block opener.
   - **Fix:** Extracted comment- and quoted-string-preserving `formatBNGL` in `src/utils/formatBNGL.ts` with numeric `begin`/`end` nesting depth (2-space indentation), wired it in `components/EditorPanel.tsx`, and disabled `Format` when the editor is empty.
2. **[HIGH / Scientific Correctness & Dead UI Controls] `PK/PD Framework` ignores selected Dosing Schedules (`QD × 7`, `BID × 7`, `TID × 5`, `Weekly × 4`) and Routes (`IV Infusion` + `Infusion Duration`, `Subcutaneous`/`Oral`) when generating models**
   - **Repro:** Open `Analysis -> PK/PD Framework`, click `QD × 7` (or pick `Route = IV Infusion`, `Infusion Duration = 2`), and click `Generate Model` -> `generatePKModel` never receives `dosingEvents` or `duration`, generating a single-bolus model whose concentration decays to ~0 across all subsequent red dosing lines.
   - **Fix:** Extended `generatePKModel` (`services/analysis/pkpd/PKTemplates.ts`) to emit native BNG3 `begin actions` blocks with `addConcentration(..., ...)` + `continue=>1` for multi-dose schedules, zero-order `k_inf` + `setParameter("k_inf", ...)` for single/repeated IV infusions, and an absorption depot when oral/SC routes are paired with direct models; synced PK Model/Route controls, added `aria-pressed` active preset styling, dirty-schedule cue, and `infusionDuration < dosingInterval` validation in `components/tabs/PKPDTab.tsx`.
3. **[HIGH / Beginner UX & Reliability] `ComparisonPanel` (What-If Compare) and `TemporalAnalysisTab` disable primary actions with zero explanation, lack zero-parameter / NFsim guidance, and `ComparisonPanel` never aborts in-flight worker runs**
   - **Repro:** Open `Analysis -> What-If Compare` or `Temporal Info Theory` -> `Compare` and `2. Analyze Information Flow` are disabled with `title={null}` and no inline cue; selecting a `0`-valued parameter silently multiplies `0 × factor = 0`; switching models mid-comparison leaves the worker request running.
   - **Fix:** Added `AbortController` + `runGenerationRef` + live `Cancel` button, `title`/inline disabled hints, zero-value multiplier warning, and `role="alert"` error banner in `components/ComparisonPanel.tsx`; added Step 2 disabled `title`/hint, `role="alert"` error banner, and NFsim caveat in `components/tabs/TemporalAnalysisTab.tsx`.
4. **[MEDIUM / Scientific Honesty & Beginner UX] `VersionHistoryTab` uses blocking `window.confirm` for Clear, snaps blank bisection Threshold to `0`, omits disabled hints, and reports false transitions when no behavioral change occurred**
   - **Repro:** Open `Analysis -> Version History` -> `Save Version` is disabled with `title={null}`; clicking `Clear` opens a blocking browser `window.confirm`; clearing bisection `Threshold` snaps to `0`; running bisection when root and head match prints `"Behavioral change between: Root → HEAD"`.
   - **Fix:** Added `transitionFound` / `rootMatched` / `headMatched` to `BisectionResult` (`services/historical/BehavioralBisection.ts`) and updated `components/tabs/VersionHistoryTab.tsx` with inline two-step Clear confirmation, raw string `Threshold` validation (`aria-invalid` + `role="alert"`), disabled button tooltips, and honest `"No behavioral transition detected"` messaging.

### Remaining Non-Blocking Observations

- **[LOW / Live Deploy Lag]** The Explorer-open clipping on `Auto-Generate` in `Parameter Estimation` / `ABC-SMC` / `Profile Likelihood` and Designer Mode empty-reset still appeared on live GitHub Pages during the audit, but were already fixed on `origin/main` in PR `#1214` (2026-12-24).
- **[HIGH / Tracked]** `Ordyan 2020` (`CaMKII_holo`) NFsim `n_steps=>100000` memory-pressure crash remains tracked from 2026-12-21.
- **[LOW / Upstream BNG3 WASM]** Upstream BNG3 WASM logs ANTLR `<EOF>` stderr to `console.error` during routine parsing; `0` uncaught `pageerror`s occurred.

---

## 2026-12-26

- **Live target:** `https://ruleworld.github.io/bngplayground/`
- **Local verification base:** `fix/live-audit-2026-12-25` (`3d67cc5e`, PR `#1218`), deduplicated against open PRs `#1215`, `#1216`, `#1217`, `#1218`, `#1222`, `#1223`, `#1224`.
- **Random models tested (entropy seed `2026-12-26-858363`):**
  1. `AB` (default starter ODE model; tested empty editor, broken rule `A(b) + B(a) -> ??? BROKEN`, weird rename `My Clueless Model / #1?`, all 6 exports BNGL/SBML/SED-ML/OMEX/NET/ODE, Options negative `T End`, Parameter Sliders, Custom Expressions, and all 18 Analysis tabs).
  2. `Kocieniewski 2012` (ODE published MAPK cascade).
  3. `NFsim Hybrid Particle Field` (NFsim stochastic model; inspected `current-view.csv`, 52 lines, `t = 0..10`).
  4. `Compartment Nested Transport` (compartmental ODE model; inspected `current-view.csv`, 202 lines, `t = 0..50`).
  5. `Barua 2012` (`FceRI` model via keyword filter).
  6. Synthetic 0-observable decay model (`A() -> 0 k`) to test empty-observable beginner workflows.
- **Controls & tabs audited (`1280x800` normal + Explorer-open cramped check):**
  - **Header & Editor:** Code / Designer Mode, Explorer toggle, inline rename (blank + special chars), Share modal, Syntax Guide, About, Contact Us, light/dark theme toggle, Models gallery (semantic + keyword search + gibberish), Export (BNGL/SBML/SED-ML/OMEX/NET/ODE), Parse, Run, Options popover, Parameter Sliders.
  - **Time Courses & Network:** Zoom/Reset View, X/Y linear-log scales, Legend/Search, Custom Expressions (`Math` + `BNGL Pattern`), Export ZIP (`current-view.csv` + `manifest.json`), Network (`Contact Map`, `Regulatory`, `Rules`, `Influence`, `Analysis`).
  - **All 18 Analysis dropdown tabs:** Parameter Scan (1D/2D + `Start > End` + `Steps = 0` + Log + `t_end < 0`), Local Sensitivity (FIM), Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory, Trajectory Explorer (5-trajectory ensemble + ZIP export with `embedding.csv` + `manifest.json` + mid-run Cancel check), Flux Analysis, Rule Cartoons, What-If Compare, Verification (blank/gibberish/`Initial(...)`/negative tolerance), Model Explorer, Jupyter Export (`.ipynb`), Version History, PK/PD Framework.
  - **Workspace (OPFS):** Created Browser Project (`RoundTrip26`), verified `RoundTrip26.zip` export (`AB.bngl`), closed project, and verified Recent Projects listing.

### Findings Fixed in This PR

1. **[HIGH / Beginner UX & Search Correctness] Models Gallery top search bar (`SemanticSearchInput` + `ExampleGalleryModal`) fails to filter models while AI embeddings load/debounce, can load unrelated models, and lacks stale-response cancellation**
   - **Repro:** Open `Models`, type `"Kocieniewski"` or `"xyzzy_not_a_real_model_999"` in the top `Semantic search` input -> while `semanticSearch` is debouncing or downloading embeddings, `semanticResults` stays `null`, leaving all `138` unfiltered `Published Models` (`Mitra 2019` first) rendered underneath; clicking the first `Load Model` button loads an unrelated model. Clearing or changing the query while an earlier `semanticSearch` promise is in flight lets stale results overwrite the cleared/new search.
   - **Fix:** Added a monotonic `requestIdRef` cancellation guard and unmount cleanup in `components/SemanticSearchInput.tsx`; extracted `filterGalleryModels` in `components/ExampleGalleryModal.tsx` to immediately filter via keyword matching (exact/prefix hits ranked first) as soon as the primary search query is non-empty, merge deduplicated semantic hits above `MIN_SEMANTIC_SIMILARITY_SCORE` once ready, hide redundant category tabs/second keyword box during active search, and surface live searching/empty status with `"Clear & browse categories"`.
2. **[HIGH / Scientific Correctness & Beginner UX] Time Courses `Custom Expressions` (`ExpressionInputPanel`) corrupts comparison formulas (`>=`, `<=`, `==`, `!=`), permits silent observable overwrites, and falsely rejects valid `1 / (A - B)` expressions**
   - **Repro:** Open `Time Courses -> Custom Expressions`, enter `Name = "HighA"` and formula `A >= 50` -> `expression.includes('=')` splits on `>=`, silently creating a constant series named `"A >"` with formula `50`. Entering `Name = "A"` with `A + B` is accepted with zero warning, colliding with real observable `A`. Entering valid `1 / (A - B)` fails with `"Invalid math expression"` because validation probes every variable at `1.0` (`1 - 1 = 0`).
   - **Fix:** Added `parseCustomExpressionLine` in `components/ExpressionInputPanel.tsx` using a standalone assignment match (`=(?!=)`) that never splits comparison operators; rejected names colliding with `'time'`, existing `observableNames`, or existing custom expressions with clear `role="alert"` messages; probed math formulas with distinct positive non-integer values across two probe sets; added loading/disabled feedback on `"Load species trajectories"` and cleared stale errors on mode/name edits.
3. **[HIGH / Beginner UX & Validation] `SobolSensitivityTab` leaves `Start Analysis` enabled on 0-observable models, omits disabled tooltips/inline alerts when parameters are cleared, and gives no stale-settings warning**
   - **Repro:** In `Analysis -> Global Sensitivity (Sobol)`, click `Clear` -> sidebar `📊 Start Analysis` disables with `title={null}` and zero inline guidance. Parse a model with 0 observables (`A() -> 0 k`) -> `Focus Observable` has 0 options yet both `Start Analysis` buttons stay enabled until clicking throws an error. Changing `Focus Observable` or `Base Samples (N)` after a run displays the previous observable's chart with no dirty-settings notice.
   - **Fix:** Unified `disabledReason` / `canRun` in `components/tabs/SobolSensitivityTab.tsx` covering 0 parameters, 0 observables, 0 selected parameters, and invalid bounds; wired `disabled={!canRun}` and `title={disabledReason}` on both sidebar and `EmptyState` buttons, rendered an inline `role="alert"` banner, added `"No observables defined"` disabled select state, added tooltips on `Select all` / `Clear`, and added a `role="status"` settings-changed cue when inputs diverge from completed results.
4. **[MEDIUM / Beginner UX] `RulesTab` (`Network -> Rules`) opens to a blank `"Select a rule"` state instead of showing the first rule**
   - **Repro:** Click `Network -> Rules` on any parsed model -> dropdown starts empty (`value=""`) and the panel displays `"Select a rule"` until the user manually picks a rule.
   - **Fix:** Derived `effectiveRuleId` in `components/tabs/RulesTab.tsx` to automatically fall back to the first reaction rule whenever `selectedRuleId` is unset or stale for the current model, and replaced synchronous `setState`-in-`useEffect` hooks with pure `useMemo` derivation.

### Remaining Non-Blocking Observations

- **[LOW / Live Deploy Lag]** Live GitHub Pages still reflects pre-`#1214`/`#1218` builds for `ShareModal` `Escape`/`role="dialog"`, Explorer-open `Auto-Generate` clipping in inference tabs, and `ComparisonPanel`/`VersionHistoryTab` disabled hints; all are already fixed on `origin/main` or stacked base `fix/live-audit-2026-12-25` (`#1218`).
- **[HIGH / Tracked]** `Ordyan 2020` (`CaMKII_holo`) NFsim `n_steps=>100000` memory-pressure crash remains tracked from 2026-12-21.
- **[LOW / Upstream BNG3 WASM]** `0` uncaught `pageerror`s occurred across all live-site and local preview verification scripts.

---

## 2026-12-27

- **Live target:** `https://ruleworld.github.io/bngplayground/`
- **Local verification base:** `fix/live-audit-2026-12-26` (`85f1ecb0`, PR `#1225`), deduplicated against open PRs `#1215`, `#1216`, `#1217`, `#1218`, `#1222`, `#1223`, `#1224`, `#1225`, `#1226`, `#1231`, `#1232`.
- **Random models tested (plus default `AB`, zero-parameter, multi-stage, and broken/empty inputs):**
  1. `AB` (default starter ODE model; tested empty editor, broken rule `A() -> B() ???`, all 6 editor exports `BNGL`/`SBML`/`SED-ML`/`OMEX`/`NET`/`ODE`, Time Courses `Current View` ZIP via `jszip`, Share URL round-trip in a fresh browser tab, Parameter Scan edge cases, and all 18 Analysis tabs).
  2. `Tse 2015` (*Random NFsim/stochastic roulette*) — loaded, parsed, simulated cleanly (`0` alerts).
  3. `Blinov 2006` (*Random Published/Signaling roulette*) — loaded, parsed, simulated cleanly.
  4. `Suderman 2013` (*Random Tutorial roulette* — unbounded polymerization network) — exposed opaque `"Failed to export ODE/NET file. Check console for details."` toasts when finite network generation hit `std::bad_alloc`.
  5. Synthetic `X() -> Y() k_xy` model (verified stale-result clearing across `Steady State`, `Local Sensitivity`, and `Parameter Scan` after switching from `AB`) and synthetic zero-parameter model (`A() -> B() 0.1`, exposing zero-parameter dead-ends in `Bifurcation Analysis` and `Local Sensitivity`).
- **Controls & tabs audited (`1280x800` normal + Explorer-open cramped check — `0` uncaught `pageerror`s):**
  - **Header & modals:** Code / Designer Mode, Explorer toggle, inline rename (blank + custom), Share modal (plus live URL round-trip restore), BNGL Syntax Guide, About BNG Playground, Contact Us, light/dark theme toggle.
  - **Editor toolbar & exports:** Models gallery (categories + search), Format, Parse, Run, Options popover, Parameter Sliders, all 6 Editor exports (`AB.bngl`, `AB.sbml`, `AB.sedml`, `AB.omex`, `AB.net`, `AB.ode`, plus disabled-state check after syntax error).
  - **Time Courses & Network:** Zoom/Reset View, X/Y linear-log scales, Export modal (`Current View` ZIP verified via `jszip`: `manifest.json`, `README.md`, `current-view.csv`, `current-view.svg`), Network (`Contact Map`, `Regulatory`, `Rules`, `Influence`, `Analysis`).
  - **All 18 Analysis dropdown tabs (pre-sim + post-sim + zero-param + Explorer-open):** Parameter Scan (`Start > End`, `Steps = 0/1`, `Log + <=0`, blank start), Local Sensitivity (FIM), Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory, Trajectory Explorer (3-trajectory ensemble), Flux Analysis, Rule Cartoons, What-If Compare, Verification (add constraint + run), Model Explorer, Jupyter Export (`model_analysis.ipynb`, 533 lines verified), Version History, PK/PD Framework.
  - **Workspace (OPFS):** Created Browser Project (`BeginnerProject`), tweaked `T End = 77`, closed project, reopened from Recent Projects and confirmed `T End = 77` persisted, and tested `Open From URL` with malformed and non-BNGL URLs.

### Findings Fixed in This PR

1. **[HIGH / Beginner UX & Input Safety] Explorer `Open From URL` silently dead-clicks on invalid URLs, erases the user's URL on fetch failure, and silently loads HTML web pages (such as GitHub `blob` pages or SPA 404 fallbacks) into the BNGL editor**
   - **Repro:** Open `Explorer` -> enter `"not-a-valid-url"` in `Open From URL` and click `Open` -> native HTML5 `<input type="url">` validation cancels `onSubmit` with zero accessible inline `role="alert"`. Enter an unreachable/HTML URL (e.g. a GitHub `blob` URL or missing `.bngl` path returning SPA `index.html`) -> `handleOpenFromUrl` swallows failures without signaling `FileNavigator`, wiping `urlInput` back to `""` (or loading raw HTML into the editor and claiming success).
   - **Fix:** Added pure URL/response helpers in `src/utils/remoteModelUrl.ts` (`validateAndNormalizeModelUrl` with automatic `github.com/.../blob/...` → `raw.githubusercontent.com/...` normalization, `validateRemoteModelResponse` rejecting empty and `text/html` / `<!DOCTYPE html>` payloads, and `formatRemoteFetchError` translating network/CORS `TypeError`s). Updated `App.tsx` `handleOpenFromUrl` to return error messages and `components/workspace/FileNavigator.tsx` (`noValidate` form, inline `role="alert"`, `aria-invalid`, disabled tooltip, and preserving `urlInput` until a fetch succeeds).
2. **[HIGH / Beginner UX] Editor `Export` hides real failure causes behind `"Failed to export ODE/NET file. Check console for details."` (and bare `"Failed to export SBML."`) and disables Export menu items with zero tooltip**
   - **Repro:** Trigger an export failure on `Export ODE`, `Export NET`, or `Export SBML` (e.g. `Suderman 2013` network-gen OOM or an unparsed syntax typo in the editor) -> status alert discards the actionable BNG3 error and shows `"Failed to export ODE file. Check console for details."` or `"Failed to export SBML."`. When a model fails to parse (`modelExists === false`), all 5 model-dependent Export menu items disable with `title={null}`.
   - **Fix:** Added `formatExportErrorMessage` in `services/simulationErrorFormatter.ts` and wired it uniformly across `handleExportSBML`, `handleExportNET`, `handleExportODE`, `handleExportSedML`, and `handleExportOMEX` in `App.tsx` so beginners see the exact engine reason instead of `"Check console for details."`. Added plain-English disabled `title` tooltips to all 6 `DropdownItem` entries in `components/EditorPanel.tsx`.
3. **[HIGH / Beginner UX] Zero-parameter & disabled-button dead-ends in `BifurcationTab`, `FIMTab` (`Local Sensitivity`), and `ParameterScanTab`**
   - **Repro:** Parse a valid model with numeric reaction rates and no `begin parameters` block (`A() -> B() 0.1`):
     - `Analysis -> Bifurcation Analysis`: `Run Continuation` disables with `title={null}` and `0` alerts/hints explaining why.
     - `Analysis -> Local Sensitivity`: both `Run Local Sensitivity Analysis` buttons disable with `title={null}`, the status text misleadingly tells the user `"Select at least one parameter below"`, and the parameter list box is blank.
     - `Analysis -> Parameter Scan`: entering invalid scan settings (`Scan points = 0`) disables `Run Scan` with `title={null}`.
   - **Fix:** Added plain-English `runDisabledReason` tooltips and inline guidance for zero-parameter / unselected-parameter states in `components/tabs/BifurcationTab.tsx` and `components/tabs/FIMTab.tsx` (including an explicit empty-list state and disabled `Select all`/`Clear` buttons in `FIMTab`), and wired the active validation error onto `Run Scan`'s `title` in `components/tabs/ParameterScanTab.tsx`.

### Remaining Non-Blocking Observations

- **[MEDIUM / RuleHub Data]** `Mitra 2019` gallery fixture continues to fail parse with `Unknown parameter dependency 'kp1__FREE' referenced by 'kp1'` (RuleHub upstream model fixture, out of scope for BNG Playground repo edits).
- **[HIGH / Tracked]** `Ordyan 2020` (`CaMKII_holo`) NFsim `n_steps=>100000` memory-pressure crash remains tracked from 2026-12-21.
- **[LOW / Upstream BNG3 WASM]** `0` uncaught `pageerror`s occurred across all live-site and local preview verification runs.

---

## 2026-12-28

[Live Playground](https://ruleworld.github.io/bngplayground/) showed BNG3 `b7f15db6`. Headless Chromium ran at 1280×800 with Explorer closed and open. Reviewed 19 open PRs and used #1233 (`943ff19d`) for the before/after preview. No pending local ledger.

### Model draw and output checks

Seed `2026-12-28-df3039d43a7f459d` combines the date with eight random bytes. Each category used the first 32 bits of SHA-256 of seed plus category modulo the matching live card count. Used category tabs and keyword filters.

- **Tutorials — Creamer 2012. HIGH, unresolved.** Load and Run. Network generation failed on live and preview with `std::bad_alloc` at iteration 7 (20,307 species and 48,871 reactions). No chart appeared. The error disappeared before the six-second check, leaving “Run a simulation” as the only direction. The model still exceeds available browser memory.
- **Feature Demos & NFsim — NFsim Coarse Graining.** Full ZIP contained 201 GDAT rows from 0 to 400 for Size_1, Size_2 and Size_Large.
- **Example Models — Insulin Glucose Homeostasis.** ODE full ZIP contained 301 observable and species rows from 0 to 800. **MEDIUM on live.** Run, open Flux Analysis and follow its instruction to rerun. Both attempts showed “Reaction count differs from the flux result.” The rebuilt preview displayed the flux table including the forward and reverse binding rates.
- **AB controls. HIGH on live, already corrected on the base.** Open Trajectory Explorer, choose SSA, 5 runs, end 4, 20 steps, seed 11. Export Full result. Both live attempts produced a manifest with `tEnd=4`, `nSteps=20` but all five GDATs had 201 rows through 10. The base produced 21 rows through 4. A beginner could trust the settings and analyze the wrong interval. JSZip also verified the five-row embedding, filtered AB CSV (time,C), full AB GDAT (time,A,B,C), and a two-stage AB variant with first/second GDAT and species files (21 rows through 10 and 11 through 15). Row counts exclude headers.

### Four findings reproduced on the base and corrected

1. **HIGH — a valid reversible rule crashed three panels.** Load Insulin Glucose Homeostasis. Open Network → Contact Map, Rules or Analysis → Rule Cartoons before or after Run. Try again repeated “Invalid molecule name: \"0\"”. The UI parser included `k_ins_bind,0.01` in the product and returned an empty rate, even though the simulation succeeded. Parse each half of the rate pair independently. Preview showed 10 rules, the contact map and cartoons without the error screen.
2. **HIGH — unsupported output counts passed validation.** In AB → Options → Steps, enter `10000001` or `1e25`, dismiss and Run. Live reported completion and retained the oversized input. The base sent it to BNG3, which rejected the first and reported 4294967295 for the second. The input now enforces the engine's 10,000,000 limit and Run reopens Options with guidance. Changing to 20 worked.
3. **MEDIUM — Reset View left data hidden.** In AB → Time Courses → Search, type C and click Reset View. Only C remained in the legend and the search field still held C. Reset now clears search and restores all plot series. Reopening Search showed an empty field.
4. **MEDIUM — Share → Copy silently failed.** With clipboard writes denied, the dialog remained unchanged and only the console reported NotAllowedError. The dialog now selects the full link and explains how to copy manually. Chromium verified selection on denial and the exact copied URL on success.

### Controls exercised

- Code, Designer Mode, Explorer, inline rename, Share and Copy, Syntax Guide, About, Contact Us, theme, Hide, Expand and Split. Models, Load, local file input, Format, Parse, Run, Options, Reset, fast Parameter Slider drags, and BNGL, SBML, SED-ML, OMEX, NET and ODE downloads. Blank and negative end/step inputs showed guidance. A broken `-??>` arrow produced a line 23 syntax error. Clearing the editor and parsing offered Models. Switched models with Temporal Info Theory and Flux Analysis open.
- Time Courses before and after Run, drag zoom, both log/linear toggles, legend hide and double-click isolate, All, Search, Reset View, both stage tabs, Current view and Full result ZIP. Network before and after Run, Contact Map, rule overlay, canvas clicks, Grid, Circle, Fit, Redo, PNG, yED, Regulatory, Rules selector, Influence, Analysis and Try again. No confirmed node selection from canvas clicks.
- Visited all 18 Analysis entries before and after the Insulin run. Parameter Scan (1D/2D and Log scale), Local Sensitivity (Clear and Select all), Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State (Run), Bifurcation Analysis, Temporal Info Theory (SSA firing log and Analyze), Trajectory Explorer (Stop during 100 runs, rerun five and export), Flux Analysis, Rule Cartoons (Compact Rules), What-If Compare, Verification, Model Explorer, Jupyter Export (downloaded notebook), Version History and PK/PD Framework. Panel visits alone do not validate the underlying analyses.
- Explorer → New Browser Project (OPFS), include current model, create mess.bngl, rename to renamed.bngl, change end/steps to 17/34, Run, export project ZIP, Close Project, reopen audit28 from Recent and rerun. ZIP contained AB.bngl and renamed.bngl. Both settings persisted and the chart ended at 17. No blocking overlap observed. No uncaught page errors.

### Verification

Nine focused Vitest checks (six failed before changes), type-check, changed-file ESLint (zero errors), dead-code and suppression budgets, fast (1,193), full safe (946), quick build, dist verification, Chromium BNG3 smoke and before/after Playwright preview checks passed. The smoke test needed exclusive use of Vite preview. Separate workspace-wide lint reported 164 errors in 42 unchanged files.

---

## 2026-12-29 — Exploratory Live-Site Audit & Fixes

- **Target:** `https://ruleworld.github.io/bngplayground/`, viewport `1280x800` (Explorer closed and open — `0px` horizontal overflow).
- **Stacked base & deduplication:** Stacked on `#1237` (`fix/live-audit-2026-12-28`); reviewed all open PRs (`#1215`–`#1244`) and verified every candidate against a freshly built local preview of `origin/fix/live-audit-2026-12-28` before fixing.
- **Random models tested (seeded `2026-12-29-b9b6e4dd`):**
  - Default `AB` (ODE, plus careless empty/gibberish/undefined-parameter/negative-seed/zero-observable/zero-parameter editor abuse, negative/blank `T End`, rapid Parameter Slider drags, all 6 Editor exports, and Share URL round-trip)
  - `Energy Transport Pump` (Feature Demos & NFsim — energy-pattern ODE; `.net`, `.sedml`, `.omex` verified; SBML/ODE rejection already improved in `#1233`)
  - `JAK STAT Cytokine Signaling` (Immunology — ODE; `.sbml`, `.sedml`, `.omex` verified, all 5 Network subtabs checked)
  - `Jung 2017` (Neuroscience — upstream RuleHub model with unresolved expression symbols; Parse correctly blocked Run with `[COMPILE_INVALID]`)
  - `NFsim Coarse Graining` (Feature Demos & NFsim — NFsim simulation verified)
  - `Quasi Equilibrium` (gallery search `"equil"`) + custom 2-stage `equil`/`stim` `continue=>1` protocol model
- **Live-site findings already resolved on base (`fix/live-audit-2026-12-28`, awaiting Pages deploy):**
  - Designer Mode `Sync and Visualize` enabled on blank/all-invalid text (already guarded by `getDesignerGrammarSyncState` on base).
  - Profile Likelihood immediate `sample_times cannot extend beyond t_end` failure on default `AB` CSV (already resolved on base).
  - Generic `"Failed to export ODE file. Check console for details."` on `Energy Transport Pump` (already fixed in `#1233`).
- **Controls & tabs exercised:**
  - **Header & modals:** Code / Designer Mode (blank & plain-English input tests), Explorer toggle, inline rename (blank + custom), Share modal (+ URL round-trip restore), Syntax Guide, About, light/dark theme toggle.
  - **Editor toolbar & exports:** Models gallery (`Example Gallery` + `BioModels Repository`), Format, Parse, Run, Simulation Options popover (`Auto`/`ODE`/`SSA`/`PLA`/`PSA`/`NFsim`, `T End`, `Steps`), Parameter Sliders, Editor exports (`BNGL`, `SBML`, `SED-ML`, `OMEX`, `NET`, `ODE`).
  - **Time Courses & Network:** X/Y linear-log scales, Reset View, Current View ZIP (`manifest.json`, `README.md`, `current-view.csv` verified via `jszip`), all 5 Network subtabs (`Contact Map`, `Regulatory`, `Rules`, `Influence`, `Analysis`).
  - **All 18 Analysis dropdown tabs (pre-sim, post-sim, and zero-parameter/zero-observable stress):** Parameter Scan, Local Sensitivity, Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State (+ model-switch stale-state check), Bifurcation Analysis (+ model-switch check), Temporal Info Theory, Trajectory Explorer (5-run ensemble + export modal + zero-observable check), Flux Analysis, Rule Cartoons, What-If Compare, Verification, Model Explorer (`umap.html` iframe + 2D/3D toggle + search), Jupyter Export (`model_analysis.ipynb`, 18 cells JSON verified), Version History, PK/PD Framework.
  - **Workspace (OPFS):** Created Browser Project, created file (`extra_model.bngl`), tested duplicate file creation (`AB.bngl`), tweaked Simulation Options (`T End=42`, `Steps=84`), exported project ZIP (`jszip` verified), closed project, reopened from Recent Projects and confirmed files and options persisted.

### Findings Reproduced on Base and Fixed in This PR

1. **[HIGH / Runtime & Explorer UX] Unhandled promise rejections (`pageerror`) and silent failures on Workspace Explorer file/folder create, rename, delete, and ZIP import (`components/workspace/FileNavigator.tsx`)**
   - **Repro:** Open `Explorer` → create Browser Project (`OPFS`) → click `File` (`New BNGL file`) → type existing filename `AB.bngl` and press Enter. `handleSubmitInlineCreate` awaited `onCreateFile` without `try/catch`, throwing an uncaught `Error: File already exists: AB.bngl` `pageerror` with zero inline error message; `handleSubmitRename` cleared `renamingPath` before awaiting `onRenameEntry` without `try/catch`; delete and ZIP import fired unguarded promises.
   - **Fix:** Wrapped inline create, rename, delete, ZIP import, and project creation handlers in `try/catch`. Failed creates and renames now keep their inputs open with inline `role="alert"` messages (and preserve the input on blur while an error is shown); delete and ZIP import errors display a dismissible `role="alert"` banner inside Explorer with zero uncaught `pageerror`s.
2. **[HIGH / Beginner UX] `BioModelsSearch` hangs indefinitely on `"Searching..."` with no timeout, no Cancel button, no unmount abort, and broken local production preview proxy routing (`components/BioModelsSearch.tsx`, `services/bioModelsImport.ts`)**
   - **Repro:** Open `Models` → `BioModels Repository` → search `"MAPK"`. On a slow/unresponsive endpoint, `fetch()` had no timeout and no Cancel button, trapping beginners on a disabled `"Searching..."` button; in production builds served on `localhost`/`127.0.0.1` (`vite preview`), `shouldUseBioModelsProxy()` routed to non-existent `/api/biomodels` despite `import.meta.env.DEV === false`; empty queries disabled `Search` with no `title` tooltip.
   - **Fix:** Scoped `/api/biomodels` proxy routing strictly to `import.meta.env.DEV === true` (or explicit `VITE_BIOMODELS_API_BASE`). Added a 15s search timeout with plain-English recovery guidance, an active `Cancel` button while searching, unmount `AbortController` + timer cleanup, disabled `Search` tooltip, and HTML/non-JSON/network error formatting.
3. **[MEDIUM–HIGH / Beginner UX] `TrajectoryExplorerTab` runs 50 stochastic simulations on 0-observable models only to show a blank screen, and `VerificationTab` omits disabled-button tooltips (`components/tabs/TrajectoryExplorerTab.tsx`, `components/tabs/VerificationTab.tsx`)**
   - **Repro:** Parse a valid model with an empty `begin observables` block → open `Trajectory Explorer` → `Run Ensemble` stays enabled and runs 50 SSA trajectories in workers, but the results view is gated on `observables.length > 0`, leaving a blank screen with zero explanation. In `Verification`, `+ Add Constraint` (0 observables) and `Run Verification` (pre-simulation / invalid inputs) disabled with `title={null}`.
   - **Fix:** Disabled `Run Ensemble` when `model.observables.length === 0` with an explanatory `title` tooltip, inline `role="status"` guidance, and a guard in `runEnsemble()`. Added plain-English `title` tooltips to disabled `+ Add Constraint` and `Run Verification` buttons in `VerificationTab`.
4. **[MEDIUM / Beginner UX] `ParameterEstimationTab` omits disabled `Run Estimation` tooltips and leaves `Auto-Generate` enabled on 0-observable models (`components/tabs/ParameterEstimationTab.tsx`)**
   - **Repro:** Open `Parameter Estimation (VI)` on any model → `Run Estimation` is disabled with `title={null}`. On a 0-parameter model, `1. Select Parameters` renders an empty list saying `"At least one parameter must be selected."`; on a 0-observable model, `Auto-Generate` remains enabled and writes malformed `time, ` CSV.
   - **Fix:** Added `runDisabledReason` tooltip on `Run Estimation` covering every disabled state, explicit zero-parameter `role="status"` guidance in section 1, and zero-observable guards disabling `Auto-Generate` with a clear tooltip and inline notice.

### Verification

- Added regression suite `tests/ui/LiveAuditUxAndResilience20261229.spec.tsx` (9 focused tests covering all 4 fixes).
- `npm run type-check`: PASS (0 errors).
- Changed-file `npx eslint`: PASS (0 errors across all 7 modified/added `.ts`/`.tsx` files).
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched).
- `npm run test:fast`: PASS (`136/136` files, `1,202/1,202` tests).
- `npm run build:quick && npm run build:verify`: PASS.
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS.
- Rebuilt local preview Playwright reproducer (`1280x800`): PASS across all 4 fixes (`0` `pageerror`s).

---

## 2026-12-30 — Exploratory Live-Site Audit & Fixes

- **Target:** `https://ruleworld.github.io/bngplayground/`, viewport `1280x800` (Explorer closed and open — `0px` horizontal overflow, `0` clipped buttons).
- **Stacked base & deduplication:** Stacked on `#1245` (`fix/live-audit-2026-12-29`); inspected all 28 open PRs (`#1215`–`#1248`) to avoid duplicate fixes or cross-PR file conflicts, and reproduced every finding on a freshly built local preview of `origin/fix/live-audit-2026-12-29` before fixing.
- **Random models tested (seeded `2026-12-30-d0876596c173`):**
  - Default `AB` (ODE, plus careless empty/broken-syntax editor abuse, all 6 Editor exports verified: `AB.bngl`, `AB.sbml`, `AB.sedml`, `AB.omex`, `AB.net`, `AB.ode`, Current View ZIP verified with `jszip` containing 201 rows, Jupyter Notebook `model_analysis.ipynb` with 20 cells verified)
  - `Compartment Endocytosis` (*Feature Demos & NFsim* — compartmental ODE; simulation completed, export ZIP verified via `jszip` with 201 CSV rows)
  - `Faeder 2003` (*Published / Immunology / Signaling* — ODE; simulation completed; also verified live-only gallery search mismatch already fixed on stacked base `#1225`)
  - `Organelle Transport` (*Tutorials* — ODE; Full Result ZIP verified via `jszip` containing `observables.gdat` and `species.csv` with 1,001 rows each, `manifest.json`, `analysis/settings.json`, `model.bngl`)
  - Custom edge-case models for `=` parameter assignments (`ka = 0.01`), arithmetic expression parameters (`k_expr 2*ka`), zero-valued parameters (`k_zero 0`), and 0-parameter models
- **Controls & tabs exercised:**
  - **Header & modals:** Code / Designer Mode (`Local Grammar`, `INDRA NLP`, `INDRA Database` tabs), Explorer toggle, inline rename (blank + custom), Share modal + Copy, BNGL Syntax Guide modal, About modal, Theme toggle, Hide Editor / Expand Visualization / Split restore.
  - **Editor toolbar & exports:** Models gallery (category tabs + roulette + gibberish search), Load (`Local file (BNGL / SBML)` + `Import from BioModels...`), Export (`BNGL`, `SBML`, `SED-ML`, `OMEX`, `NET`, `ODE`), Format, Parse, Run, Simulation Options popover, Parameter Sliders.
  - **Time Courses & Network:** Series toggle, All, Search filter, X/Y Linear/Log scale toggles, Custom Expressions, Reset View, Results Export ZIP; all 5 Network subtabs (`Contact Map`, `Regulatory`, `Rules`, `Influence`, `Analysis`).
  - **All 18 Analysis dropdown tabs (pre- and post-simulation + bad-input probes):** Parameter Scan (Log scale + negative bound check), Local Sensitivity (FIM), Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State (`Run to Steady State`), Bifurcation Analysis (inverted bounds + negative steps), Temporal Info Theory, Trajectory Explorer (3-run ensemble), Flux Analysis, Rule Cartoons, What-If Compare, Verification, Model Explorer (`umap.html` iframe + `LOAD_MODEL` postMessage), Jupyter Export (`.ipynb` download verified), Version History, PK/PD Framework.
  - **Workspace (OPFS):** Opened Explorer (`0px` horizontal overflow at `1280x800`), created Browser Project (`AuditProjDec30`), created `extra.bngl`, tested project export/close/recent round-trip.

### Findings Reproduced on Base and Fixed in This PR

1. **[HIGH / Scientific Corruption & UX] `Parameter Sliders` corrupts expression parameters, drops BNG2 `=`/indexed parameters, freezes stale sliders across model switches, and renders a blank panel on 0-parameter models (`src/utils/bnglManipulation.ts`, `components/ParameterPanel.tsx`)**
   - **Repro:** Load a model containing `ka = 0.01`, `k_expr 2*ka`, and `k_zero 0` → open `Parameter Sliders`. `ka = 0.01` is silently missing; `k_expr 2*ka` is misparsed by `parseFloat` as `2` and dragging the slider rewrites the line to `k_expr 6.325*ka` while displaying `6.325`; `k_zero` uses range `[-1, 1]` allowing negative rates; dragging without a subsequent `pointerup` leaves stale sliders stuck after switching to a 0-parameter model (and when empty, `ParameterPanel` returned `null` showing a blank strip with no explanation and had no Reset button).
   - **Fix:** Replaced whitespace-only `parseFloat` parsing in `src/utils/bnglManipulation.ts` with a strict numeric-literal matcher supporting optional leading integer indices, `=` assignments, and `#` comments while skipping arithmetic expressions (`countNonNumericParameters` tracks omitted formula parameters). Delegated `ParameterPanel` writes to `updateParameterInCode`, tracked `lastEmittedCodeRef` so external model switches always resync cleanly without losing mid-drag echo anchoring, constrained zero-valued parameters to `[0, 1]` (and fixed negative initial-value bound ordering), added a one-click `Reset sliders` button, and added `role="status"` beginner guidance when no numeric sliders exist.
2. **[HIGH / Data Loss & Binary Corruption] Local file upload (`Load -> Local file`) blindly overwrites the active model with unsupported, binary, or empty files (`components/EditorPanel.tsx`)**
   - **Repro:** Click `Load` → `Local file (BNGL / SBML)` and choose a binary file (e.g., `diagram.png` via "All Files") or an empty/whitespace-only `.bngl` file. `handleFileChange` blindly calls `reader.readAsText()`, replacing the user's working BNGL code with binary garbage (`PNG\r\n\u001a\r\n\u0000...`) or whitespace, wiping the model name, and triggering cryptic ANTLR token errors; `FileReader.onerror` was unhandled.
   - **Fix:** Added extension (`.bngl`, `.sbml`, `.xml`), empty-file, `5 MB` size, NUL-byte binary, whitespace-only, and `FileReader.onerror` guards in `components/EditorPanel.tsx`, displaying a dismissible inline `role="alert"` banner while keeping the user's current model intact.
3. **[HIGH / Beginner UX & Blocking Dialog] `Jupyter Export` allows downloading broken empty notebooks on whitespace-only input, lacks disabled-button guidance, and uses blocking `window.alert()` (`components/tabs/JupyterExportTab.tsx`)**
   - **Repro:** Enter whitespace (`"   \n  "`) in the editor → `Parse` → open `Analysis -> Jupyter Export`. `Download Analysis Notebook (.ipynb)` remains enabled and downloads a broken `model_analysis.ipynb` with empty BNGL; when truly empty, the disabled button has `title={null}` and zero guidance; export failures invoke blocking `window.alert('Failed to generate notebook. check console for details.')`; punctuation-only model names (`"!!!"`) produce `____analysis.ipynb`.
   - **Fix:** Gated export on `bnglCode.trim().length > 0` with a clear `title` tooltip and inline `role="status"` guidance, sanitized model filename slugs with `'model'` fallback, replaced `window.alert()` with inline `role="alert"` errors, and added inline download confirmation.
4. **[HIGH / Unhandled Rejection & Silent Dead Click] `Model Explorer` throws uncaught `pageerror`s on fetch failure, silently drops unknown model IDs, and lacks stale-request cancellation (`components/tabs/ModelExplorerTab.tsx`)**
   - **Repro:** Open `Analysis -> Model Explorer` and trigger `LOAD_MODEL` for an unknown ID (silent dead click with zero UI feedback) or with an unreachable RuleHub URL (uncaught promise rejection `pageerror`: `RuleHub model "Faeder_2003" could not be fetched...`).
   - **Fix:** Wrapped catalog lookup and `loadModelCode` in `try/catch` with monotonic `requestIdRef` cancellation and unmount guards, surfacing a dismissible inline `role="alert"` on lookup/fetch errors and a `role="status"` loading indicator while fetching; also replaced the effect-driven `setIframeUrl` with `useMemo` (clearing the `react-hooks/set-state-in-effect` ESLint error).

### Verification

- Added focused regression suite `tests/ui/LiveAuditUxAndResilience20261230.spec.tsx` (7 tests covering all 4 fixes).
- `npm run type-check`: PASS (0 errors).
- Changed-file `npx eslint`: PASS (0 errors across all 6 modified/added `.ts`/`.tsx` files).
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched).
- `npm run test:fast`: PASS (`137/137` files, `1,209/1,209` tests).
- `npm run build:quick && npm run build:verify`: PASS (`103` dist JS chunks, `7` BNG3 WASM artifacts, `0` legacy).
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1` in Chromium).
- Rebuilt local preview Playwright reproducer (`1280x800`): PASS across all 4 fixes (`0` `pageerror`s).

---

## 2026-12-31 — PK/PD results and dose changes

Audited [GitHub Pages](https://ruleworld.github.io/bngplayground/) in Chromium at 1280×800 with Explorer closed and open. Reviewed 32 open PRs and reproduced on the newest mergeable live-audit base, #1249 (`5da4f99a`). The gallery draw used date plus entropy `2026-12-31-33003e56ad4f0c3a` and category-specific SHA-256 draws over visible cards. Selected Repressilator (Tutorials), Compartment Membrane Bound and NFsim Coarse Graining (Feature Demos & NFsim). Used AB as a control.

### Findings and fixes

1. **HIGH — Unrelated data became drug concentrations.** Run Compartment Membrane Bound, then open Analysis → PK/PD Framework. The full ZIP called the first column `Free_Protein` in `concentration-time.csv` and attached a 100 mg dose. The screen reported Cmax 1000 mg/L and a half-life of 4.409e12 hours. AB on preview yielded Cmax 100.0 mg/L. A beginner could export these as measurements. The tab now requires matching generated source and explains how to generate a PK run. NCA uses the template’s specific drug observable.
2. **HIGH — A draft dose changed apparent results.** Generate the default 100 mg IV model. Type 250 without regenerating. CL changed from 0.5000 to 1.250 L/hr, while Cmax stayed 33.33 mg/L. Full export paired the 250 mg setting with the original 33.3333 starting value. Changing the dose or schedule now hides the old curve, metrics and export until settings match or the user regenerates.
3. **HIGH — Switching tabs rewrote the dosing history.** Generate 250 mg QD × 7, visit Time Courses and return. Both live and preview showed one 100 mg dose over the 192-hour curve. Preview clearance changed from 0.07353 to 0.02941 L/hr. The parent now retains the generated settings across tab changes. The regression checks the reopened controls and all seven exported events from hour 0 through 144.
4. **HIGH — Repeated doses went through a single-dose calculation.** On Pages the QD run raised a cryptic NCA concentration error. #1218 already fixes the missing dosing actions. On that stack, the seven-dose run integrated all phases but passed only 250 to the single-dose calculation (AUC 3400, CL 0.07353). The tab now explains this limitation. The verified ZIP retains 484 samples through hour 192 and seven 250 mg events with `pkMetrics: null`. Single-dose metrics remain available.

### Controls and output evidence

- Used Code, Designer Mode, Explorer, inline rename, Share and Copy, Syntax Guide, About, Contact, theme, Models, Tutorials, Example Models, Feature Demos & NFsim, keyword filter, Load, BNGL/SBML/SED-ML/OMEX/NET/ODE exports, Format, Parse, Run, Options, Auto/SSA/ODE, Reset, Parameter Sliders and drag, Hide, Expand and Split. Ran blank and malformed input without parsing. Tried negative, blank and oversized T End and Steps.
- Before and after running Repressilator, visited Time Courses and all Network views (Contact Map, Regulatory, Rules Inspector, Influence and Analysis), including canvas clicks, rule overlay, Grid, Fit, PNG, yED, rule selection and Run Analysis. Visited every Analysis entry both times. These visits check rendering and navigation, not every solver result.
- Time Courses controls included Search, All, legend toggle and double-click isolation, X/Y log and linear, Reset View, rectangle zoom, Current view and Full result. JSZip inspection of manifests and tables confirmed 197 pTetR samples at 5400–25000 versus 401 samples for all three observables at 0–40000. Modified the compartment example with continued and reset phases. Clicked both reset suffix tabs, early and late. Full ZIPs preserved both GDATs and species CSVs (11 and 15 rows, second phase 5–12 or 0–12). NFsim produced 201 rows through 400. Trajectory Explorer produced five 11-row GDATs through 1 plus five embedding rows. Stopped another ensemble mid-run.
- Created OPFS project Newbie, created trial.bngl, renamed it changed.bngl, changed AB.bngl ODE end to 17, ran, exported both files to ZIP, closed, reopened from Recent and ran again. **HIGH, already fixed on base** — live settings JSON said 17 but both GDATs ended at 10. Preview ended at 17 both times. **MEDIUM, covered by #1237** — Pages accepted oversized Steps without inline guidance. **LOW, follow-up** — running `X( -> ?? typo` reported “no viable alternative” with line numbers and worker console errors but no repair example. Blank input did offer Models. No uncaught page exception or crash observed.
- Analysis menu coverage included Parameter Scan (2D), Local Sensitivity and Global Sensitivity (Sobol) (Clear and Select all), Parameter Estimation (VI) and ABC-SMC (Auto-Generate), Profile Likelihood, Steady State (Run), Bifurcation Analysis (negative Max Steps), Temporal Info Theory, Trajectory Explorer, Flux Analysis, Rule Cartoons (Compact Rules and back), What-If Compare (parameter and Compare), Verification (Add Constraint), Model Explorer, Jupyter Export (notebook download), Version History (Compare From Here) and PK/PD Framework (Generate Model, dose, QD × 7 and full export). Also opened Help & Resources. **MEDIUM, live only** — in split view, open Profile Likelihood and click Auto-Generate. The narrow Waiting for Analysis card covered the button and intercepted pointer events. The same click reached the control on local preview.

### Verification

The three new Vitest cases failed on the base and passed after the fixes. Type-check, changed-file ESLint, dead-code and suppression gates, fast (1,212 tests), full safe (946 tests), quick build, dist verification, Chromium BNG3 smoke and the new PK/PD Playwright regression passed. The latter uses `URL` to target a running preview. Full lint reported the same 161 errors and 542 warnings on a clean archive of #1249 and this tree. The standalone Knip inventory still lists existing debt. No budgets changed.

---

## 2027-01-01 — Rule Cartoons (synth/deg & compartments), Flux Analysis, Version History diffs & `__FREE` parse hints

- **Live target:** `https://ruleworld.github.io/bngplayground/` (Chromium headless, `1280×800` normal and Explorer-open cramped layout).
- **Stacked base:** `origin/fix/live-audit-2026-12-31` (`01273aaa`, PR `#1253`), deduplicated against 36 open PRs (`#1215`–`#1259`).
- **Random models tested from live gallery (plus default `AB`, synthetic synthesis/degradation/compartment rules, and blank/broken editor inputs):**
  1. `ABC` (*Tutorials*) — parsed, simulated, and verified downloads (`current-view.csv` 202 lines + `manifest.json`, `ABC.bngl`, `ABC.sbml`, `ABC.net`, `ABC.ode`, `ABC.sedml`, `ABC.omex`).
  2. `Contact Inhibition Hippo Yap` (*Example Models*) — simulated, exported `model_analysis.ipynb` (nbformat 4.5, 20 cells, 114.5 kB); noted live-only `Invalid molecule name: "0"` ErrorBoundary on Rule Cartoons (already fixed on stacked base by `#1237`).
  3. `Compartment Nuclear Transport` (*Feature Demos & NFsim*) — compartmental ODE; exposed dropped `@CP`/`@NU` compartments and false `"No structural changes detected"` / `"No net change detected"` in Rule Cartoons & Compact Rules.
  4. `Miller 2025` (*Published Models*) — PyBioNetFit fitting template; exposed opaque `[PARSE_ERROR] Unknown parameter dependency 'sigma__FREE' referenced by 'sigma'` leaving `▶ Run` disabled with no beginner hint.

### Findings Fixed in This PR

1. **[HIGH / Scientific Misclassification & DOM Leak] Synthesis (`0 -> X`) and degradation (`X -> 0`) rules were mislabeled as `Dissoc` / `Assoc`, rendered blank empty space instead of `∅`, and leaked a literal `"0"` in Compact Rules**
   - **Repro:** Load any model with `0 -> A()@CP` and `A()@CP -> 0`, open `Analysis → Rule Cartoons` (or `Network → Rules`). `classifyComplexChange()` compared `reactants.length` vs `products.length` without excluding empty/`0` sides, tagging synthesis as `Dissoc (irreversible)` ("Splits a complex irreversibly") and degradation as `Assoc (irreversible)` ("Joins separate complexes irreversibly"). `RuleCartoon` rendered blank space on empty sides, and `CompactRuleVisualization` rendered `{rule.context.length && rule.comment && ...}` as a stray literal `"0"` whenever `context.length === 0` (also hiding comments on synthesis rules).
   - **Fix:** Filtered null `'0'` tokens and returned `'no_change_complex'` when either side is empty in `services/ruleAnalysis/ruleChangeClassifier.ts`; added explicit `∅` (`0`) source/sink badges and molecule-level role annotation in `components/RuleCartoon.tsx`; replaced `{rule.context.length && rule.comment && ...}` with `{rule.comment && ...}` in `components/CompactRuleVisualization.tsx`.
2. **[HIGH / Scientific Correctness & Beginner Clarity] Compartmental transport rules (`TF()@CP -> TF()@NU`) dropped compartments in Rule Cartoons & Compact Rules and claimed `"Mixed — No structural changes detected"` / `"No net change detected"`**
   - **Repro:** Load built-in Feature Demo `Compartment Nuclear Transport` and open `Analysis → Rule Cartoons` (both Rule Cartoons and Compact Rules subtabs). Both sides rendered identical greyed-out `TF ---> TF` with no `@CP`/`@NU` badges, `Mixed` classification, and `"No structural changes detected."` / `"No net change detected."`.
   - **Fix:** Preserved `molecule.compartment ?? graph.compartment` in `types/visualization.ts` and `services/visualization/speciesGraphUtils.ts`, added `detectCompartmentChanges`, added `'translocation'` rule kind and summary phrasing in `services/ruleAnalysis/ruleChangeTypes.ts`, `services/ruleAnalysis/ruleChangeClassifier.ts`, and `components/RuleChangeBadges.tsx`, added `'translocate'` operations in `services/visualization/compactRuleBuilder.ts` and `components/CompactRuleVisualization.tsx`, and rendered highlighted `@Comp` badges on `components/MoleculeGlyph.tsx` and `components/RuleCartoon.tsx`.
3. **[HIGH / Missing Species & Malformed Reactions] `FluxAnalysisTab` omitted all generated/complex species from `Focus Species`, rendered blank half-arrows (`→ A`, `A →`) for synthesis/degradation reactions, and used non-unique rule-name table keys**
   - **Repro:** Run `A(b) + B(b) <-> A(b!1).B(b!1)` with `0 -> A(b)` and `A(b) -> 0`, then open `Analysis → Flux Analysis`. `Focus Species` listed only seed species (`A(b)`, `B(b)`), omitting complex `A(b!1).B(b!1)`, and the table/CSV displayed ` → A(b)` and `A(b) → `.
   - **Fix:** Derived `speciesNames` from `model.species` unioned with all distinct reactant/product species in the expanded reactions, formatted empty sides as `'0'` in table, tooltips, and CSV exports, and keyed rows by `${f.reactionName}-${f.reactionIndex}` in `components/tabs/FluxAnalysisTab.tsx`.
4. **[HIGH / Beginner Recovery & Diff Clarity] PyBioNetFit `__FREE` template models in Published Models (`Miller 2025`) gave opaque parse errors, and `VersionHistoryTab` Modified diffs omitted the changed item's section and name**
   - **Repro:** Load `Miller 2025` from `Models → Published Models` -> status banner showed only `[PARSE_ERROR] (parse) Unknown parameter dependency 'sigma__FREE' referenced by 'sigma'` with no guidance. Edit `kf` in any model and open `Analysis → Version History` -> `Modified (1)` displayed only `- 0.1` / `+ 0.25` without naming `[parameters] kf`.
   - **Fix:** Added `formatParseErrorMessage` and multi-line `*__FREE` placeholder markers in `src/utils/parseErrorMarkers.ts` (wired in `App.tsx`) explaining PyBioNetFit placeholders in plain English and marking every placeholder line; rendered `~ [{c.section}] {c.name}` at the top of each Modified diff entry in `components/tabs/VersionHistoryTab.tsx`.

### Controls & Tabs Audited

- **Header & Editor:** Code / Designer Mode, Explorer toggle (cramped `1280×800` check), inline rename, Share modal, BNGL Syntax Guide, About, Contact Us, light/dark theme toggle, Models gallery search & category tabs, Format, Parse, Run, Options popover, Parameter Sliders, Hide/Expand editor, all 6 Editor exports (`BNGL`, `SBML`, `NET`, `ODE`, `SED-ML`, `OMEX`).
- **Time Courses & Network:** Linear/Log axes, Reset View, Custom Expressions, Current View & Full Result ZIP export inspection via `jszip`; all 5 Network subtabs (`Contact Map`, `Regulatory`, `Rules`, `Influence`, `Analysis`).
- **All 18 Analysis Tabs (before & after running, plus deep interactive probes and model-switch checks):** Parameter Scan (1D/2D + inverted bounds), Local Sensitivity, Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood (noted live-only narrow-viewport overlay already fixed on base), Steady State, Bifurcation Analysis (valid + negative Max Steps + Start=End), Temporal Info Theory, Trajectory Explorer, Flux Analysis, Rule Cartoons & Compact Rules, What-If Compare, Verification, Model Explorer, Jupyter Export (`.ipynb` verified), Version History (Save, Compare From Here, semantic diffs), PK/PD Framework.
- **OPFS Workspace:** Created Browser Project, verified Explorer actions and ZIP export.

### Verification

- Focused Vitest suite (`ruleChangeClassifier`, `RuleCartoonAndCompact`, `FluxAnalysisTab`, `parseErrorMarkers`, `VersionHistoryRestore`): PASS (`5/5` files, `28/28` tests).
- `npm run type-check`: PASS (0 errors).
- Changed-file `npx eslint`: PASS (0 errors across all 18 modified/added files).
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (no budget regressions).
- `npm run test:fast`: PASS (`138/138` files, `1,218/1,218` tests).
- `npm run build:quick && npm run build:verify`: PASS (`103` dist JS chunks, `7` BNG3 WASM artifacts, `0` legacy).
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1` in Chromium).
- Rebuilt local preview Playwright E2E verifier (`1280×800`): PASS across all 4 fixes (`0` `pageerror`s).

---

## 2027-01-02 — Hosted Export Actions, Method Option Validation, Steady-State Horizon & FIM Guards

Audited [https://ruleworld.github.io/bngplayground/](https://ruleworld.github.io/bngplayground/) at `1280×800` (with Explorer both closed and open) in headless Chromium, deduplicated against all 40 open PRs (`#1215`–`#1263`), and verified reproductions on stacked live-audit base `fix/live-audit-2027-01-01` (`#1260`, `e27d54cb`).

### Random Models Audited

- **Pass 1 draw:** `cBNGL Simple` (`Tutorials`), `Compartment Nuclear Transport` (`Feature Demos & NFsim`), `Dushek 2014` (`Published Models`).
- **Pass 2 draw:** `ABC SSA` (`Tutorials`), `NFsim Coarse Graining` (`Feature Demos & NFsim`), `An 2009` (`Published Models`).
- **Targeted controls & repros:** `AB`, `Repressilator`, `Toggle`, `LV`, `Lisman`, plus blank/invalid editor inputs, careless `Simulation Options` inputs, and Designer Mode checks.

### Findings Fixed in This PR

1. **[HIGH / Gallery Showstopper & Beginner UX] Official Gallery models with desktop-only file-export actions (`An 2009`, `Lisman`, etc.) crashed immediately on `Run`**
   - **Repro:** Load `An 2009` (`Published Models`) or `Lisman` (`Published Models`) from the Models Gallery and click `Run` -> simulation immediately failed with `HOST_FS_UNSUPPORTED` (`writemfile(...)`) or raw `[SIMULATION_ERROR] Unknown or unsupported in-memory action: visualize`, even though both models contain valid `generate_network` and `simulate` actions.
   - **Fix:** Added `stripHostedUnsupportedExportActions` and `formatSkippedExportActionsWarning` in `services/bng3Loader.ts` (wired into `runFiniteActionsWithBng3`, `parameterScanWithBng3`, and `runWithPersistentSession` in `services/bnglWorker.ts`) to comment out pure output-only desktop export actions (`writeMfile`, `writeMexfile`, `writeSBML`, `writeXML`, `writeMDL`, `writeModel`, `writeNetwork`, `writeFile`, `writeSSC`, `visualize`) when runnable simulation/network actions are present — never stripping `readFile(...)` — and surface a clear non-blocking warning pointing beginners to the toolbar `Export` menu. Added plain-English translation for unsupported in-memory actions (including tailored `Analysis → Bifurcation Analysis` / `Parameter Scan` hints) in `services/simulationErrorFormatter.ts`.
2. **[HIGH / Input Validation & Reset Bug] `SimulationControls` + `SimulationMethodOptions` left method-specific inputs unvalidated (`atol`, `rtol`, `poplevel`, `utl`, `gml`, `equilibrate`, `seed`) and `Reset` never cleared stochastic seeds**
   - **Repro:** Open `Options → ODE`, type `atol = "abc"` and `rtol = "-1"` -> zero inline validation errors; clicking `Run` sends `NaN` / `-1` into BNG3 WASM and crashes. Enter `Seed = 42` under `SSA` and click `Reset` -> returning to `SSA` still shows `Seed = 42`.
   - **Fix:** Added `validateSimulationMethodOptions` in `components/SimulationControls.tsx` (preserving `validateSimulationControlOptions` backwards compatibility), wired inline red borders + `role="alert"` beginner errors into `components/SimulationMethodOptions.tsx`, gated `Run` and the `Options` error indicator on active method validation, switched to strict numeric parsing, and cleared `ssaSeed`, `plaSeed`, `psaSeed`, and `nfsimSeed` on `Reset` and workspace scope reset.
3. **[HIGH / Hardcoded Horizon & Beginner Dead-End] `SteadyStateTab` hardcoded `t_end = 2000` (20× shorter than models like `Repressilator` `t_end = 40000`) and offered zero controls to adjust horizon or tolerance**
   - **Repro:** Load `Repressilator` (`t_end = 40000`) and open `Analysis → Steady State` -> zero inputs exist; clicking `Run to Steady State` integrates only to hardcoded `t_end = 2000` even when its own warning banner tells users they "may need a longer time horizon".
   - **Fix:** Added `resolveSteadyStateDefaults` and `validateSteadyStateConfig` in `components/tabs/SteadyStateTab.tsx`, deriving default `Max Time (t_end)` as `max(2000, authored t_end)` (resetting on model switches), and rendered compact, accessible `Max Time (t_end)` and `Tolerance` inputs with inline `role="alert"` validation and disabled-button guidance.
4. **[HIGH / Beginner UX & Stale Results] `FIMTab` (`Local Sensitivity`) allowed running on zero-observable models, omitted offending parameter names for non-positive log-sensitivity errors, and hid stale-settings drift**
   - **Repro:** On a model with 0 observables, `Run Local Sensitivity Analysis` stayed enabled until failing. On a model with `k_off = 0` under default log sensitivities, the error did not name `k_off`. Toggling parameters or log-sensitivity scale after a run left stale FIM tables/heatmaps with no warning.
   - **Fix:** Disabled `Run Local Sensitivity Analysis` with clear guidance when `model.observables.length === 0`, added proactive inline naming of non-positive selected parameters (`k_off=0`) alongside the error message, and added a stale-results `role="status"` banner whenever parameter selection or log-sensitivity scale changes after a completed run in `components/tabs/FIMTab.tsx`.

### Controls & Tabs Audited

- **Header & Editor:** Code / Designer Mode, Explorer toggle (cramped `1280×800` layout check across all 18 Analysis tabs), inline rename, Share modal + live Share URL round-trip in a fresh tab, BNGL Syntax Guide, About, Contact Us, light/dark theme toggle, Hide/Show editor, Models gallery search & categories, Format, Parse, Run, Options popover (all 6 methods + invalid values + Reset), Parameter Sliders, and all 6 Editor exports (`BNGL`, `SBML`, `SED-ML`, `OMEX`, `NET`, `ODE`).
- **Time Courses & Network:** Linear/Log axes, Reset View, Export Time Courses dialog (`Current view` ZIP inspected via `jszip`), and all 5 Network subtabs (`Contact Map`, `Regulatory`, `Rules`, `Influence`, `Analysis`) on both ODE and NFsim models.
- **All 18 Analysis Tabs (pre- and post-run + model-switch probes):** Parameter Scan, Local Sensitivity (FIM), Global Sensitivity (Sobol), Parameter Estimation (VI), ABC-SMC, Profile Likelihood, Steady State, Bifurcation Analysis, Temporal Info Theory, Trajectory Explorer (small ensemble + model switch), Flux Analysis, Rule Cartoons, What-If Compare, Verification, Model Explorer, Jupyter Export, Version History, PK/PD Framework.
- **OPFS Workspace:** Created Browser Project (`RoundTrip2027`), tested Explorer filter/new-file controls, exported project ZIP (verified with `jszip`), closed project, and reopened from Recent Projects.

### Verification

- Added focused Vitest suite `tests/ui/LiveAuditUxAndHostedActions20270102.spec.tsx` (9 tests covering all 4 fixes).
- `npm run type-check`: PASS (0 errors).
- Changed-file `npx eslint`: PASS (0 errors across all 8 modified/added files).
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (budgets untouched).
- `npm run test:fast`: PASS (`139/139` files, `1,227/1,227` tests).
- `npm run test:full:safe`: PASS (`96/96` files, `948/948` tests).
- `npm run build:quick && npm run build:verify`: PASS (`103` dist JS chunks, `7` BNG3 WASM artifacts, `0` legacy).
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1` in Chromium).
- Rebuilt local preview Playwright E2E verifier (`1280×800`): PASS across all 4 fixes (`0` `pageerror`s).
