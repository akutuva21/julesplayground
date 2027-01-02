# Performance, Bundle & UX/Accessibility Optimization Log

This ledger tracks nightly browser performance, bundle-size, layout, and WCAG accessibility audits and verified fixes for BNG Playground.

## 2026-12-18

- **Branch / Base**: `perf-ux/daily-opt-2026-12-18` stacked on `main` (`f7132631`)
- **Deduplication**: Avoided editing files currently modified by open PR `#1163` (`App.tsx`, `components/EditorPanel.tsx`, `components/VisualizationPanel.tsx`, `components/tabs/VersionHistoryTab.tsx`, `services/parseBNGL.ts`, `src/utils/shareUrl.ts`). Remaining `aria-required-children` and badge contrast findings inside `VisualizationPanel.tsx` / `EditorPanel.tsx` are deferred until `#1163` lands.

### Bundle & Cold-Load Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`origin/main`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Main entry chunk `index-*.js` (raw, Vite build) | 1,392.22 kB | 847.94 kB | **-544.28 kB (-39.1%)** |
| Main entry chunk `index-*.js` (gzip, Vite build) | 405.97 kB | 246.36 kB | **-159.61 kB (-39.3%)** |
| Initial app JS transferred before interactive | 1,564.3 kB | 1,020.0 kB | **-544.3 kB (-34.8%)** |
| Cold-load `DOMContentLoaded` (5-round median) | 83.2 ms | 59.5 ms | **-23.7 ms (-28.5%)** |
| Cold-load interactive (`Run simulation` visible, median) | 132.5 ms | 103.0 ms | **-29.5 ms (-22.3%)** |

#### Changes
1. **Lazy-load Recharts out of `components/ResultsChart.tsx`** into `components/charts/ResultsLineChart.tsx` (`React.lazy` + `Suspense`), moving `CartesianChart` (`413.97 kB` raw / `121.18 kB` gzip) and its Redux/D3/decimal stack out of the initial entry chunk. Also memoized `speciesToPlot`, returned linear `plotData` without per-row object cloning, moved `ResultsChartTooltip` out of render to stop tooltip remounts, disabled Recharts SVG animation on large datasets (`>500` rows or `>12` series), and raised BNG3 provenance badge contrast.
2. **Dynamically import `jszip`** inside the four async archive functions (`services/resultsExport.ts`, `services/exportOMEX.ts`, `services/historical/provenance/ROCrate.ts`, `services/workspace/providers/opfsWorkspaceProvider.ts`), moving `jszip.min.js` (`97.43 kB` raw / `30.00 kB` gzip) into an on-demand chunk and eliminating Vite's `[INEFFECTIVE_DYNAMIC_IMPORT]` warning for `jszip`.

### Playwright UX, Layout & Accessibility Audit (`1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (summed across scanned views per viewport) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[critical] select-name` | 3 | **0** | Associated `<label htmlFor>` + `aria-label="Rule Overlay"` on Contact Map selector (`components/tabs/ContactMapTab.tsx`). |
| `[serious] label-content-name-mismatch` | 10 | **0** | Aligned `aria-label` with visible text in `components/HelpSection.tsx` and `components/SimulationControls.tsx` (preserving `aria-label="Configure simulation options"`). |
| `[serious] scrollable-region-focusable` | 2 | **0** | Added `tabIndex={0}` + `role="region"` + accessible labels to scrollable containers in `components/DesignerPanel.tsx`. |
| `[moderate] heading-order` | 1 | **0** | Replaced out-of-order `<h4>` headings in Contact Map legend (`components/ContactMapViewer.tsx`) and Simulation Options dialog (`components/SimulationControls.tsx`). |
| `[serious] color-contrast` | 25 | **19** | Fixed primary button hover contrast (`hover:bg-primary-700`, 5.51:1 vs 3.98:1 in `components/ui/Button.tsx`), DesignerPanel muted counts, and BNG3 provenance badge. Remaining nodes are in PR `#1163`-owned files. |
| Cytoscape deprecation console warnings (`width/height: 'label'`) | 6 | **0** | Replaced deprecated `'label'` sizing with numeric/label-length functions in `components/ContactMapViewer.tsx`. |
| Console errors / page errors / horizontal overflow | 0 / 0 / 0 px | **0 / 0 / 0 px** | Verified at both `1440x900` and `1280x720`. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all modified files: PASS (0 errors)
- `npm run test:fast`: PASS (`115/115` files, `1252/1252` tests, including `tests/ui/PerfUxAccessibility.spec.tsx` and updated `tests/contact-map-styles.spec.ts`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, 3.3s)
- `npm run build:quick`: PASS (`index-GTXpANnn.js` `847.94 kB` / `246.36 kB` gzip)
- `git diff --check` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-19

- **Branch / Base**: `perf-ux/daily-opt-2026-12-19` targeting `main` (`7b852d99`)
- **Deduplication**: Avoided editing files currently modified by open PR `#1170` (`App.tsx`, `components/EditorPanel.tsx`, `components/ResultsChart.tsx`, `components/SimulationControls.tsx`, `components/VisualizationPanel.tsx`, `components/tabs/TrajectoryExplorerTab.tsx`, `services/bnglWorker.ts`, `services/parseBNGL.ts`, `services/resultsExport.ts`, `services/workspace/*`). Remaining `aria-required-children` and badge/tab contrast findings inside `VisualizationPanel.tsx`, `EditorPanel.tsx`, and `ResultsChart.tsx` remain deferred until `#1170` lands.

### Bundle & Cold-Load Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`origin/main`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Main entry chunk `index-*.js` (raw, Vite build) | 893.83 kB | 671.90 kB | **-221.93 kB (-24.8%)** |
| Main entry chunk `index-*.js` (gzip, Vite build) | 261.38 kB | 204.65 kB | **-56.73 kB (-21.7%)** |
| Initial app JS loaded before interactive | 1,044.3 kB | 938.3 kB | **-106.1 kB (-10.2%)** |
| Cold-load `DOMContentLoaded` (5-round median) | 58.6 ms | 52.1 ms | **-6.5 ms (-11.0%)** |
| Cold-load interactive (`Run` button visible, median) | 101.4 ms | 94.0 ms | **-7.5 ms (-7.4%)** |

#### Changes
1. **Lazy-load RuleHub gallery catalog data in `services/modelCatalog.ts`**: Dynamically import `src/generated/gallery-data.ts` (`113.31 kB` raw / `24.94 kB` gzip) inside `loadModelCatalog()` in parallel with `getManifest()`, removing the static 110+ kB gallery data table from the main entry chunk (`index-*.js`).
2. **Lazy-load `components/DesignerPanel.tsx`** into `components/DesignerPanelContent.tsx` (`React.lazy` + `Suspense`), plus dynamic-import `services/indra` inside async INDRA handlers and `React.lazy` `CheatsheetModal`. Moves `DesignerPanelContent` (`59.43 kB` raw / `16.99 kB` gzip), `indra` + main-thread `parseBNGL`/core graph parser stack (`38.64 kB` raw / `13.64 kB` gzip), and `CheatsheetModal` (`11.98 kB` raw / `2.40 kB` gzip) out of `index-*.js` until Designer Mode is opened.

### Playwright UX, Layout & Accessibility Audit (`1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across audited non-PR-#1170 views per viewport) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[critical] select-name` | 1 | **0** | Linked `<label htmlFor="pe-regularization">` to the Regularization `<select>` and labeled the conditional lambda input in `components/tabs/ParameterEstimationTab.tsx` (also replaced cascading `useEffect` state syncs with `useMemo` / prop-change reset). |
| `[serious] label-content-name-mismatch` | 2 | **0** | Replaced mismatched `aria-label` on rule cards (`components/RuleCartoon.tsx`, `components/CompactRuleVisualization.tsx`) with `aria-pressed` + `title`, and aligned `AboutModal` BioNetGen link `aria-label` with visible text (`components/AboutModal.tsx`). |
| `[serious] scrollable-region-focusable` | 1 | **0** | Added `tabindex="0" role="region" aria-label="Model category legend"` to `#legend` in Model Explorer (`public/umap.html`). |
| `[moderate] heading-order` | 2 | **0** | Promoted `Share Model` modal heading from `<h3>` to `<h2>` with `aria-labelledby` + `Escape` close (`components/ShareButton.tsx`), and fixed `<h4>` -> `<h3>` under `<h2>` in `components/tabs/JupyterExportTab.tsx`. |
| `[serious] color-contrast` | 21 | **0** | Raised WCAG AA contrast across `AboutModal`, `Header` (dark-mode Designer Mode button), `public/umap.html` (`--text-muted`), `JupyterExportTab` (`bg-orange-700`), `ParameterEstimationTab`, `SobolSensitivityTab`, `ABCSMCTab`, and `ProfileLikelihoodTab` (`bg-teal-700`, removed low-contrast `opacity-60` and `text-slate-300`/`400`). |
| Page errors / horizontal overflow | 0 / 0 px | **0 / 0 px** | Verified at both `1440x900` and `1280x720` across all audited views. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 14 modified `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS
- `npm run test:fast`: PASS (`97/97` files, `941/941` tests, including `11/11` in `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.8s`)
- `npm run build:quick && npm run build:verify`: PASS (`index-CF6xYfgk.js` `671.90 kB` / `204.65 kB` gzip)
- `git diff --check origin/main` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-20

- **Branch / Base**: `perf-ux/daily-opt-2026-12-20` targeting `main` (`4f5727cf`)
- **Deduplication**: No non-Dependabot PRs open (`#1186`–`#1189` only touch `package.json`/`package-lock.json`), unblocking previously deferred accessibility and bundle-split work in `App.tsx`, `components/EditorPanel.tsx`, `components/VisualizationPanel.tsx`, `components/ResultsChart.tsx`, `components/SimulationControls.tsx`, and `components/tabs/VersionHistoryTab.tsx`.

### Bundle & Cold-Load Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`origin/main`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Main entry chunk `index-*.js` (raw, Vite build) | 682.34 kB | 519.50 kB | **-162.84 kB (-23.9%)** |
| Main entry chunk `index-*.js` (gzip, Vite build) | 207.98 kB | 157.42 kB | **-50.56 kB (-24.3%)** |
| Initial app JS loaded before interactive | 981.9 kB | 819.0 kB | **-162.8 kB (-16.6%)** |
| Cold-load `DOMContentLoaded` (5-round median) | 22.0 ms | 19.4 ms | **-2.6 ms (-11.8%)** |
| Cold-load interactive (`Run simulation` visible, median) | 60.4 ms | 55.6 ms | **-4.8 ms (-7.9%)** |

#### Changes
1. **Decouple BNG3 manifest, `pako` share codec, and lazy-load modals/export handlers (`App.tsx`, `components/EditorPanel.tsx`, `components/ShareButton.tsx`, `components/ShareModal.tsx`)**:
   - Read `bng3_commit`/`abi_version` in `App.tsx` directly from `src/config/bng3-wasm-manifest.json`, removing `services/bng3Loader.ts` (`64.0 kB` source) and `services/bng3/HostContract.ts` (`22.2 kB` source) from the main-thread entry bundle.
   - Dynamically import `src/utils/shareUrl.ts` only when `window.location.hash` contains `model=`, and split `ShareButton`'s modal into lazy-loaded `components/ShareModal.tsx`, moving `shareUrl` + `pako` (`44.44 kB` raw / `13.92 kB` gzip) out of `index-*.js`.
   - Lazy-load closed-by-default panels and modals (`FileNavigator`, `AboutModal`, `SimulationModal`, `ExampleGalleryModal`, `BioModelsImportModal`) and dynamically import async SBML/NET/SED-ML/OMEX export & import helpers on click.
2. **Lazy-load influence graph, BNGL pattern validation, and on-demand chart export (`components/ResultsExportDialog.tsx`, `components/ResultsExportDialogBody.tsx`, `components/ResultsChart.tsx`, `components/ExpressionInputPanel.tsx`, `components/VisualizationPanel.tsx`)**:
   - Split `ResultsExportDialog` into a thin button shell plus lazy `ResultsExportDialogBody` supporting an async `getDescriptor` callback; updated `ResultsChart` to build filtered export rows and dynamically import `services/resultsExport.ts` + `FigureExporter.ts` only when the user clicks Export, eliminating per-render `Object.fromEntries` row cloning across chart renders/zooms/toggles.
   - Dynamically import `buildRuleOverlays`/`computeInfluenceGraph` in `VisualizationPanel` only when viewing Network -> Influence, and `validatePattern` in `ExpressionInputPanel` only when adding a BNGL pattern, removing the `SpeciesGraph`/`SpeciesGraphParser` stack from `index-*.js`.

### Playwright UX, Layout & Accessibility Audit (`1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across 21 scanned views/modals/dropdowns) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[critical] aria-required-children` | 21 (every view) | **0** | Scoped `role="tablist"` strictly around `<TabButton role="tab">` elements in `components/VisualizationPanel.tsx`, keeping the Analysis dropdown sibling outside `role="tablist"` inside `<nav aria-label="Visualization views">`. |
| `[serious] label-content-name-mismatch` | 21 (every view) | **0** | Aligned Hide editor button `aria-label="Hide editor panel"` with visible text `⟨ Hide` in `components/EditorPanel.tsx` (WCAG 2.5.3). |
| `[moderate] region` | 2 (Analysis menu) | **0** | Added `role="region" aria-label="Dropdown menu"` wrapper around the portaled menu in `components/ui/Dropdown.tsx`. |
| `[serious] color-contrast` | up to 12/view | **0** | Raised WCAG AA contrast across active tabs & Analysis headers (`components/VisualizationPanel.tsx`), Ready/Warn/Error/model badges (`components/EditorPanel.tsx`), All/Search toggles (`components/ResultsChart.tsx`), method selector & Reset button (`components/SimulationControls.tsx`), URL/Recents headers & empty states (`components/workspace/FileNavigator.tsx`, plus `htmlFor="workspace-open-url"`), `(HEAD)`/timestamps/hints (`components/tabs/VersionHistoryTab.tsx`, also removed cascading `setState` in `useEffect`), and observable code chips (`components/ExpressionInputPanel.tsx`). |
| Page errors / horizontal overflow / clipped controls | 0 / 0 px / 0 | **0 / 0 px / 0** | All 21 scanned views across `1440x900` and `1280x720` reported `CLEAN` (0 axe violations). |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS
- `npm run test:fast`: PASS (`105/105` files, `986/986` tests, including `15/15` in `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `3.0s`)
- `npm run build:quick && npm run build:verify`: PASS (`index-POz5lI6g.js` `519.50 kB` / `157.42 kB` gzip)
- `git diff --check origin/main` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)



## 2026-12-21

- **Branch / Base**: `perf-ux/daily-opt-2026-12-21` targeting `main` (`341cc5db`)
- **Deduplication**: Avoided all files modified by open PRs `#1198` (`components/tabs/ParameterEstimationTab.tsx`, `components/tabs/VersionHistoryTab.tsx`, `src/services/data/experimentalData.ts`, `tests/services/ExperimentalData.spec.ts`, `tests/ui/AnalysisTabsModelSwitch.spec.tsx`, `tests/ui/VersionHistoryRestore.spec.tsx`) and `#1197` (`public/bng3/*`, `src/config/bng3-wasm-manifest.json`).

### Bundle & Cold-Load Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`origin/main`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Main entry chunk `index-*.js` (raw, Vite build) | 520.23 kB | 458.59 kB | **-61.64 kB (-11.8%)** |
| Main entry chunk `index-*.js` (gzip, Vite build) | 157.52 kB | 141.74 kB | **-15.78 kB (-10.0%)** |
| Initial app JS transferred before interactive | 800.8 kB | 739.2 kB | **-61.6 kB (-7.7%)** |
| Cold-load `DOMContentLoaded` (5-round interleaved median) | 49.61 ms | 47.40 ms | **-2.21 ms (-4.5%)** |
| Cold-load interactive (`Run simulation` visible, median) | 89.65 ms | 85.77 ms | **-3.88 ms (-4.3%)** |

#### Changes
1. **Defer `bnglLinter`, `versionHistoryStore`/`ModelVersionTracker`, and collapsed editor chrome (`App.tsx`, `components/EditorPanel.tsx`, `services/versionHistoryKey.ts`, `services/versionHistoryStore.ts`, `components/ResultsChart.tsx`, `services/exportODE.ts`)**:
   - Dynamically import `services/bnglLinter.ts` (including `UnreachableRules.ts`) at all three async/deferred lint sites in `App.tsx`.
   - Split the 5-line pure `getVersionHistoryKey` helper into `services/versionHistoryKey.ts` and dynamically import `recordModelSnapshot` from `services/versionHistoryStore.ts` after parse/simulate, removing `ModelVersionTracker.ts` from `index-*.js`.
   - Lazy-load `EditorTabBar`, `ConflictBanner`, and `ParameterPanel` inside `EditorPanel.tsx` so none are pulled into `index-*.js` on cold boot.
   - Removed the Vite `[INEFFECTIVE_DYNAMIC_IMPORT]` warning on `services/bnglService.ts` in `ResultsChart.tsx` and `exportODE.ts`.
2. **Lazy-load `services/workspace/*` during browser idle (`src/hooks/useWorkspace.ts`, `services/workspace/capabilities.ts`, `services/workspace/providers/localDirectoryProvider.ts`, `services/workspace/providers/opfsWorkspaceProvider.ts`)**:
   - Extracted synchronous feature checks (`isLocalDirectorySupported`, `isOPFSSupported`) into `services/workspace/capabilities.ts` and deferred loading `workspaceManager` + OPFS/LocalDirectory/IndexedDB/AutoSave providers (`32.22 kB` raw / `8.37 kB` gzip) via `requestIdleCallback` (with immediate on-demand loading on user interaction), dropping `index-*.js` below Vite's `500 kB` chunk threshold.

### Playwright UX, Layout & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across 84 scanned light/dark views & modals) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| Broken keyboard `Escape` close in `CheatsheetModal` | Failed (modal stayed open & intercepted clicks) | **Fixed** | Added `Escape` keydown listener and backdrop click dismissal in `components/CheatsheetModal.tsx`. |
| `[serious] scrollable-region-focusable` (`CheatsheetModal`) | 1 | **0** | Added `tabIndex={0} role="region" aria-label="Rule syntax cheatsheet"` to scrollable body in `components/CheatsheetModal.tsx`. |
| `[serious] color-contrast` (`CheatsheetModal`, `ParameterPanel`, `RuleChangeBadges`) | 13+ (including `1.35:1` dark-mode badge) | **0** | Raised light-mode heading contrast in `CheatsheetModal.tsx`, raised slider tick label contrast (`text-slate-600 dark:text-slate-300`) in `ParameterPanel.tsx`, and added dark-mode backgrounds (`dark:bg-slate-800` / dark tinted surfaces) in `RuleChangeBadges.tsx`. |
| `[serious] color-contrast` (light & dark Analysis / Network tabs) | 26 across 8 views | **0** | Fixed light and/or dark WCAG AA contrast in `InfluenceGraphViewer.tsx`, `ParameterScanTab.tsx`, `ProfileLikelihoodTab.tsx`, `BifurcationTab.tsx`, `TemporalAnalysisTab.tsx`, `PKPDTab.tsx`, `SobolSensitivityTab.tsx`, and `ABCSMCTab.tsx` (also replaced cascading `setState`-in-`useEffect` with render-time sync / cancelled async effect in `ParameterScanTab`, `TemporalAnalysisTab`, and `PKPDTab`). |
| `[moderate] heading-order` (`1280x720` Network & Parameter Scan) | 6 (3 light + 3 dark) | **0** | Replaced out-of-order `<h4>Legend</h4>` with `<div>` in `ARGraphViewer.tsx` and `InfluenceGraphViewer.tsx`, and promoted `<h4>Parameter {axis}</h4>` to `<h3>` in `ParameterScanTab.tsx`. |
| Page errors / horizontal overflow / clipped controls | 0 / 0 px / 0 | **0 / 0 px / 0** | All 84/84 scanned views (`28/28` light `1440x900`, `14/14` light `1280x720`, `28/28` dark `1440x900`, `14/14` dark `1280x720`) reported `CLEAN` (0 axe violations). |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 23 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (dead-code counts improved: files `4 -> 3`, exports `126 -> 124`, types `144 -> 140`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`111/111` files, `1043/1043` tests, including `19/19` in `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `1.7s`)
- `npm run build:quick && npm run build:verify`: PASS (`index-DTVa1lxG.js` `458.59 kB` / `141.74 kB` gzip)
- `git diff --check origin/main` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)



## 2026-12-22

- **Branch / Base**: `perf-ux/daily-opt-2026-12-22` stacked on `perf-ux/daily-opt-2026-12-21` (`6fbf7eba`, PR `#1199`)
- **Deduplication**: Avoided all files modified by open PRs `#1197`, `#1198`, `#1200`, `#1201`, `#1202`, and `#1203` (`public/bng3/*`, `services/BnglWorkerPool.ts`, `services/bnglService.ts`, `services/bnglWorker.ts`, `services/bng3Loader.ts`, `components/ComparisonPanel.tsx`, `components/ResultsExportDialogBody.tsx`, `components/tabs/{Bifurcation,ParameterScan,PKPD,SobolSensitivity,TrajectoryExplorer,ParameterEstimation,VersionHistory}Tab.tsx`, `vitest.config.ts`).

### Bundle & Graph-Chunk Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-21`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Main entry chunk `index-*.js` (raw, Vite build) | 458.59 kB | 413.19 kB | **-45.40 kB (-9.9%)** |
| Main entry chunk `index-*.js` (gzip, Vite build) | 141.74 kB | 127.07 kB | **-14.67 kB (-10.4%)** |
| Initial app JS transferred before interactive (median) | 791.8 KiB | 772.0 KiB | **-19.8 KiB (-2.5%)** |
| Cold-load `DOMContentLoaded` (5-round interleaved median) | 46.38 ms | 45.93 ms | **-0.45 ms (-1.0%)** |
| Cytoscape core chunk (built-in layout views e.g. Influence `circle`) | 610.60 kB (192.03 kB gzip) | 440.40 kB (141.87 kB gzip) | **-170.20 kB (-27.9% raw / -26.1% gzip)** |
| Cytoscape Regulatory/AR Graph (`core + dagre`, skips `fcose`) | 610.60 kB (192.03 kB gzip) | 486.21 kB (158.17 kB gzip) | **-124.39 kB (-20.4% raw / -17.6% gzip)** |
| Cytoscape Network-tab transfer (Contact Map `fcose`, skips `dagre`, live median) | 596.3 KiB | 551.9 KiB | **-44.4 KiB (-7.4%)** |
| Vite `>500 kB` chunk-size warnings | 1 (`cytoscape-fcose`) | **0** | **Eliminated** |

#### Changes
1. **Defer secondary visualization tabs, Monaco BNGL setup, and async model/validation loaders out of `index-*.js`** (`App.tsx`, `components/VisualizationPanel.tsx`, `components/VisualizationPanelSecondaryTabs.tsx`, `components/MonacoEditor.tsx`, `src/utils/monacoBnglSetup.ts`):
   - Split all non-default (`activeTab !== 0`) Network and Analysis tab panels and their `HelpSection` copy (`24.60 kB` raw / `7.42 kB` gzip) into lazy-loaded `components/VisualizationPanelSecondaryTabs.tsx`, keeping the Time Courses tab and Network View Mode toolbar synchronous.
   - Extracted the 270-line BNGL Monarch tokenizer, themes, and snippet completions (`5.38 kB` raw / `1.93 kB` gzip) into `src/utils/monacoBnglSetup.ts`, loaded in parallel with the async Monaco CDN loader.
   - Dynamically imported `services/modelValidation.ts` (`2.60 kB` raw / `1.27 kB` gzip, including `UnreachableRules.ts`), `services/modelCatalog.ts` (`7.44 kB` raw / `3.15 kB` gzip), and `services/modelLoader.ts` at async call sites in `App.tsx`.
2. **Lazy-load Cytoscape layout extensions (`cytoscape-fcose` and `cytoscape-dagre`) on demand** (`services/visualization/cytoscapeLayouts.ts`, `components/ARGraphViewer.tsx`, `components/InfluenceGraphViewer.tsx`, `components/ContactMapViewer.tsx`, `components/tabs/NetworkAnalysisTab.tsx`):
   - Split the monolithic `610.60 kB` Cytoscape bundle into `cytoscape` core (`440.40 kB`), `cytoscape-fcose` (`124.75 kB`), and `cytoscape-dagre` (`45.81 kB`), eliminating Vite's last `>500 kB` chunk warning while keeping `ARGraphViewer`'s default `dagre` registration synchronous.
   - Also replaced two cascading `setState`-in-`useEffect` resets in `NetworkAnalysisTab.tsx` with render-time derived-state syncing.

### Playwright UX, Layout & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across 60 views & 28 modal keyboard lifecycles) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| Broken trigger-focus restoration on `Modal` close (`AboutModal`, `ExampleGalleryModal`, `ResultsExportDialog`) | 12/12 failed | **0/12** | Fixed inverted Effect 1 / Effect 2 order via shared `src/hooks/useModalFocusTrap.ts` in `components/ui/Modal.tsx` (captures trigger before moving focus inside, hardens Tab wrap, restores focus on close). |
| Missing focus entry, Tab trap & focus restoration in `ShareModal`, `CheatsheetModal`, and `INDRA Guide` | 8/8 failed (`INDRA Guide` lacked `Escape` too) | **0/12** (`28/28 KBD_CLEAN`) | Wired shared `useModalFocusTrap` into `components/ShareModal.tsx`, `components/CheatsheetModal.tsx`, and `INDRA Guide` in `components/DesignerPanelContent.tsx` (plus backdrop click close). |
| `[serious] color-contrast` in Designer Mode Monaco editor (`.mtk7` comment `#608b4e` on `#1e1e1e`, `4.2:1`) | 8 views | **0** | Defined WCAG AA `bngl-designer-dark` theme (`comment: #86C166`, `8.3:1`) via `beforeMount` in `components/DesignerPanelContent.tsx` (and updated `bngl-dark` comment token in `src/utils/monacoBnglSetup.ts`). |
| `[serious] color-contrast` in Designer INDRA `Generated BNGL` line count (`.text-slate-400` on `#ffffff`, `2.63:1`) | 1+ views | **0** | Raised line-count and heading contrast to `text-slate-600 dark:text-slate-300` in `components/DesignerPanelContent.tsx`. |
| Console/page errors / horizontal overflow | 0 / 0 px | **0 / 0 px** | Verified `60/60 CLEAN` and `28/28 KBD_CLEAN` across `1440x900` & `1280x720` in light & dark themes. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 16 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 125`, `types: 144 -> 140`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`111/111` files, `1047/1047` tests, including `23/23` in `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `1.7s`)
- `npm run build:quick && npm run build:verify`: PASS (`index-c2BtRS04.js` `413.19 kB` / `127.07 kB` gzip; 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-21` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-23

- **Branch / Base**: `perf-ux/daily-opt-2026-12-23` stacked on `perf-ux/daily-opt-2026-12-22` (`8ddf0f5b`, PR `#1204`)
- **Deduplication**: Avoided all files modified by open PRs `#1197`, `#1198`, `#1200`, `#1201`, `#1202`, `#1203`, `#1205`, `#1206`, and `#1207` (`App.tsx`, `components/VisualizationPanel.tsx`, `components/ExpressionInputPanel.tsx`, `components/ARGraphViewer.tsx`, `components/InfluenceGraphViewer.tsx`, `components/ComparisonPanel.tsx`, `components/ResultsExportDialogBody.tsx`, `components/tabs/{Bifurcation,FIM,FluxAnalysis,ParameterEstimation,ParameterScan,PKPD,SobolSensitivity,TrajectoryExplorer,VersionHistory}Tab.tsx`, `public/bng3/*`, `services/{bng3/*,bng3Loader.ts,bnglWorker.ts,bnglService.ts,BnglWorkerPool.ts,parseBNGL.ts,visualization/*}`, `src/services/data/experimentalData.ts`, `src/utils/jupyterExport.ts`, `vitest.config.ts`).

### Large-Trajectory Chart Rendering, Expression Eval & Bundle Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-22`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| 10,000-pt × 10-series chart initial mount + paint (median) | 645.2 ms | 383.8 ms | **-261.4 ms (-40.5%, 1.68×)** |
| 10,000-pt × 10-series 5× legend visibility toggles (median) | 1,359.7 ms | 367.5 ms | **-992.2 ms (-73.0%, 3.70×)** |
| 10,000-pt × 10-series 5× series highlight updates (median) | 822.4 ms | 163.3 ms | **-659.1 ms (-80.1%, 5.04×)** |
| Rendered SVG `<path>` segments / string bytes (10,000-pt × 10 series) | 100,000 / 4.63 MB | 3,010 / 137.5 kB | **-97.0% vertices / -97.0% bytes** |
| Custom math expressions eval (5,000 rows × 3 exprs, median; checksum diff `0`) | 50.50 ms | 1.60 ms | **-48.90 ms (-96.8%, 31.6×)** |
| Main entry chunk `index-*.js` (raw / gzip, Vite build) | 413.19 kB / 127.07 kB | 407.89 kB / 127.31 kB | **-5.30 kB raw (-1.3%; 0 warnings)** |
| Cold-load `DOMContentLoaded` / interactive (5-round interleaved median) | 44.51 ms / 81.74 ms | 43.99 ms / 81.76 ms | **-0.52 ms / +0.02 ms (parity)** |

#### Changes
1. **Min-max envelope chart decimation, React memoization & compiled custom math expressions (`src/utils/chartDecimation.ts`, `src/utils/chartMathCompiler.ts`, `components/ResultsChart.tsx`, `components/charts/ResultsLineChart.tsx`, `components/charts/InteractiveLegend.tsx`)**:
   - Added pure per-series min-max envelope decimation (`decimateChartData` / `sliceDataByXDomain`, threshold `1,200` points) inside lazy `ResultsLineChart` so dense trajectories preserve exact start/end points and per-bucket extrema across all visible series while slicing to the zoom domain first so zooming restores full resolution (and CSV/GDAT exports retain full un-decimated rows).
   - Pre-compiled custom math expressions once via `SafeExpressionEvaluator.compile` (with BNGL complex-name aliasing and safe fallback to `evaluateExpression`) and reused a scratch variable object across synchronous row evaluations instead of re-parsing ASTs and compiling regexes per row.
   - Wrapped `ResultsLineChart`, `InlineLegend`, and `ExternalLegend` in `React.memo`, stabilized callbacks/derived domains/legend payloads in `ResultsChart`, and guarded `ResizeObserver` `setDimensions` against no-op state updates.
2. **Lazy-load method-specific simulation options (`components/SimulationControls.tsx`, `components/SimulationMethodOptions.tsx`)**:
   - Split the 300-line ODE/SSA/PLA/PSA/NFsim advanced options sub-panel (`11.23 kB` raw / `2.16 kB` gzip) into on-demand `SimulationMethodOptions`, keeping the default `Auto` options popover synchronous while preventing bundle growth in `index-*.js`.

### Playwright UX, Keyboard & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across 64 light/dark `1440x900` & `1280x720` checks) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| Broken keyboard focus entry, Tab trap & Escape return in `SimulationControls` options dialog | 8/8 failed | **0/8** | Wired `useModalFocusTrap` (with optional `shouldRestoreFocusRef` so outside clicks don't steal focus) into `components/SimulationControls.tsx` & `src/hooks/useModalFocusTrap.ts`. |
| Missing ARIA menu keyboard navigation (`ArrowDown`/`ArrowUp`/`Home`/`End`), Escape focus return & permanent idle `mousedown` listeners in `Dropdown` | 24/24 menu checks failed | **0/24** | Implemented WAI-ARIA Menu Button keyboard navigation, Escape trigger focus restoration, fallback trigger `Enter`/`Space`, and open-only `mousedown` listener in `components/ui/Dropdown.tsx`. |
| `SimulationModal` React Rules-of-Hooks violation (`return null` before `useMemo`), missing focus trap/Escape cancel, `<h3>` heading order & low contrast | Present | **Fixed** | Moved early return after hooks, wired `useModalFocusTrap` (`onClose={onCancel}`), promoted heading to `<h2>`, and raised WCAG AA contrast in `components/SimulationModal.tsx`. |
| Model Explorer (`public/umap.html`) `[moderate]` axe violations (`landmark-one-main`, `page-has-heading-one`, `region` ×6), missing ARIA labels & `Enter` on toolbar buttons navigating away | 32 nodes + 4 kbd failures | **0 violations / 0 failures** | Replaced wrapper `<div>`s with `<header>`, `<h1>`, `<main>`, added `aria-label`/`aria-pressed`, guarded button `Enter` in document keydown handler, and hoisted `models.indexOf(model)` out of `.map()` in `findSimilar()`. |
| Post-fix Playwright UX/keyboard/axe matrix (`light` & `dark` × `1440x900` & `1280x720`) | 40+ failures | **64/64 PASS (0 failures)** | Verified live across all 4 viewport/theme combinations. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 11 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 124`, `types: 144 -> 140`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`112/112` files, `1055/1055` tests, including `4/4` in `tests/ui/ChartDecimationAndPerf.spec.tsx` and `27/27` in `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.5s`)
- `npm run build:quick && npm run build:verify`: PASS (`index-D_elQaQ_.js` `407.89 kB` / `127.31 kB` gzip; 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-22` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)



## 2026-12-24

- **Branch / Base**: `perf-ux/daily-opt-2026-12-24` targeting `main` (`ff9a96e7`)
- **Deduplication**: Avoided all files modified by open PR `#1211` (`components/tabs/TrajectoryExplorerTab.tsx`, `docs/chaos_audit_log.md`, `tests/ui/TrajectoryExplorerResults.spec.tsx`).

### Entry Bundle, Worker `speciesData` Transport & Cold-Load Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`main`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Main entry chunk `index-*.js` (raw / gzip, Vite build) | 408.50 kB / 127.59 kB | 382.71 kB / 119.14 kB | **-25.79 kB raw (-6.31%) / -8.45 kB gzip (-6.62%)** |
| Cold-load `DOMContentLoaded` / interactive (5-round interleaved median) | 44.50 ms / 77.84 ms | 42.80 ms / 75.87 ms | **-1.70 ms (-3.8%) / -1.97 ms (-2.5%)** |
| `benchmark:prepared-lifecycle` `workerToMainApproxBytes` | 361,149 B | 173,241 B | **-187,908 B (-52.0%)** |
| Worker `speciesData` transport round-trip (`256 species × 500 rows`, Chromium median) | 9.50 ms | 0.10 ms | **-9.40 ms (-98.9%, 95×)** |
| Worker `speciesData` transport round-trip (`256 species × 2,000 rows`, Chromium median) | 34.40 ms | 0.40 ms | **-34.00 ms (-98.8%, 86×)** |

#### Changes
1. **Split `jsep`, `SafeExpressionEvaluator`, and expanded `ExpressionInputPanel` off `index-*.js` (`services/bngl/paramSyntax.ts`, `services/bngl/seedParameters.ts`, `services/bngl/expressionEvaluatorCache.ts`, `components/ExpressionInputToggle.tsx`, `components/ExpressionInputPanel.tsx`, `components/VisualizationPanel.tsx`, `components/ResultsChart.tsx`, `App.tsx`, `services/bnglLinter.ts`)**:
   - Extracted zero-dependency BNGL parameter syntax helpers (`parseParametersFromCode`, `isNumericLiteral`, `stripParametersBlock`) into `services/bngl/paramSyntax.ts` and pure `getSeedParameters` into `services/bngl/seedParameters.ts` (re-exported from `paramUtils.ts` and `expressionEval.ts` for full backward compatibility).
   - Added lightweight `ExpressionInputToggle` so the initially-collapsed Custom Expressions toggle renders without pulling `ExpressionInputPanel`, `expressionEval`, `chartMathCompiler`, `SafeExpressionEvaluator`, or side-effectful `jsep` into the initial entry chunk; expanding the panel or evaluating custom math expressions loads them on demand and caches the math API synchronously via `expressionEvaluatorCache.ts`.
2. **Zero-copy transferable `speciesData` and `run_actions` worker transport (`types/engine.ts`, `services/workerResultTransport.ts`, `services/bnglWorker.ts`)**:
   - Extended `CompactSimulationResult` and `toCompactSimulationResult` / `materializeSimulationResult` to pack single-suffix or unsuffixed `speciesData` into a second transferable `Float64Array` (`speciesValues`, preserving optional leading `time` columns and single-suffix `speciesDataBySuffix` identity) alongside observable `values`.
   - Added `getCompactTransferables(compact)` and updated `safePostMessage` in `services/bnglWorker.ts` so both `simulate_success` and `run_actions_success` transfer observable and species buffers zero-copy instead of structured-cloning species row objects or copying `compact.values`.

### Playwright UX, Keyboard & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[critical] aria-required-children` on Graph legend (`NetworkAnalysisTab`) + low-contrast `text-slate-400` captions | 16 nodes | **0** | Replaced bare `role="list"` (containing non-listitem spans/divs) with `role="group" aria-label="Graph legend"` and raised caption contrast to `text-slate-600 dark:text-slate-300` in `components/tabs/NetworkAnalysisTab.tsx`. |
| `[serious] label-content-name-mismatch` on `CSV / GDAT` mode button (`ParameterEstimationTab`) | 2 nodes | **0** | Aligned `aria-label` to `"Set import mode to CSV / GDAT"` (matching visible label verbatim) and added `aria-pressed` + `role="group"` to import format toggles in `components/tabs/ParameterEstimationTab.tsx`. |
| `[serious] color-contrast` (`2.63:1`) on empty state & dosing labels (`PKPDTab`) | 1+ nodes | **0** | Raised `text-slate-400`/`text-slate-500` to `text-slate-600 dark:text-slate-300` in `components/tabs/PKPDTab.tsx`. |
| `[moderate] heading-order` (`<h2>` → `<h4>`) in BNGL Syntax Guide (`AboutModal`) | 4 nodes | **0** | Promoted `<h4>Key Concepts</h4>` and `<h4>Example</h4>` to `<h3>` in `components/AboutModal.tsx`. |
| `[moderate] landmark-unique` duplicate `<header>` banner when Model Explorer is open (`Header` + `public/umap.html`) | 2 nodes | **0** | Added distinct `aria-label`s to `<header role="banner">` (`Header.tsx`) and Model Explorer `<header>` / `<main>` (`public/umap.html`). |
| Missing WAI-ARIA Tabs keyboard navigation (`ArrowRight`/`ArrowLeft`/`Home`/`End` + roving `tabIndex`) in `VisualizationPanel` | 4/4 failed | **0/4** | Added roving `tabIndex` and `ArrowRight`/`ArrowLeft`/`Home`/`End` keyboard switching on primary `[role="tablist"]` tabs in `components/VisualizationPanel.tsx`. |
| Unhandled promise rejection when `loadIndraService()` fails or unmounts mid-flight (`DesignerPanelContent`) | Present | **Fixed** | Added `catch` fallback and `isMountedRef` guard in `checkIndraAvailability` in `components/DesignerPanelContent.tsx`. |
| Post-fix Playwright UX/keyboard/axe matrix (`light` & `dark` × `1440x900` & `1280x720`) | 25+ failures | **32/32 PASS (0 failures)** | Verified live across all 4 viewport/theme combinations with 0 console/page errors and 0 overflows. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 24 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 122`, `types: 144 -> 140`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`123/123` files, `1137/1137` tests, including `5/5` in `tests/services/workerResultTransport.spec.ts` and `32/32` in `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.5s`)
- `npm run build:quick && npm run build:verify`: PASS (`index-CxDNGLf4.js` `382.71 kB` / `119.14 kB` gzip; 0 Vite chunk-size warnings)
- `git diff --check origin/main` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-25

- **Branch / Base**: `perf-ux/daily-opt-2026-12-25` targeting `main` (`e57a702d`)
- **Deduplication**: Avoided all files modified by open PR `#1215` (`components/SimulationControls.tsx`, `docs/chaos_audit_log.md`, `tests/ui/SimulationControls.spec.tsx`).

### Tab Chunk Splitting & Large-Trajectory `TimeSeriesChart` Performance (Interleaved Chromium Measurement)

| Metric | Baseline (`origin/main`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| `TrajectoryExplorerTab-*.js` chunk (raw / gzip, Vite build) | 124.35 kB / 35.78 kB | 34.60 kB / 10.99 kB | **-89.75 kB (-72.2% raw) / -24.79 kB (-69.3% gzip)** |
| Live Chromium JS bytes transferred opening `Trajectory Explorer` (3-round median) | 197,167 B | 108,194 B | **-88,973 B (-45.1%)** |
| `ParameterEstimationTab-*.js` chunk (raw / gzip, Vite build) | 35.26 kB / 10.61 kB | 30.20 kB / 8.95 kB | **-5.06 kB (-14.4% raw) / -1.66 kB (-15.6% gzip)** |
| `TimeSeriesChart` 10,000-pt × 8-series initial mount + paint (5-round median) | 335.5 ms | 53.3 ms | **-282.2 ms (-84.1%, 6.29×)** |
| `TimeSeriesChart` 10,000-pt × 8-series 5× legend visibility toggles (5-round median) | 774.4 ms | 156.1 ms | **-618.3 ms (-79.8%, 4.96×)** |
| `TimeSeriesChart` rendered SVG `<path>` segments / string bytes (10,000-pt × 8 series) | 80,000 / 3.54 MB | 8,008 / 354.7 kB | **-90.0% vertices / -90.0% bytes** |

#### Changes
1. **Lazy-load `umap-js` (`+ ml-matrix` / `ml-levenberg-marquardt`) in `TrajectoryExplorerTab` and `petabImport` in `ParameterEstimationTab` (`components/tabs/TrajectoryExplorerTab.tsx`, `components/tabs/ParameterEstimationTab.tsx`)**:
   - Dynamically imported `umap-js` (`90.13 kB` raw / `25.20 kB` gzip) concurrently with `bnglWorkerPool.runEnsemble` only when `ensembleSize > 3`, eliminating eager download/parsing of `ml-matrix` and `umap-js` on tab open or small ensembles (`<= 3` runs).
   - Dynamically imported `services/bngl/petabImport.ts` (`5.71 kB` raw / `2.26 kB` gzip) when switching to or submitting PEtab mode instead of bundling it eagerly into `ParameterEstimationTab`.
2. **Min-max envelope decimation, conditional SVG animation, and stabilized handlers in `TimeSeriesChart` (`components/charts/TimeSeriesChart.tsx`, `tests/ui/ChartDecimationAndPerf.spec.tsx`)**:
   - Applied `decimateChartData` (`DEFAULT_MAX_CHART_POINTS = 1200`) to dense line-only trajectories while slicing to active X zoom bounds (restoring full resolution on zoom) and bypassing decimation whenever scatter observation series are present.
   - Disabled expensive Recharts SVG path animations on large datasets (`>500` rows or `>12` series), hoisted `DEFAULT_MARGIN`, and stabilized event handlers/tick formatters with `useCallback`/`useMemo` so `InlineLegend` (`React.memo`) avoids redundant re-renders.

### Playwright UX, Keyboard & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` interactive post-run views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[serious] color-contrast` on `TimeSeriesChart` scale toolbar (`opacity-80` + `text-slate-400`, `2.1:1` and `4.22:1`) | 6 nodes | **0** | Removed `opacity-80`, raised `Scale` label, zoom hint, tooltip header, and scale buttons to WCAG AA contrast in `components/charts/TimeSeriesChart.tsx`. |
| `[serious] label-content-name-mismatch` on `TimeSeriesChart` `X: LINEAR` / `Y: LINEAR` scale buttons | 4 nodes | **0** | Aligned `aria-label` to start verbatim with visible text (`"X: LINEAR — toggle X-axis scale"`, `"Y: LINEAR — toggle Y-axis scale"`) in `components/charts/TimeSeriesChart.tsx`. |
| Hardcoded dark SVG axis tick/label fills (`#0f172a` / `#334155`) invisible on dark backgrounds in `TimeSeriesChart` & `SteadyStateTab` | Present | **Fixed** | Switched axis labels, ticks, lines, and grid strokes to theme-aware `currentColor` inside `text-slate-700 dark:text-slate-200` containers (`components/charts/TimeSeriesChart.tsx`, `components/tabs/SteadyStateTab.tsx`). |
| `[moderate] heading-order` (`<h4>UMAP inputs</h4>` skipping `<h3>`) in `TrajectoryExplorerTab` results view | 4 views | **0** | Promoted the three results-view section headings (`UMAP inputs`, `Trajectory Clusters`, `Trajectory Overview`) from `<h4>` to `<h3>` in `components/tabs/TrajectoryExplorerTab.tsx`. |
| Missing WAI-ARIA Tabs keyboard navigation (`ArrowRight`/`ArrowLeft`/`Home`/`End` + roving `tabIndex`) in `DesignerPanelContent` (`Local Grammar` / `INDRA NLP` / `INDRA Database`) | 4/4 failed | **0/4** | Added `aria-label="Designer input mode"`, roving `tabIndex`, `ArrowRight`/`ArrowLeft`/`Home`/`End` focus & selection switching, and `role="tabpanel"` wiring in `components/DesignerPanelContent.tsx`. |
| Unfocusable `<div role="tab">` with nested Close `<button>` in `EditorTabBar` | Present | **Fixed** | Replaced `<div role="tab">` with semantic `<nav aria-label="Open model tabs">` containing non-nested `<button>` tabs with `aria-current="page"` and `ArrowRight`/`ArrowLeft`/`Home`/`End` keyboard navigation (`components/workspace/EditorTabBar.tsx`). |
| Post-fix live Playwright + axe interactive matrix (`light` & `dark` × `1440x900` & `1280x720`) | 10+ violations + 4 kbd failures | **0 violations / 0 kbd failures / 0 console errors / 0 overflow** | Verified live across post-simulation Time Courses, Compare, Parameter Scan, Trajectory Explorer, Steady State, PK/PD, Version History, BioModels modal, and Designer Mode. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 8 modified `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 122`, `types: 144 -> 138`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`128/128` files, `1160/1160` tests, including `6/6` in `tests/ui/ChartDecimationAndPerf.spec.tsx` and `37/37` in `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.5s`)
- `npm run build:quick && npm run build:verify`: PASS (`TrajectoryExplorerTab` `34.60 kB` / `10.99 kB` gzip; `ParameterEstimationTab` `30.20 kB` / `8.95 kB` gzip; `index` `383.34 kB` / `119.35 kB` gzip; 0 Vite chunk-size warnings)
- `git diff --check origin/main` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-26

- **Branch / Base**: `perf-ux/daily-opt-2026-12-26` stacked on `perf-ux/daily-opt-2026-12-25` (`bf819534`, PR `#1216`)
- **Deduplication**: Avoided all files modified by open PRs `#1222`, `#1218`, `#1217`, and `#1215` (`components/tabs/ParameterEstimationTab.tsx`, `components/ComparisonPanel.tsx`, `components/EditorPanel.tsx`, `components/tabs/PKPDTab.tsx`, `components/tabs/TemporalAnalysisTab.tsx`, `components/tabs/VersionHistoryTab.tsx`, `components/ParameterPanel.tsx`, `components/SimulationControls.tsx`, `services/analysis/pkpd/PKTemplates.ts`, `services/historical/BehavioralBisection.ts`, `services/visualization/{buildRuleOverlays,compactRuleBuilder,speciesGraphUtils}.ts`, `src/utils/{formatBNGL,bnglManipulation}.ts`).

### Chunk Splitting & Dependency Deduplication (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-25`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| `DesignerPanelContent-*.js` chunk (raw / gzip, Vite build) | 61.70 kB / 17.79 kB | 46.76 kB / 12.70 kB | **-14.94 kB (-24.2% raw) / -5.09 kB (-28.6% gzip)** |
| Live Chromium JS transferred opening Designer Mode (5-round median) | 61,700 B | 46,768 B | **-14,932 B (-24.2%)** |
| `JupyterExportTab-*.js` chunk (raw / gzip, Vite build) | 26.59 kB / 7.78 kB | 6.63 kB / 2.15 kB | **-19.96 kB (-75.1% raw) / -5.63 kB (-72.4% gzip)** |
| Live Chromium JS transferred opening `Jupyter Export` tab (5-round median) | 52,770 B | 32,806 B | **-19,964 B (-37.8%)** |
| `ProfileLikelihoodTab-*.js` chunk (raw / gzip, Vite build) | 32.65 kB / 11.42 kB | 21.14 kB / 7.17 kB | **-11.51 kB (-35.3% raw) / -4.25 kB (-37.2% gzip)** |
| Live Chromium JS transferred opening `Profile Likelihood` tab (5-round median) | 432,146 B | 420,641 B | **-11,505 B (-2.7% incl. shared Recharts; -35.3% tab chunk)** |
| Cold-load `DOMContentLoaded` / interactive (5-round interleaved median) | 39.56 ms / 81.06 ms | 38.47 ms / 78.40 ms | **-1.10 ms / -2.66 ms (parity)** |

#### Changes
1. **Reuse shared `MonacoEditor` in `DesignerPanelContent` and remove duplicate `@monaco-editor/react` (`components/MonacoEditor.tsx`, `components/DesignerPanelContent.tsx`, `package.json`, `package-lock.json`)**:
   - Added optional `ariaLabel` prop to `MonacoEditor` and switched both read-only BNGL preview boxes in `DesignerPanelContent` from `@monaco-editor/react` to the already-bundled `MonacoEditor`, dropping `@monaco-editor/react`, `@monaco-editor/loader`, and `state-local` from the bundle and dependency graph while giving Designer Mode full BNGL Monarch highlighting and automatic light/dark `bngl-light`/`bngl-dark` theme sync.
2. **Lazy-load `jupyterExport` in `JupyterExportTab` and JS `ProfileLikelihood` fallback in `ProfileLikelihoodTab` (`components/tabs/JupyterExportTab.tsx`, `components/tabs/ProfileLikelihoodTab.tsx`)**:
   - Dynamically imported `src/utils/jupyterExport.ts` (`20.20 kB` raw / `5.86 kB` gzip) only when the user clicks Download Analysis Notebook instead of on tab open.
   - Changed static `profileLikelihood` import to `import type` and dynamically imported `services/analysis/ProfileLikelihood.ts` (`11.87 kB` raw / `4.75 kB` gzip) only inside the async JS fallback path when BNG3 is unavailable.

### Playwright UX, Keyboard & Dark-Mode SVG Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` post-run interactive views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| Dark-mode invisible/low-contrast SVG axis ticks & labels in `HeatmapChart` (2D Parameter Scan, `rgb(0,0,0)` on `#0f172a`), `BifurcationTab` (`rgb(51,65,85)` via `chartStyle.ts`), `NetworkAnalysisTab` (`rgb(102,102,102)`), `FIMTab` (`rgb(102,102,102)`), and `FluxAnalysisTab` | 10 reproduced view failures (`6–12` dark SVG text nodes per view) | **0** | Switched `CHART_TICK`/`CHART_AXIS_LABEL_STYLE` (`src/utils/chartStyle.ts`), `HeatmapChart`, `BifurcationTab`, `NetworkAnalysisTab`, `FIMTab`, and `FluxAnalysisTab` SVG axes to theme-aware `currentColor` inside `text-slate-700 dark:text-slate-200` containers. |
| Low-contrast `text-slate-400`/`dark:text-slate-500` metadata & status text in `ParameterScanTab` BNG3 provenance badges, `VerificationTab` (`Not verified`), `NetworkAnalysisTab`, `HeatmapChart` tooltip hint, and collapsed `DesignerPanelContent` header | Present across 5 components | **Fixed** | Raised foreground classes to WCAG AA `text-slate-600 dark:text-slate-300`. |
| Unfocusable `<div onClick>` file/directory rows, hover-only (`hidden group-hover:flex`) row actions, and concatenated `"BNGegfr.bngl"` badge text in `FileNavigator` | Unfocusable tree + hidden keyboard actions | **Fixed** | Replaced clickable row `<div>` with semantic non-nested `<button type="button">` (`aria-expanded`, `aria-current="page"`, `aria-hidden="true"` on decorative file-type badge), exposed row and recent-workspace actions on `group-focus-within`, and added descriptive `aria-label` on `Remove <name> from recents` (`components/workspace/FileNavigator.tsx`). |
| Post-fix live Playwright + axe + dark-SVG interactive matrix (`light` & `dark` × `1440x900` & `1280x720`) | 10 dark-SVG view failures | **0 violations / 0 dark-SVG failures / 0 console errors / 0 overflow** | Verified live across post-simulation ResultsExportDialog, Designer Mode, Network Graph Analysis, Parameter Scan 1D & 2D Heatmap, FIM, Flux Analysis, Verification, Rule Cartoons, Bifurcation, and FileNavigator. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 16 modified `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `dependencies: 0 -> 0`, `exports: 126 -> 121`, `types: 144 -> 138`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`128/128` files, `1162/1162` tests, including `39/39` in `tests/ui/PerfUxAccessibility.spec.tsx` and `8/8` in `tests/ui/LiveAuditUXAndValidation20261223.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.8s`)
- `npm run build:quick && npm run build:verify`: PASS (`108` dist JS chunks, `7` BNG3 WASM artifacts, 0 legacy modules/WASMs, 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-25` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-27

- **Branch / Base**: `perf-ux/daily-opt-2026-12-27` stacked on `perf-ux/daily-opt-2026-12-26` (`093a37a1`, PR `#1223`)
- **Deduplication**: Avoided all files modified by open non-stack PRs `#1230`–`#1224`, `#1222`, `#1218`, `#1217`, and `#1215` (including `components/SimulationControls.tsx`, `components/ExampleGalleryModal.tsx`, `components/tabs/TemporalAnalysisTab.tsx`, `components/tabs/FluxAnalysisTab.tsx`, `components/tabs/NetworkAnalysisTab.tsx`, `components/tabs/ParameterEstimationTab.tsx`, `components/EditorPanel.tsx`, `package.json`, `package-lock.json`).

### Cold-Load WASM Single-Fetch & Startup `gallery-data` Deferral (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-26`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Total cold-load payload transferred (raw / gzip, local origin) | 6,415,151 B / 2,607,785 B | 3,976,236 B / 1,696,917 B | **-2,438,915 B (-38.0% raw) / -910,868 B (-34.9% gzip)** |
| Cold-load BNG3 WASM requests & bytes (`bng3_finite.wasm`, raw / gzip) | 2 reqs (4,656,334 B / 1,773,324 B) | 1 req (2,328,167 B / 886,662 B) | **-1 req (-50.0%) / -2,328,167 B raw (-50.0%) / -886,662 B gzip (-50.0%)** |
| Cold-load JS payload transferred (all `.js`/`.mjs`, raw / gzip) | 1,171,078 B / 341,003 B | 1,059,872 B / 316,749 B | **-111,206 B (-9.5% raw) / -24,254 B (-7.1% gzip)** |
| `gallery-data-*.js` fetched on cold startup (raw / gzip) | 1 req (113,312 B / 24,823 B) | 0 reqs (0 B / 0 B) | **-113,312 B (-100% raw) / -24,823 B (-100% gzip)** |
| Cold-load `DOMContentLoaded` / first plot / `networkidle` (5-round interleaved median, loopback) | 39.60 ms / 1,372.50 ms / 1,496.99 ms | 39.72 ms / 1,370.30 ms / 1,496.90 ms | **+0.12 ms / -2.20 ms / -0.09 ms (parity; eliminates 890 kB gzip redundant download)** |

#### Changes
1. **Single-fetch SHA-256-verified BNG3 WASM instantiation (`services/bng3Loader.ts`, `tests/services/bng3Loader.spec.ts`)**:
   - Returned the verified `{ jsBytes, wasmBytes }` from `verifyAssetDigests` and passed a custom `instantiateWasm` hook to Emscripten's `Module` factory that compiles directly from the already-downloaded, SHA-256-verified `wasmBytes` via `WebAssembly.instantiate` (with explicit error forwarding via `Promise.race` so instantiation failures never hang).
   - Eliminated the duplicate 2.33 MB (`887 kB` gzip) download of `bng3_finite.wasm` on every cold load (and duplicate fetches for `bng3_nf.wasm` and `bng3_interchange.wasm`), closed the TOCTOU window between digest verification and compilation, and avoided a redundant 2.33 MB `ArrayBuffer.slice` copy inside `sha256Hex`.
2. **Defer `113.31 kB` `gallery-data` chunk off cold startup (`services/modelCatalog.ts`, `App.tsx`, `tests/services/modelCatalogStartup.spec.ts`)**:
   - Added manifest-only `resolveDefaultCatalogExample()` and updated `findCatalogExampleByQuery()` to resolve startup models (`AB`, `?model=...`, shared link `modelId`, and Model Explorer selections) directly from the already-fetched RuleHub manifest without importing `src/generated/gallery-data.ts` (falling back to `loadModelCatalog()` only for gallery-only display-name aliases or when the user opens Example Gallery).
   - Updated `App.tsx` startup initialization to use manifest-only resolution with backward-compatible detection for test mocks that only mock `loadModelCatalog`.

### Playwright UX, Keyboard & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` interactive views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[serious] color-contrast` (`3.62:1` / `3.72:1`) on `Key Features` & `Understanding the Plot` labels (`opacity-70`) and `[moderate] heading-order` (skipped `<h5>`) in `HelpSection` across every tab | 3 axe violations per view (`light` & `dark`) | **0** | Removed `opacity-70`, raised label contrast to `text-blue-800 dark:text-blue-200`, replaced skipped `<h5>` headings with `<p>`, and added `type="button"`, `aria-hidden="true"` on decorative icons, and `focus-visible` ring in `components/HelpSection.tsx`. |
| Low-contrast `text-slate-400` (`2.56:1` on white) close button icon missing `type="button"` in shared `Modal` | Present across `AboutModal`, `BioModelsImportModal`, etc. | **Fixed** | Upgraded close icon to `text-slate-600 dark:text-slate-300` (`7.58:1` on white) and added `type="button"` in `components/ui/Modal.tsx`. |
| Missing `role="group"` & `aria-pressed` active-state semantics on 6–7-button layout switchers, low-contrast toolbar captions, and unrevoked Blob export URLs in `ContactMapViewer`, `ARGraphViewer`, and `InfluenceGraphViewer` | 20 layout buttons missing `aria-pressed` across 3 viewers | **0** | Added `role="group" aria-label="Graph layout"`, `aria-pressed={activeLayout === ...}` on all layout buttons, raised toolbar caption contrast to `text-slate-600 dark:text-slate-300`, and revoked PNG/GraphML Blob URLs (`components/ContactMapViewer.tsx`, `components/ARGraphViewer.tsx`, `components/InfluenceGraphViewer.tsx`). |
| Post-fix live Playwright + axe verification matrix (`light` & `dark` × `1440x900` & `1280x720`) | 3+ axe violations per HelpSection view | **0 violations / 0 console errors / 0 overflow** | Verified live across expanded `HelpSection` (`Time Courses` & `What-If Compare`), `AboutModal`, `ContactMapViewer`, `ARGraphViewer`, `InfluenceGraphViewer`, and on-demand `ExampleGalleryModal` lazy loading. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 12 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 121`, `types: 144 -> 138`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`130/130` files, `1170/1170` tests, including `8/8` in `tests/services/bng3Loader.spec.ts`, `2/2` in `tests/services/modelCatalogStartup.spec.ts`, `41/41` in `tests/ui/PerfUxAccessibility.spec.tsx`, and `3/3` in `tests/ui/GraphViewerAccessibility.spec.tsx`)
- `npm run test:full:safe`: PASS (`94/94` files, `936/936` tests)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.6s`)
- `npm run build:quick && npm run build:verify`: PASS (`108` dist JS chunks, `7` BNG3 WASM artifacts, 0 legacy modules/WASMs, 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-26` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-28

- **Branch / Base**: `perf-ux/daily-opt-2026-12-28` stacked on `perf-ux/daily-opt-2026-12-27` (`c6b2d8ab`, PR `#1231`)
- **Deduplication**: Avoided all files modified by open non-stack PRs `#1234`–`#1224`, `#1222`, `#1218`, `#1217`, and `#1215` (including `App.tsx`, `components/EditorPanel.tsx`, `components/tabs/{FIM,ParameterScan,Bifurcation,TrajectoryExplorer,Rules,SobolSensitivity,FluxAnalysis,NetworkAnalysis,ParameterEstimation,PKPD,TemporalAnalysis,VersionHistory}Tab.tsx`, `services/{bng3Loader,bnglWorker}.ts`, `package.json`, `package-lock.json`). A dark-mode `.recharts-tooltip-label` contrast finding in `PKPDTab.tsx` is deferred until `#1218` lands.

### Tab Chunk Splitting & Single-Layout Cytoscape Graph Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-27`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Live Chromium JS transferred opening `Analysis → ABC-SMC` (5-round median) | 94,551 B | 52,718 B | **-41,833 B (-44.2%)** |
| Live Chromium JS transferred opening `Analysis → Profile Likelihood` (5-round median) | 75,735 B | 50,791 B | **-24,944 B (-32.9%)** |
| Live Chromium JS transferred opening `Analysis → Verification` (5-round median) | 60,285 B | 38,405 B | **-21,880 B (-36.3%)** |
| Contact Map Cytoscape mounts & `fcose` layout passes (`10-mol / 18-rule` model) | 2 mounts / 2 layouts | 1 mount / 1 layout | **-1 mount (-50.0%)** |
| Contact Map tab click → settled canvas (`10-mol / 18-rule` model, 5-round median) | 455.9 ms | 432.7 ms | **-23.2 ms (-5.1%)** |
| Cold-load `DOMContentLoaded` / interactive (5-round interleaved median) | 38.88 ms / 77.64 ms | 39.35 ms / 77.83 ms | **+0.47 ms / +0.19 ms (parity)** |

#### Changes
1. **Eliminate double Cytoscape teardown/layout and defer dynamic contact-map snapshots & rule overlays (`components/tabs/ContactMapTab.tsx`, `components/tabs/RegulatoryTab.tsx`, `tests/ui/ContactMapTabPerf.spec.tsx`)**:
   - Waited for the authoritative BNG3 WASM `exportText('contactmap')` / `exportText('regulatory')` JSON response when a registered model source and Web Worker are available (rendering a lightweight loading state while pending and falling back cleanly to local builders on error or in non-worker environments), eliminating duplicate Cytoscape instance teardown and redundant `fcose`/`dagre` layout passes.
   - Deferred `buildContactMapSnapshots(results)` until the user enables `Dynamic` mode (using `speciesHeaders`/`speciesData` presence to render the toggle) and deferred `buildRuleOverlays` to compute only the currently selected rule overlay instead of parsing every rule on mount.
2. **Lazy-load post-run Recharts charts and on-demand `resultsExport` (`components/charts/ABCSMCResultsChart.tsx`, `components/charts/ProfileLikelihoodChart.tsx`, `components/tabs/ABCSMCTab.tsx`, `components/tabs/ProfileLikelihoodTab.tsx`, `components/tabs/VerificationTab.tsx`, `components/tabs/SteadyStateTab.tsx`)**:
   - Split post-run `BarChart` and `LineChart` views out of `ABCSMCTab` and `ProfileLikelihoodTab` behind `React.lazy` + `Suspense`, removing eager `BarChart` (`20.62 kB`), `ReferenceLine` (`3.73 kB`), and `CartesianChart` (`353.06 kB` when uncached) downloads on tab open before running analysis.
   - Switched `ABCSMCTab`, `ProfileLikelihoodTab`, `VerificationTab`, and `SteadyStateTab` to pass an async `getDescriptor` callback to `ResultsExportControl` that dynamically imports `services/resultsExport` (`21.15 kB` raw / `7.43 kB` gzip) only when the user clicks Export.

### Playwright UX, Dark-Mode SVG & Console Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across post-run interactive views & Network viewers) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[serious] color-contrast` on `ABCSMCTab` post-run dark-mode particle pill (`4.39:1`), heading order (`<h4>` under `<h2>`), and dark-mode Recharts SVG ticks (`rgb(102,102,102)` on `#0f172a`) | 1 axe violation + 9 dark SVG ticks | **0** | Upgraded dark pill to `dark:bg-indigo-950/70 dark:text-indigo-200`, promoted post-run card headings to `<h3>`, and switched `ABCSMCResultsChart` ticks/grid/tooltip to theme-aware `currentColor` + Tailwind dark tooltip surface. |
| Dark-mode Recharts SVG ticks (`rgb(102,102,102)` on `#0f172a`) in `ProfileLikelihoodTab` post-run charts & low-contrast `text-red-500` error text | 10+ dark SVG ticks per profile | **0** | Switched `ProfileLikelihoodChart` axes/grid/tooltip to theme-aware `currentColor` + Tailwind dark tooltip and upgraded data-error contrast to `text-red-700 dark:text-red-400`. |
| `[serious] color-contrast` (`3.07:1`) on `VerificationTab` Passed/Failed status badges & remove button | 1 axe violation (light mode) | **0** | Upgraded status text to `text-green-700 dark:text-green-400` / `text-red-700 dark:text-red-400` and added `type="button"` on remove action (`components/tabs/VerificationTab.tsx`). |
| Unreadable dark-mode Contact Map molecule labels (`#ffffff` on `#D2D2D2`, `1.53:1` contrast) & stale theme on live toggle | `rgb(255,255,255)` on `rgb(210,210,210)` | **`rgb(255,255,255)` on `rgb(51,65,85)` (`10.3:1`)** | Darkened dark-mode molecule fill to `#334155` (`dark:bg-slate-700` legend swatch) and added `MutationObserver` on `documentElement` class so live light/dark toggles restyle Cytoscape in place (`components/ContactMapViewer.tsx`). |
| Cytoscape deprecation & invalid-endpoint console warnings in `InfluenceGraphViewer` (`width/height: 'label'` + `(0,0)` preset initial frame) | 4 warnings across light & dark | **0 warnings** | Replaced `'label'` sizing with numeric label-length functions (`getInfluenceGraphNodeStyles`), added `edge:loop` arc style, and initialized Cytoscape directly with non-animated `circle` layout (`components/InfluenceGraphViewer.tsx`). |
| Post-fix live deep Playwright + axe + dark-SVG + console audit | 3 view findings + 4 console warnings | **0 findings / 0 console warnings / 0 overflow** | Verified live across post-run `ABCSMCTab`, `ProfileLikelihoodTab`, `VerificationTab`, `SteadyStateTab`, `ContactMapTab` (Rule Overlay + Dynamic), `InfluenceGraphViewer`, `BioModelsImportModal`, and `ExperimentalDataPanel`. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 14 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 121`, `types: 144 -> 138`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`131/131` files, `1178/1178` tests, including `tests/ui/ContactMapTabPerf.spec.tsx`, `tests/contact-map-styles.spec.ts`, `tests/ui/GraphViewerAccessibility.spec.tsx`, and `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.5s`)
- `npm run build:quick && npm run build:verify`: PASS (`110` dist JS chunks, `7` BNG3 WASM artifacts, 0 legacy modules/WASMs, 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-27` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-29

- **Branch / Base**: `perf-ux/daily-opt-2026-12-29` stacked on `perf-ux/daily-opt-2026-12-28` (`d604e7a8`, PR `#1235`)
- **Deduplication**: Avoided all files modified by open non-stack PRs `#1242`, `#1238`–`#1236`, `#1234`–`#1232`, `#1230`–`#1224`, `#1222`, `#1218`, `#1217`, and `#1215` (including `App.tsx`, `components/EditorPanel.tsx`, `components/ResultsChart.tsx`, `components/ShareModal.tsx`, `components/SimulationControls.tsx`, `components/tabs/{ABCSMC,Bifurcation,FIM,FluxAnalysis,NetworkAnalysis,PKPD,ParameterEstimation,ParameterScan,ProfileLikelihood,Rules,SobolSensitivity,TemporalAnalysis,TrajectoryExplorer,VersionHistory}Tab.tsx`, `services/visualization/{applyCytoscapeRuleOverlay,buildRuleOverlays,compactRuleBuilder,speciesGraphUtils}.ts`, `services/{bng3Loader,bnglWorker,parseBNGL}.ts`, `package.json`, `package-lock.json`).

### Graph & Cartoon Tab Lazy-Loading Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-28`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Live Chromium non-Cytoscape JS transferred opening `Network → Contact Map` (5-round median) | 61,103 B | 25,217 B | **-35,886 B (-58.7%)** |
| Live Chromium total JS transferred opening `Network → Contact Map` incl. Cytoscape + `fcose` (5-round median) | 650,991 B | 615,034 B | **-35,957 B (-5.5%)** |
| `ContactMapTab-*.js` chunk (raw / gzip, Vite build) | 31.14 kB / 9.95 kB | 25.06 kB / 7.91 kB | **-6.08 kB (-19.5% raw) / -2.04 kB (-20.5% gzip)** |
| Live Chromium total JS transferred opening `Network → Regulatory` incl. `cytoscape-dagre` (5-round median) | 68,026 B | 60,064 B | **-7,962 B (-11.7%)** |
| `RegulatoryTab-*.js` chunk (raw / gzip, Vite build) | 22.21 kB / 7.69 kB | 14.25 kB / 4.60 kB | **-7.96 kB (-35.8% raw) / -3.09 kB (-40.2% gzip)** |
| Live Chromium direct-open JS transferred opening `Analysis → Rule Cartoons` (total / tab-only, 5-round median) | 76,416 B / 51,684 B | 71,398 B / 46,737 B | **-5,018 B (-6.6%) / -4,947 B (-9.6%)** |
| `CartoonTab-*.js` chunk (raw / gzip, Vite build) | 14.89 kB / 4.35 kB | 9.95 kB / 3.37 kB | **-4.94 kB (-33.2% raw) / -0.98 kB (-22.5% gzip)** |
| Cold-load `DOMContentLoaded` / interactive (5-round interleaved median) | 44.82 ms / 26.80 ms | 45.19 ms / 27.05 ms | **+0.37 ms / +0.25 ms (parity)** |

#### Changes
1. **Lazy-load fallback graph builders, overlays, and GraphML exporters (`components/tabs/ContactMapTab.tsx`, `components/ContactMapViewer.tsx`, `components/tabs/RegulatoryTab.tsx`, `components/ARGraphViewer.tsx`, `components/InfluenceGraphViewer.tsx`)**:
   - Dynamically imported `contactMapBuilder`, `buildRuleOverlays`, `dynamicContactMap`, and `ruleIdentity` in `ContactMapTab` only when BNG3 fallback, Rule Overlay selection, or Dynamic mode is actually needed — keeping `SpeciesGraph` (`17.09 kB`), `SpeciesGraphParser` (`5.66 kB`), `speciesGraphUtils` (`3.98 kB`), and `buildRuleOverlays` (`2.96 kB`) off the initial Contact Map load path.
   - Dynamically imported `applyCytoscapeRuleOverlay` and `applyCytoscapeDynamicOverlay` inside `ContactMapViewer` only when a rule overlay or dynamic snapshot is activated, and switched `escapeXml` imports in `ContactMapViewer` and `InfluenceGraphViewer` from `services/historical` to `services/bngl/xmlUtils`.
   - Dynamically imported `arGraphBuilder` + `ruleIdentity` in `RegulatoryTab` only on fallback when BNG3 is unavailable/empty, and dynamically imported `arGraphExporter` in `ARGraphViewer` only when clicking `yED` export.
2. **Lazy-load Compact Rules panel and defer `buildCompactRule` (`components/CompactRulesPanel.tsx`, `components/tabs/CartoonTab.tsx`, `tests/ui/CartoonTabPerf.spec.tsx`)**:
   - Extracted `CompactRulesPanel` behind `React.lazy` + `Suspense` with controlled sub-tab state in `CartoonTab` so neither `CompactRuleVisualization` nor `buildCompactRule` downloads or runs until the user switches to the `Compact Rules` sub-tab.

### Playwright UX, Contrast & Live Dark-Mode Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` interactive views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[serious] color-contrast` (`2.47:1`) on `CompactRuleVisualization` operation badges (`bg-emerald-500`, `bg-rose-500`, `bg-sky-500`, `bg-violet-500` with `#ffffff` text) | 2 axe violations per rule card (`light` & `dark`) | **0** | Upgraded operation badges to WCAG AA `>= 6:1` `bg-emerald-700`, `bg-rose-700`, `bg-sky-700`, `bg-violet-700` (with `text-white`) and raised muted metadata labels to `text-slate-600 dark:text-slate-300` (`components/CompactRuleVisualization.tsx`). |
| `[serious] color-contrast` (`4.36:1`) on `DesignerPanelContent` invalid Logic Parser error cards (`text-red-600` on `bg-red-50`) & `opacity-70` sentence-type headers | 1 axe violation (`light 1280x720`) | **0** | Upgraded invalid error text to `text-red-700 dark:text-red-300` (`>= 6.2:1`) and replaced `opacity-70` with explicit `text-slate-700 dark:text-slate-200` (`components/DesignerPanelContent.tsx`). |
| Stale `ARGraphViewer` Cytoscape canvas & legend on live light ↔ dark toggle, low-contrast legend arrow badges (`2.32:1` `#fff` on `#AAAAAA` light / `2.56:1` `#fff` on `#94a3b8` dark), and uncancelled post-layout timers | Stale dark canvas + 2 low-contrast arrow swatches | **0** | Extracted `getARGraphStyles(isDark)`, added `MutationObserver` on `documentElement` class to restyle Cytoscape in place on live toggle, replaced inline legend arrow colors with WCAG AA `bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-900` / `bg-slate-600 text-white`, and tracked/cleared all `requestAnimationFrame`/`setTimeout` handles on unmount (`components/ARGraphViewer.tsx`). |
| Post-fix live Playwright + axe + dark-SVG + live theme toggle matrix (`light` & `dark` × `1440x900` & `1280x720`) | 3 reproduced UX/a11y defects | **0 violations / 0 dark-SVG failures / 0 console errors / 0 overflow** | Verified live across Time Courses, Contact Map + Rule Overlay, Regulatory + live light/dark toggle, Designer with invalid sentence, CheatsheetModal, and rich multi-rule Rule Cartoons & Compact Rules. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 15 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 121`, `types: 144 -> 138`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`132/132` files, `1182/1182` tests, including `tests/ui/ContactMapTabPerf.spec.tsx`, `tests/ui/CartoonTabPerf.spec.tsx`, `tests/ui/GraphViewerAccessibility.spec.tsx`, `tests/ui/PerfUxAccessibility.spec.tsx`, `tests/ARGraphViewer.spec.tsx`, `tests/regulatoryTab.ui.spec.tsx`) + `tests/regulatoryTab.spec.tsx` (`1/1`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.7s`)
- `npm run build:quick && npm run build:verify`: PASS (`117` dist JS chunks, `7` BNG3 WASM artifacts, 0 legacy modules/WASMs, 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-28` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-30

- **Branch / Base**: `perf-ux/daily-opt-2026-12-30` stacked on `perf-ux/daily-opt-2026-12-29` (`0c29489a`, PR `#1243`)
- **Deduplication**: Avoided all files modified by open non-stack PRs `#1246`–`#1244`, `#1242`, `#1238`–`#1236`, `#1234`–`#1232`, `#1230`–`#1224`, `#1222`, `#1218`, `#1217`, and `#1215` (including `App.tsx`, `components/EditorPanel.tsx`, `components/ResultsChart.tsx`, `components/ShareModal.tsx`, `components/SimulationControls.tsx`, `components/tabs/{ABCSMC,Bifurcation,FIM,FluxAnalysis,NetworkAnalysis,PKPD,ParameterEstimation,ParameterScan,ProfileLikelihood,Rules,SobolSensitivity,TemporalAnalysis,TrajectoryExplorer,Verification,VersionHistory}Tab.tsx`, `services/visualization/{applyCytoscapeRuleOverlay,buildRuleOverlays,compactRuleBuilder,speciesGraphUtils}.ts`, `services/{bng3Loader,bnglWorker,parseBNGL}.ts`, `package.json`, `package-lock.json`).

### Influence Graph, Designer Mode & Steady State Chunk-Splitting Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-29`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Live Chromium non-Cytoscape JS transferred opening `Network → Influence` (5-round median) | 44,158 B | 14,809 B | **-29,349 B (-66.5%)** |
| Live Chromium JS transferred opening `Designer Mode` (5-round median) | 46,792 B | 32,007 B | **-14,785 B (-31.6%)** |
| `DesignerPanelContent-*.js` chunk (raw / gzip, Vite build) | 46.79 kB / 12.70 kB | 32.00 kB / 9.53 kB | **-14.79 kB (-31.6% raw) / -3.17 kB (-25.0% gzip)** |
| `SteadyStateTab-*.js` chunk (raw / gzip, Vite build; `BarChart` `20.61 kB` deferred when no results exist) | 6.87 kB / 2.92 kB | 6.10 kB / 2.60 kB | **-0.77 kB (-11.2% raw) / -0.32 kB (-11.0% gzip)** |
| Main entry chunk `index-*.js` (raw / gzip, Vite build) | 383.68 kB / 119.42 kB | 382.66 kB / 118.85 kB | **-1.02 kB (-0.3% raw) / -0.57 kB (-0.5% gzip)** |
| Cold-load `DOMContentLoaded` / interactive (5-round interleaved median) | 43.24 ms / 79.34 ms | 44.51 ms / 80.21 ms | **+1.27 ms / +0.87 ms (parity)** |

#### Changes
1. **Extract BNG3-first `InfluenceGraphTab` with deferred local fallback (`components/tabs/InfluenceGraphTab.tsx`, `components/VisualizationPanel.tsx`, `components/VisualizationPanelSecondaryTabs.tsx`, `tests/ui/InfluenceGraphTabPerf.spec.tsx`)**:
   - Moved ~115 lines of `rinf` + local influence graph orchestration out of the main entry chunk (`VisualizationPanel.tsx`) into a lazy `InfluenceGraphTab` chunk.
   - Waits for BNG3 WASM `exportText('rinf', ...)` when a Web Worker and model source are available, dynamically importing `buildRuleOverlays` + `computeInfluence` (and their transitive `SpeciesGraph` / `SpeciesGraphParser` / `speciesGraphUtils` chunks totaling `32.4 kB`) only on fallback — eliminating `29.3 kB` (`-66.5%`) of wasted JS transfer and preventing double Cytoscape mounts.
2. **Lazy-load `SteadyStateBarChart` and `DesignerIndraPanel` (`components/charts/SteadyStateBarChart.tsx`, `components/tabs/SteadyStateTab.tsx`, `components/DesignerIndraPanel.tsx`, `components/DesignerPanelContent.tsx`)**:
   - Split Recharts `BarChart` out of `SteadyStateTab` behind `React.lazy` + `Suspense` so `BarChart` (`20.61 kB`) is not fetched when opening Steady State before results exist, and replaced the default Recharts tooltip with a dark-safe `SteadyStateTooltip`.
   - Split `INDRA NLP`, `INDRA Database`, and `INDRA Guide` UI + handlers (`15.55 kB` raw / `4.36 kB` gzip) into `DesignerIndraPanel.tsx` behind `React.lazy` + `Suspense`, cutting initial `Designer Mode` JS transfer by `-31.6%` (`-14.79 kB` raw / `-25.0%` gzip).

### Playwright UX, Live Theme Sync & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` interactive views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| Stale `InfluenceGraphViewer` Cytoscape canvas (and `HeatmapChart` cell borders) on live light ↔ dark toggle because `useTheme()` kept unshared per-component state | `1852/3 → 1852/3` px (0% updated) | **`1852/3 → 0/1851` px (`1440×900`) & `2043/5 → 0/2042` px (`1280×720`)** | Synchronized `hooks/useTheme.ts` across all mounted consumers via shared listeners + `MutationObserver`, extracted `getInfluenceGraphStyles(isDark)`, and restyled `InfluenceGraphViewer` in place via `cy.style(...).update()` without destroying layout/zoom. |
| Unreadable dark-mode `SteadyStateTab` bar-chart tooltip (`#e2e8f0` label on `#ffffff` default Recharts tooltip, `1.3:1` contrast) & invisible dark hover cursor | `rgb(255,255,255)` bg + `slate-200` label | **Dark `bg-slate-800` + `text-slate-100` tooltip & `currentColor` hover cursor** | Implemented custom `SteadyStateTooltip` and theme-aware `cursor={{ fill: 'currentColor', fillOpacity: 0.08 }}` in `components/charts/SteadyStateBarChart.tsx`, and raised muted captions in `SteadyStateTab.tsx` to `text-slate-600 dark:text-slate-300`. |
| WCAG 2.5.3 `label-content-name-mismatch` on `InfluenceGraphViewer` `"Clear selection"` button (`aria-label="Clear node selection"`), missing `type="button"` on toolbar/header controls, and hover-only `Tooltip` | Present across 4 components | **Fixed** | Aligned accessible name to `aria-label="Clear selection of rule node"` + `type="button"` (`InfluenceGraphViewer.tsx`), added explicit `type="button"` in `Header.tsx` and `VisualizationPanel.tsx`, and added `group-focus-within:opacity-100` in `components/ui/Tooltip.tsx`. |
| Post-fix live Playwright + axe + canvas + dark-tooltip verification matrix (`light` & `dark` × `1440x900` & `1280x720`) | 2 live dark-mode defects + 1 a11y mismatch | **4/4 PASS (0 axe violations / 0 console errors / 0 overflow)** | Verified live across Influence Graph live light↔dark canvas toggle, Steady State post-run hover tooltip, and Designer Mode INDRA NLP + INDRA Guide modal. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 16 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 121`, `types: 144 -> 139`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`133/133` files, `1186/1186` tests, including `tests/ui/InfluenceGraphTabPerf.spec.tsx`, `tests/hooks/useTheme.spec.ts`, `tests/ui/GraphViewerAccessibility.spec.tsx`, and `tests/ui/PerfUxAccessibility.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.6s`)
- `npm run build:quick && npm run build:verify`: PASS (`119` dist JS chunks, `7` BNG3 WASM artifacts, 0 legacy modules/WASMs, 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-29` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2026-12-31

- **Branch / Base**: `perf-ux/daily-opt-2026-12-31` stacked on `perf-ux/daily-opt-2026-12-30` (`2ebdfe9e`, PR `#1247`)
- **Deduplication**: Avoided all files modified by open non-stack PRs `#1251`–`#1248`, `#1246`–`#1244`, `#1242`, `#1238`–`#1236`, `#1234`–`#1232`, `#1230`–`#1224`, `#1222`, `#1218`, `#1217`, and `#1215` (including `App.tsx`, `components/{BioModelsSearch,ComparisonPanel,EditorPanel,ExampleGalleryModal,ExpressionInputPanel,InfluenceGraphViewer,ParameterPanel,ResultsChart,SemanticSearchInput,ShareModal,SimulationControls,VisualizationPanel}.tsx`, all modified `components/tabs/*`, `components/workspace/FileNavigator.tsx`, `services/{BnglWorkerPool,bng3Loader,bnglService,bnglWorker,parseBNGL}.ts`, `services/visualization/{applyCytoscapeRuleOverlay,buildRuleOverlays,compactRuleBuilder,computeInfluence,influenceGraph,ruleOverlay,speciesGraphUtils}.ts`, `services/workspace/{autoSaveController,workspaceManager}.ts`, `package.json`, and `package-lock.json`).

### INDRA Bundle & Cold-Load Hydration Performance (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-30`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| `indra-*.js` chunk (raw / gzip, Vite build) | 45.18 kB / 15.54 kB | 10.35 kB / 4.07 kB | **-34.83 kB (-77.1% raw) / -11.47 kB (-73.8% gzip)** |
| Live Chromium INDRA-specific JS transferred (`Designer Mode → INDRA NLP → Process with INDRA`, 5-round median) | 97,439 B (4 chunks: `DesignerIndraPanel`, `indra`, `SpeciesGraph`, `safeExpressionEvaluator`) | 25,830 B (2 chunks: `DesignerIndraPanel`, `indra`) | **-71,609 B (-73.5%, -2 HTTP chunks)** |
| Total production JS bundle (Vite build, raw / gzip) | 2,608.68 kB / 816.34 kB (117 chunks) | 2,574.08 kB / 804.69 kB (116 chunks) | **-34.60 kB raw / -11.65 kB gzip (-1 chunk)** |
| Live Chromium cold-load JS transferred (5-round interleaved median) | 1,031,221 B (`workspaceManager` eager) | 999,467 B (`workspaceManager` deferred) | **-31,754 B (-3.1% total; -100% of `workspaceManager` 32.23 kB / 8.38 kB gzip)** |
| Cold-load `DOMContentLoaded` / `load` (5-round interleaved median) | 45.31 ms / 45.34 ms | 43.38 ms / 43.95 ms | **-1.93 ms / -1.39 ms (faster)** |

#### Changes
1. **Replace `parseBNGLRegexDeprecated` import in `indraModelPrep` with a lightweight block extractor (`services/bngl/indraModelPrep.ts`, `tests/indra/indraModelPrep.spec.ts`)**:
   - `indraModelPrep.ts` was the sole browser-side caller importing `services/parseBNGL.ts`, pulling `parseBNGL.ts`, `BNGLParser.ts`, `actionParser.ts`, `RxnRuleOps.ts`, `RxnRule.ts`, plus transitive `SpeciesGraph` (`17.09 kB`) and `safeExpressionEvaluator` (`19.61 kB`) chunks into the INDRA flow.
   - Implemented an exact, self-contained `molecule types` / `seed species` block extractor matching molecule-type completion, compartment/constant prefixes, numeric vs expression initial concentrations, and observable name deduplication — shrinking `indra-*.js` by `-77.1%` raw (`-73.8%` gzip) and cutting live INDRA JS transfer by `-71.6 kB` (`-73.5%`).
2. **Defer `workspaceManager` cold-load hydration when no persisted workspace exists (`src/hooks/useWorkspace.ts`, `tests/hooks/useWorkspace.spec.tsx`)**:
   - Checked `localStorage.getItem('bng-workspace-settings')` and `indexedDB.databases()` for `bng-playground-workspace-db` (failing open if `indexedDB.databases()` is unsupported) before importing `workspaceManager.js` (`32.23 kB` raw / `8.38 kB` gzip) on idle startup.
   - Added a ready-listener hook so first-time workspace actions (`openLocalFolder`, `createBrowserProject`, `openScratchTab`, etc.) load, initialize, and attach live snapshots/notices transparently.

### Playwright UX, Dark-Mode & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` interactive views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| Hardcoded bright `#eee` SVG cell borders in dark-mode `FIMHeatmap` (correlation & Fisher Information heatmaps) | `stroke="#eee"` on `#0f172a` (`16/16` cells) | **`stroke="#334155"` in dark / `#eee` in light (live-synced)** | Connected `components/FIMHeatmap.tsx` to shared `useTheme()` so heatmap borders match `HeatmapChart` and update immediately on light ↔ dark toggle. |
| Unreadable dark-mode yED GraphML export in `ContactMapViewer` (`#000000` black labels on `#1e293b` dark-slate component fills, `1.4:1` contrast) | `['#D2D2D2', '#1e293b']` + `#000000` text | **`['#D2D2D2', '#FFFFFF']` + `#000000` text** | Always export the legible light-canvas yED palette (`#FFFFFF` component, `#eef2ff` compartment) matching `#000000` labels in `components/ContactMapViewer.tsx`. |
| Missing `type="button"` default on shared `Button` primitive (16–29 visible buttons per view, plus literal `" undefined"` class suffix) and `CheatsheetModal` close button | `16` initial / `2` CheatsheetModal | **`9` initial / `0` CheatsheetModal (`-100%` of `<Button>` & CheatsheetModal)** | Defaulted `type = 'button'` (preserving explicit `type="submit"`/`"reset"`) and guarded optional `className` in `components/ui/Button.tsx`; added `type="button"` on `CheatsheetModal.tsx` close icon. |
| Low-contrast `MoleculeGlyph` bond-requirement markers (`text-slate-400` on white, `2.54:1`) & light-mode context site badges (`text-slate-500` on `bg-slate-100`, `4.20:1`) | Fails WCAG AA (`< 4.5:1`) | **`text-slate-600 dark:text-slate-300` (`7.0:1`) & `text-slate-700` (`>10:1`)** | Upgraded light/dark contrast and removed duplicate dark background classes in `components/MoleculeGlyph.tsx`. |
| Post-fix live Playwright + axe verification matrix (`light` & `dark` × `1440x900` & `1280x720`) | 4 reproduced UX/dark-mode/a11y defects | **4/4 PASS (0 axe violations / 0 console errors / 0 overflow)** | Verified live across initial load, FIM post-run heatmaps, Contact Map yED GraphML downloads, Designer CheatsheetModal, and Rule Cartoons. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 10 modified/created `.ts`/`.tsx` files: PASS (0 errors)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 119`, `types: 144 -> 139`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`136/136` files, `1195/1195` tests, including `tests/indra/indraModelPrep.spec.ts`, `tests/hooks/useWorkspace.spec.tsx`, and `tests/ui/PerfUx20261231.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.8s`)
- `npm run build:quick && npm run build:verify`: PASS (`118` dist JS chunks, `7` BNG3 WASM artifacts, 0 legacy modules/WASMs, 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-30` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)


## 2027-01-01

- **Branch / Base**: `perf-ux/daily-opt-2027-01-01` stacked on `perf-ux/daily-opt-2026-12-31` (`d08aece4`, PR `#1252`)
- **Deduplication**: Avoided all files modified by open non-stack PRs `#1257`, `#1253`, `#1251`–`#1248`, `#1246`–`#1244`, `#1242`, `#1237`–`#1236`, `#1234`–`#1232`, `#1226`–`#1224`, and `#1222` (including `App.tsx`, `components/{BioModelsSearch,EditorPanel,ExampleGalleryModal,ExpressionInputPanel,InfluenceGraphViewer,ParameterPanel,ResultsChart,SemanticSearchInput,ShareModal,SimulationControls,VisualizationPanel,VisualizationPanelSecondaryTabs}.tsx`, all open-PR-modified `components/tabs/*`, `components/workspace/FileNavigator.tsx`, `services/{bng3Loader,bnglService,bnglWorker,parseBNGL,resultsExport}.ts`, `services/historical/ModelVersionTracker.ts`, `services/visualization/*`, `services/workspace/*`, and `types/engine.ts`).

### Tab Chunk Splitting & Historical Barrel Decoupling (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2026-12-31`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Live Chromium JS transferred opening `What-If Compare` (cold, before first sim, 5-round median) | 456,923 B (13 chunks incl. `TimeSeriesChart`, `CartesianChart`, `resultsExport`) | 30,564 B (2 chunks: `VisualizationPanelSecondaryTabs`, `ComparisonPanel`) | **-426,359 B (-93.3%, -11 HTTP chunks)** |
| Live Chromium JS transferred opening `What-If Compare` (post-sim, Recharts cached, 5-round median) | 81,098 B | 30,564 B | **-50,534 B (-62.3%)** |
| `ComparisonPanel-*.js` chunk (raw / gzip, Vite build) | 7.95 kB / 2.98 kB | 6.06 kB / 2.45 kB | **-1.89 kB (-23.8% raw) / -0.53 kB (-17.8% gzip)** |
| Live Chromium JS transferred opening `Version History` (5-round median) | 14,156 B | 12,394 B | **-1,762 B (-12.4%)** |
| `VersionHistoryTab-*.js` chunk (raw / gzip, Vite build) | 14.15 kB / 4.78 kB | 12.39 kB / 4.01 kB | **-1.76 kB (-12.4% raw) / -0.77 kB (-16.1% gzip)** |
| Cold-load `DOMContentLoaded` / interactive (5-round interleaved median) | 39.17 ms / 74.01 ms | 40.05 ms / 74.03 ms | **+0.88 ms / +0.02 ms (parity)** |

#### Changes
1. **Lazy-load `ComparisonResultsView` (Recharts `TimeSeriesChart` + `resultsExport`) out of `ComparisonPanel` (`components/ComparisonPanel.tsx`, `components/ComparisonResultsView.tsx`)**:
   - Split the post-run chart, legend bar, and `ResultsExportControl` descriptor builder into `React.lazy` `ComparisonResultsView` (`3.75 kB` raw / `1.63 kB` gzip), deferring `TimeSeriesChart`, Recharts (`CartesianChart`/`Line`/`Scatter`/`ReferenceArea`/`Symbols`), `resultsExport` (`21.15 kB`), and `download` (`1.39 kB`) until a comparison actually runs.
   - Memoized `differenceArtifact` independently of `visibleObservables`, replaced per-row `Object.fromEntries` loops with direct object allocation, stabilized `handleToggleObservable` / `handleIsolateObservable` via `useCallback`, and upgraded error/empty-state contrast (`role="alert"`, `text-red-700 dark:text-red-300`, `text-slate-600 dark:text-slate-300`).
2. **Decouple `VersionHistoryTab`, `versionHistoryStore`, and `FigureCompositor` from the `services/historical` barrel and lazy-load `BehavioralBisection` (`components/tabs/VersionHistoryTab.tsx`, `services/versionHistoryStore.ts`, `src/services/figure/FigureCompositor.ts`)**:
   - Dynamically imported `services/historical/BehavioralBisection` (`2.36 kB` raw / `1.09 kB` gzip) inside `handleBisect` (only invoked when clicking `Find Causing Edit` with >=3 versions), switched direct imports to `ModelVersionTracker` and `services/bngl/xmlUtils`, removed the empty `historical-*.js` chunk, and replaced `any` state/catch annotations with strict `BisectionResult | null` and `unknown`.

### Playwright UX, Keyboard & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` interactive views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[serious] color-contrast` across 5 Monaco `bngl-light` syntax tokens (`string.state` `#DAA520` `2.24:1`, `keyword.modifier` `#FF8C00` `2.33:1`, `operator.arrow` `#FF4500` `3.44:1`, `variable.compartment` `#9370DB` `3.76:1`, `type.molecule` `#2E8B57` `4.25:1`) | up to 16 axe violations per model | **0** | Darkened `bngl-light` tokens to `>= 5.02:1` on `#FFFFFF` (`>= 4.58:1` on highlighted lines) and raised `bngl-dark` tokens to `>= 6.45:1` on `#0F172A` (`>= 5.29:1` on `#1E293B`) in `src/utils/monacoBnglSetup.ts`. |
| `[serious] color-contrast` in `VersionHistoryTab` semantic diff cards (`text-green-600` on `bg-green-50` `3.07:1`, `text-red-600` `4.36:1`, `text-amber-600` `3.06:1`, missing dark class on bisection count) & missing `type="button"` / `aria-current` on timeline buttons | 6 axe violations per diff view | **0** | Upgraded diff foregrounds to `text-green-800`/`text-red-800`/`text-amber-800` (`dark:*-300`), raised muted captions to `text-slate-600 dark:text-slate-300`, and added `type="button"` + `aria-current` on timeline buttons (`components/tabs/VersionHistoryTab.tsx`). |
| Missing WAI-ARIA roving `tabIndex`, hardcoded colliding `id="tab-0"`/`tabpanel-0`, and duplicate `<nav aria-label="Tabs" role="tablist">` landmark in shared `Tabs` primitive | `Tab` stopped on inactive tabs (`Rule Cartoons` → `Compact Rules`); duplicate `<nav>` landmark | **Fixed (`tabIndex` 0/-1, `useId()` IDs, `<div role="tablist">`)** | Added `useId()` prefix, roving `tabIndex={isActive ? 0 : -1}`, `<div role="tablist" aria-label={ariaLabel}>`, and raised inactive tab contrast to `text-slate-600 dark:text-slate-300` in `components/ui/Tabs.tsx`. |
| Post-fix live Playwright + axe + keyboard matrix (`light` & `dark` × `1440x900` & `1280x720`) | 22+ axe violations + broken Tab roving focus | **4/4 PASS (0 axe violations / 0 console or page errors / 0 overflow)** | Verified live across multi-token Monaco BNGL models, `VersionHistoryTab` semantic diffs, `ComparisonPanel` post-run + export, and `CartoonTab` keyboard navigation. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 8 modified/created `.ts`/`.tsx` files: PASS (0 errors, 0 warnings)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 120`, `types: 144 -> 143`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`137/137` files, `1198/1198` tests, including `tests/ui/PerfUx20270101.spec.tsx`, `tests/ui/ComparisonPanel.spec.tsx`, `tests/ui/ScanResults.spec.tsx`, and `tests/ui/VersionHistoryRestore.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.5s`)
- `npm run build:quick && npm run build:verify`: PASS (`119` dist JS chunks, `7` BNG3 WASM artifacts, 0 legacy modules/WASMs, 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2026-12-31` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)



## 2027-01-02

- **Branch / Base**: `perf-ux/daily-opt-2027-01-02` stacked on `perf-ux/daily-opt-2027-01-01` (`1ee61906`, PR `#1258`)
- **Deduplication**: Avoided every file touched by open `fix/daily-redteam-*` PRs (`#1259`, `#1251`, `#1248`, `#1244`, `#1236`, `#1232`, `#1224`, `#1217`) and recent `fix/live-audit-2027-01-01` / `fix/chaos-audit-2027-01-01` PRs (`#1261`, `#1260`).

### Analysis Tab & Gallery Chunk Splitting (Interleaved 5-Round Chromium Measurement)

| Metric | Baseline (`perf-ux/daily-opt-2027-01-01`) | Candidate | Delta |
| --- | ---: | ---: | ---: |
| Live Chromium JS transferred opening `Global Sensitivity (Sobol)` (total / non-shared, 5-round median) | 105,737 B / 81,237 B | 37,970 B / 13,528 B | **-67,767 B (-64.1% total) / -67,709 B (-83.3% tab-specific)** |
| `SobolSensitivityTab-*.js` chunk (raw / gzip, Vite build) | 16.57 kB / 5.28 kB | 11.41 kB / 3.87 kB | **-5.16 kB (-31.1% raw) / -1.41 kB (-26.7% gzip)** |
| Live Chromium JS transferred opening `Bifurcation Analysis` (total / non-shared, 5-round median) | 83,376 B / 58,876 B | 35,468 B / 11,026 B | **-47,908 B (-57.5% total) / -47,850 B (-81.3% tab-specific)** |
| `BifurcationTab-*.js` chunk (raw / gzip, Vite build) | 18.17 kB / 5.77 kB | 10.30 kB / 3.73 kB | **-7.87 kB (-43.3% raw) / -2.04 kB (-35.4% gzip)** |
| Live Chromium JS transferred opening `Local Sensitivity (FIM)` (total / non-shared, 5-round median) | 65,392 B / 40,892 B | 33,928 B / 9,486 B | **-31,464 B (-48.1% total) / -31,406 B (-76.8% tab-specific)** |
| `FIMTab-*.js` chunk (raw / gzip, Vite build) | 17.90 kB / 5.61 kB | 9.26 kB / 3.42 kB | **-8.64 kB (-48.3% raw) / -2.19 kB (-39.0% gzip)** |
| Live Chromium JS transferred opening `Models` Gallery (total / non-catalog-data, 5-round median) | 144,531 B / 31,219 B | 135,980 B / 22,668 B | **-8,551 B (-5.9% total) / -8,551 B (-27.4% non-data JS)** |
| `ExampleGalleryModal-*.js` chunk (raw / gzip, Vite build) | 17.61 kB / 6.38 kB | 14.60 kB / 5.50 kB | **-3.01 kB (-17.1% raw) / -0.88 kB (-13.7% gzip)** |
| Cold-load `DOMContentLoaded` / `domInteractive` (5-round interleaved median) | 41.83 ms / 27.26 ms | 40.03 ms / 25.87 ms | **-1.80 ms / -1.39 ms (parity)** |

#### Changes
1. **Lazy-load `SobolResultsView` (`components/tabs/SobolSensitivityTab.tsx`, `components/charts/SobolResultsView.tsx`)**:
   - Split the post-run Recharts `BarChart`/`Legend`/`ReferenceLine`/`Cell` visualization, S1/ST summary cards, and `ResultsExportControl` + `createStructuredAnalysisResultsExportDescriptor` out of `SobolSensitivityTab` behind `React.lazy` + `Suspense`, deferring `BarChart` (`20.62 kB`), `Legend` (`10.51 kB`), `Symbols` (`4.49 kB`), `ReferenceLine` (`3.73 kB`), `resultsExport` (`21.17 kB`), and `download` (`1.39 kB`) until Sobol analysis finishes.
   - Memoized top-3 `S1` and `ST - S1` rankings (`useMemo`) instead of re-sorting on every render, disabled bar animation (`isAnimationActive={false}`), and added a theme-aware `SobolTooltip`.
2. **Lazy-load `BifurcationResultsView` (`components/tabs/BifurcationTab.tsx`, `components/charts/BifurcationResultsView.tsx`)**:
   - Split the post-run Recharts `ScatterChart`/`Scatter`, bifurcation chips, attribution card, and `ResultsExportControl` + `resultsExport`/`toCsvTable` descriptor builder behind `React.lazy` + `Suspense`, deferring `resultsExport` (`21.17 kB`), `Scatter` (`11.52 kB`), `Symbols` (`4.49 kB`), `download` (`1.39 kB`), `chartStyle`, and `ScatterChart` until continuation completes.
   - Replaced the `any` catch and scatter-click annotations with strict `unknown` narrowing.
3. **Lazy-load `FIMResultsView` (`components/tabs/FIMTab.tsx`, `components/charts/FIMResultsView.tsx`)**:
   - Split the post-run FIM summary grid, eigenvalue `LineChart`, identifiability table, collapsible `FIMHeatmap` cards, and `ResultsExportControl` + `resultsExport` behind `React.lazy` + `Suspense`, deferring `resultsExport` (`21.17 kB`), `download` (`1.39 kB`), `FIMHeatmap`, and the chart/results UI until FIM completes.
4. **Lazy-load `ExampleGalleryBioModelsPanel` (`components/ExampleGalleryModal.tsx`, `components/ExampleGalleryBioModelsPanel.tsx`)**:
   - Moved the hidden `BioModels Repository` tab panel (`BioModelsSearch` + `fetchBioModelsSbml` from `bioModelsImport`, `5.47 kB`) behind `React.lazy` + `Suspense`, cutting initial non-catalog-data JS transferred when opening the Models Gallery by `-27.4%` (`-8.55 kB`).

### Playwright UX, Dark-Mode Tooltips & Accessibility Audit (Light & Dark Themes, `1440x900` & `1280x720`, `@axe-core/playwright`)

| Finding (across light & dark `1440x900` & `1280x720` interactive views) | Before | After | Resolution |
| --- | ---: | ---: | --- |
| `[serious] color-contrast` in post-run `SobolSensitivityTab` (`text-amber-600` `#e17100` on `#ffffff` `3.19:1`; `text-slate-500` `#62748e` on `bg-slate-100` `#f1f5f9` `4.34:1`; duplicate dark bg/border classes) | 2 axe violations (`1440x900` & `1280x720`) | **0** | Raised observable & S1 value foregrounds to `text-amber-800 dark:text-amber-300`, evaluation pill & ST deltas to `text-slate-700 dark:text-slate-200`/`dark:text-slate-300`, and switched axes/grid to theme-aware `currentColor` (`components/charts/SobolResultsView.tsx`, `components/tabs/SobolSensitivityTab.tsx`). |
| `[serious] label-content-name-mismatch` (WCAG 2.5.3) in `ExampleGalleryModal` (`aria-label="Load Mitra 2019 (fceri gamma2)"` vs visible `"Load Model"`; `Clear & browse categories` vs `aria-label="Clear semantic search results..."`; category buttons missing `type="button"` / `aria-pressed`) | 2 axe violations per gallery view (`light` & `dark`) | **0** | Aligned card button `aria-label` to `Load Model: <title>` (and `Loading... <title>` while loading), aligned clear button to `Clear & browse categories — clear semantic search results`, added `type="button"` + `aria-pressed` on category pills, and added `role="alert"` + dark contrast on BioModels import errors (`components/ExampleGalleryModal.tsx`, `components/ExampleGalleryBioModelsPanel.tsx`). |
| Unreadable dark-mode Recharts `<Tooltip>` in `FIMTab` and `BifurcationTab` (inherited `slate-200` `oklch(0.929 ...)` label on default `rgb(255,255,255)` tooltip background, `~1.25:1` contrast) + light-only `text-green-600`/`text-red-600`/`text-orange-600` badges in `FIMTab` | `rgb(255,255,255)` bg + `slate-200` text in dark mode | **`bg-slate-800/95` + `text-slate-100` (`~13.5:1`) verified live in Chromium** | Added custom theme-aware `FIMEigenvalueTooltip` and `BifurcationTooltip` (`bg-white/95 dark:bg-slate-800/95 text-slate-800 dark:text-slate-100`), upgraded FIM KPI/identifiability badges to `text-green-700`/`text-red-700`/`text-orange-700` (`dark:*-300`) (`components/charts/FIMResultsView.tsx`, `components/charts/BifurcationResultsView.tsx`). |
| Post-fix live Playwright + axe + dark-tooltip verification matrix (`light` & `dark` × `1440x900` & `1280x720`) | 4+ axe violations & 2 unreadable dark tooltips | **4/4 PASS (0 axe violations / 0 console or page errors / 0 overflow; 3/3 dark tooltips verified)** | Verified live across `ExampleGalleryModal` (Examples + BioModels tabs), post-run `SobolSensitivityTab`, post-run `FIMTab`, and post-run `BifurcationTab`. |

### Verification Gates
- `npm run type-check`: PASS (0 errors)
- `npx eslint` on all 9 modified/created `.ts`/`.tsx` files: PASS (0 errors, 0 warnings)
- `npm run check:dead-code` & `node scripts/check-suppression-budget.mjs`: PASS (`files: 4 -> 3`, `exports: 126 -> 120`, `types: 144 -> 143`; `.suppression-budget.json` untouched)
- `npm run test:fast`: PASS (`138/138` files, `1202/1202` tests, including `tests/ui/PerfUx20270102.spec.tsx`, `tests/ui/ExampleGalleryModal.spec.tsx`, `tests/ui/FIMTabHeatmap.spec.tsx`, and `tests/ui/LiveAuditValidationAndAbort.spec.tsx`)
- `npx playwright test tests/playwright/bng3-browser-smoke.spec.ts`: PASS (`1/1`, `2.7s`)
- `npm run build:quick && npm run build:verify`: PASS (`123` dist JS chunks, `7` BNG3 WASM artifacts, 0 legacy modules/WASMs, 0 Vite chunk-size warnings)
- `git diff --check origin/perf-ux/daily-opt-2027-01-01` & `.suppression-budget.json`: PASS (0 whitespace issues, `.suppression-budget.json` untouched)
