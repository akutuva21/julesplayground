// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, fireEvent, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { HelpSection } from '../../components/HelpSection';
import { Modal } from '../../components/ui/Modal';
import { SimulationModal } from '../../components/SimulationModal';
import { SimulationControls } from '../../components/SimulationControls';
import { Button } from '../../components/ui/Button';
import { ContactMapTab } from '../../components/tabs/ContactMapTab';
import { DesignerPanel } from '../../components/DesignerPanel';
import { AboutModal } from '../../components/AboutModal';
import { Header } from '../../components/Header';
import { ShareButton } from '../../components/ShareButton';
import { ParameterEstimationTab } from '../../components/tabs/ParameterEstimationTab';
import { JupyterExportTab } from '../../components/tabs/JupyterExportTab';
import { ProfileLikelihoodTab } from '../../components/tabs/ProfileLikelihoodTab';
import { VisualizationPanel } from '../../components/VisualizationPanel';
import { EditorPanel } from '../../components/EditorPanel';
import { Dropdown, DropdownItem } from '../../components/ui/Dropdown';
import { ResultsExportControl } from '../../components/ResultsExportDialog';
import { CheatsheetModal } from '../../components/CheatsheetModal';
import { ParameterPanel } from '../../components/ParameterPanel';
import { RuleChangeBadges } from '../../components/RuleChangeBadges';
import { CompactRuleVisualization } from '../../components/CompactRuleVisualization';
import { BifurcationTab } from '../../components/tabs/BifurcationTab';
import { TemporalAnalysisTab } from '../../components/tabs/TemporalAnalysisTab';
import { SobolSensitivityTab } from '../../components/tabs/SobolSensitivityTab';
import { ABCSMCTab } from '../../components/tabs/ABCSMCTab';
import { PKPDTab } from '../../components/tabs/PKPDTab';
import { TimeSeriesChart } from '../../components/charts/TimeSeriesChart';
import { EditorTabBar } from '../../components/workspace/EditorTabBar';
import { FileNavigator } from '../../components/workspace/FileNavigator';
import { HeatmapChart } from '../../components/HeatmapChart';
import { CHART_AXIS_LABEL_STYLE, CHART_TICK } from '../../src/utils/chartStyle';
import type { BNGLModel } from '../../types';

vi.mock('../../components/ContactMapViewer', () => ({
  ContactMapViewer: () => <div data-testid="contact-map-viewer-stub" />,
}));

vi.mock('../../components/MonacoEditor', () => {
  const MockMonacoEditor = ({ language, readOnly, ariaLabel }: { language?: string; readOnly?: boolean; ariaLabel?: string }) => (
    <div
      data-testid="monaco-editor-stub"
      data-language={language ?? ''}
      data-readonly={String(Boolean(readOnly))}
      aria-label={ariaLabel ?? 'Code editor'}
    />
  );
  return { default: MockMonacoEditor, MonacoEditor: MockMonacoEditor };
});

const sampleModel: BNGLModel = {
  name: 'test_a11y_model',
  parameters: { k1: 0.1 },
  moleculeTypes: [{ name: 'A', components: ['b'] }, { name: 'B', components: ['a'] }],
  species: [
    { name: 'A(b)', initialConcentration: 100 },
    { name: 'B(a)', initialConcentration: 100 },
  ],
  observables: [{ type: 'Molecules', name: 'AB', pattern: 'A(b!1).B(a!1)' }],
  reactions: [],
  reactionRules: [
    {
      name: 'Bind',
      reactants: ['A(b)', 'B(a)'],
      products: ['A(b!1).B(a!1)'],
      rate: 'k1',
      isBidirectional: false,
    },
  ],
  simulationPhases: [{ method: 'ode', t_end: 10, n_steps: 20 }],
};

describe('UI accessibility regressions (WCAG 2.1 AA)', () => {
  it('includes visible button text in HelpSection accessible name (WCAG 2.5.3)', () => {
    render(<HelpSection title="Time Courses" description="Plot observable dynamics over time." />);
    const toggle = screen.getByRole('button');
    const ariaLabel = (toggle.getAttribute('aria-label') || '').toLowerCase();
    const visibleText = (toggle.textContent || '').trim().toLowerCase();
    expect(visibleText).toBe('about time courses');
    expect(ariaLabel).toContain(visibleText);
  });

  it('keeps Configure simulation options accessible name aligned with visible text and dialog heading order', () => {
    render(
      <SimulationControls
        onRun={vi.fn()}
        isSimulating={false}
        modelExists={true}
        model={sampleModel}
      />,
    );

    const optionsBtn = screen.getByRole('button', { name: 'Configure simulation options' });
    const visibleText = (optionsBtn.textContent || '').trim().toLowerCase();
    expect(visibleText.length).toBeGreaterThan(0);
    expect('configure simulation options').toContain(visibleText);

    fireEvent.click(optionsBtn);
    const dialog = screen.getByRole('dialog', { name: 'Simulation options' });
    const heading = dialog.querySelector('h2');
    expect(heading?.textContent?.trim()).toBe('Simulation Options');
    expect(dialog.querySelector('h4')).toBeNull();
  });

  it('uses WCAG AA compliant primary button hover shade', () => {
    const { container } = render(<Button variant="primary">Run</Button>);
    const btn = container.querySelector('button');
    expect(btn?.className).toContain('hover:bg-primary-700');
    expect(btn?.className).not.toContain('hover:bg-primary-600');
  });

  it('associates an accessible label with the Contact Map rule overlay select', () => {
    render(<ContactMapTab model={sampleModel} />);
    const select = screen.getByLabelText('Rule Overlay');
    expect(select.tagName).toBe('SELECT');
    expect(select.getAttribute('id')).toBe('contact-map-rule-overlay');
  });

  it('makes the DesignerPanel scrollable Logic Parser region keyboard focusable', async () => {
    render(
      <DesignerPanel
        text="A binds B at rate 0.1"
        onTextChange={vi.fn()}
        onCodeChange={vi.fn()}
        onParse={vi.fn(async () => null)}
        onSimulate={vi.fn()}
      />,
    );
    const region = await screen.findByRole('region', { name: 'Logic parser output' });
    expect(region.getAttribute('tabindex')).toBe('0');
  });

  it('aligns AboutModal link accessible name with visible text and uses AA teal contrast', () => {
    render(<AboutModal isOpen={true} onClose={vi.fn()} />);
    const link = screen.getByRole('link', { name: /BioNetGen software/i });
    const visibleText = (link.textContent || '').trim().toLowerCase();
    const ariaLabel = (link.getAttribute('aria-label') || '').toLowerCase();
    expect(ariaLabel).toContain(visibleText);
    expect(link.className).toContain('text-teal-700');
  });

  it('gives ShareButton dialog an h2 heading and closes on Escape', async () => {
    render(<ShareButton code="begin model\nend model" />);
    fireEvent.click(screen.getByRole('button', { name: /Share/i }));
    const dialog = await screen.findByRole('dialog', { name: 'Share Model' });
    expect(dialog.querySelector('h2')?.textContent?.trim()).toBe('Share Model');
    expect(dialog.querySelector('h3')).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('labels the ParameterEstimationTab algorithm select and only offers supported optimizers', () => {
    render(<ParameterEstimationTab model={sampleModel} />);
    const algorithms = screen.getByRole('combobox', { name: 'Algorithm' });
    expect(algorithms.tagName).toBe('SELECT');
    expect(within(algorithms).getAllByRole('option').map(option => option.getAttribute('value')))
      .toEqual(['nelder-mead', 'de']);
    expect(screen.queryByLabelText(/Regularization/i)).toBeNull();
  });

  it('maintains heading order and AA primary button contrast in JupyterExportTab', () => {
    const { container } = render(<JupyterExportTab model={sampleModel} />);
    expect(container.querySelector('h2')).not.toBeNull();
    expect(container.querySelectorAll('h3').length).toBe(4);
    expect(container.querySelector('h4')).toBeNull();
    const exportBtn = within(container).getByRole('button', { name: /Download Analysis Notebook/i });
    expect(exportBtn.className).toContain('bg-orange-700');
  });

  it('uses WCAG AA teal-700 contrast for ProfileLikelihoodTab Start Analysis button', () => {
    const { container } = render(<ProfileLikelihoodTab model={sampleModel} />);
    const startButtons = within(container).getAllByRole('button', { name: /Start Analysis/i });
    expect(startButtons.some((btn) => btn.className.includes('bg-teal-700'))).toBe(true);
    for (const btn of startButtons) {
      expect(btn.className).not.toContain('bg-teal-600');
    }
  });

  it('keeps Model Explorer umap.html legend keyboard focusable and muted text WCAG AA', () => {
    const html = readFileSync(resolve(process.cwd(), 'public/umap.html'), 'utf8');
    expect(html).toContain('id="legend" class="legend" style="display: none;" tabindex="0" role="region"');
    expect(html).toContain('--text-muted: #94a3b8;');
  });

  it('keeps VisualizationPanel role="tablist" strictly containing role="tab" children with AA active contrast', () => {
    render(
      <VisualizationPanel
        model={sampleModel}
        results={null}
        onSimulate={vi.fn()}
        isSimulating={false}
        onCancelSimulation={vi.fn()}
      />,
    );
    const tablist = screen.getByRole('tablist', { name: 'Tabs' });
    expect(tablist.querySelector('button[aria-haspopup]')).toBeNull();
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs.length).toBeGreaterThanOrEqual(2);
    expect(tabs[0].className).toContain('text-teal-700');
    expect(tabs[0].className).not.toContain('text-teal-600');
    expect(screen.getByRole('button', { name: 'Analysis options' })).toBeTruthy();
  });

  it('aligns EditorPanel Hide button accessible name with visible text and uses AA badge contrast', () => {
    render(
      <EditorPanel
        code="begin model\nend model"
        onCodeChange={vi.fn()}
        onParse={vi.fn(async () => sampleModel)}
        onSimulate={vi.fn()}
        isSimulating={false}
        modelExists={true}
        model={sampleModel}
        validationWarnings={[]}
        editorMarkers={[]}
        loadedModelName="AB"
        onCollapse={vi.fn()}
      />,
    );
    const hideBtn = screen.getByRole('button', { name: 'Hide editor panel' });
    const visibleText = (hideBtn.textContent || '').replace(/⟨/g, '').trim().toLowerCase();
    expect(visibleText).toBe('hide');
    expect((hideBtn.getAttribute('aria-label') || '').toLowerCase()).toContain(visibleText);
    const readyBadge = screen.getByText('Ready');
    expect(readyBadge.className).toContain('text-emerald-700');
    const modelBadge = screen.getByText('AB');
    expect(modelBadge.className).toContain('text-slate-700');
  });

  it('wraps portaled Dropdown menu in a region landmark to avoid axe region violations', () => {
    render(
      <Dropdown trigger={<button type="button">Open Menu</button>}>
        <DropdownItem>Item 1</DropdownItem>
      </Dropdown>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Menu' }));
    const region = screen.getByRole('region', { name: 'Dropdown menu' });
    expect(within(region).getByRole('menu')).toBeTruthy();
  });

  it('uses WCAG AA contrast for SimulationControls method buttons and Reset link', () => {
    render(
      <SimulationControls
        onRun={vi.fn()}
        isSimulating={false}
        modelExists={true}
        model={sampleModel}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Configure simulation options' }));
    const odeBtn = screen.getByRole('button', { name: 'Select ODE method' });
    expect(odeBtn.className).toContain('text-slate-600');
    expect(odeBtn.className).not.toContain('text-slate-500');
    const resetBtn = screen.getByRole('button', { name: 'Reset' });
    expect(resetBtn.className).toContain('text-teal-700');
    expect(resetBtn.className).not.toContain('text-teal-600');
  });

  it('defers ResultsExportControl descriptor creation until Export is clicked', async () => {
    const getDescriptor = vi.fn(async () => ({
      analysisType: 'Time Courses',
      currentView: { description: 'Filtered observables', artifacts: [] },
      fullResult: { description: 'Full simulation', artifacts: [] },
    }));
    render(<ResultsExportControl getDescriptor={getDescriptor} analysisType="Time Courses" />);
    expect(getDescriptor).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Export Time Courses' }));
    expect(getDescriptor).toHaveBeenCalledTimes(1);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Export Time Courses');
  });

  it('closes CheatsheetModal on Escape, makes body keyboard-scrollable, and uses AA heading contrast', () => {
    const onClose = vi.fn();
    render(<CheatsheetModal isOpen={true} onClose={onClose} />);
    const scrollRegion = screen.getByRole('region', { name: 'Rule syntax cheatsheet' });
    expect(scrollRegion.getAttribute('tabindex')).toBe('0');
    const bindingHeading = screen.getByRole('heading', { name: /Binding/i });
    expect(bindingHeading.className).toContain('text-green-700');
    expect(bindingHeading.className).not.toContain('text-green-600');
    const activationHeading = screen.getByRole('heading', { name: /Activation & Inhibition/i });
    expect(activationHeading.className).toContain('text-amber-800');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses WCAG AA contrast on ParameterPanel slider tick labels and dark-mode RuleChangeBadges', () => {
    const { container } = render(
      <ParameterPanel
        code={`begin model\nbegin parameters\n  k1 100\nend parameters\nend model`}
        onCodeChange={vi.fn()}
      />,
    );
    const initialTick = screen.getByText('100 (Initial)');
    expect(initialTick.parentElement?.className).toContain('text-slate-600');
    expect(initialTick.parentElement?.className).not.toContain('text-slate-400');

    const { container: badgeContainer } = render(
      <RuleChangeBadges
        summary={{
          ruleId: 'r1',
          ruleName: 'r1',
          kind: 'pure_binding',
          reversibility: 'reversible',
          complexChange: 'assoc_rev',
          bondChanges: [],
          stateChanges: [],
          synthDegChanges: [],
        }}
      />,
    );
    const revBadge = within(badgeContainer).getByText('↔ reversible');
    expect(revBadge.className).toContain('dark:bg-slate-800');
    expect(container).toBeTruthy();
  });

  it('uses WCAG AA contrast in light and dark modes across Bifurcation, Temporal, Sobol, ABC-SMC, and PKPD tabs', () => {
    const bif = render(
      <BifurcationTab
        model={sampleModel}
        results={null}
        onSimulate={vi.fn()}
        onCancelSimulation={vi.fn()}
        isSimulating={false}
      />,
    );
    const bifEmpty = within(bif.container).getByText(/Select a continuation parameter/i);
    expect(bifEmpty.className).toContain('text-slate-600');
    expect(bifEmpty.className).not.toContain('text-slate-400');

    const temp = render(
      <TemporalAnalysisTab
        model={sampleModel}
        results={null}
        onSimulate={vi.fn()}
        onCancelSimulation={vi.fn()}
        isSimulating={false}
      />,
    );
    const tempEmpty = within(temp.container).getByText(/Run an SSA simulation with firing log/i);
    expect(tempEmpty.className).toContain('text-slate-600');
    expect(tempEmpty.className).not.toContain('text-slate-400');

    const sobol = render(<SobolSensitivityTab model={sampleModel} />);
    const sobolVal = within(sobol.container).getByText('0.1');
    expect(sobolVal.className).toContain('dark:text-slate-300');
    expect(sobol.container.innerHTML).toContain('dark:bg-amber-950/30');

    const abc = render(<ABCSMCTab model={sampleModel} />);
    const abcCur = within(abc.container).getByText('cur: 0.1');
    expect(abcCur.className).toContain('dark:text-slate-300');
    expect(abc.container.innerHTML).toContain('dark:bg-indigo-950/30');

    const pkpd = render(
      <PKPDTab
        model={sampleModel}
        results={null}
        onSimulate={vi.fn()}
        onCodeChange={vi.fn()}
        isSimulating={false}
      />,
    );
    const minLabel = within(pkpd.container).getByText('Min:');
    expect(minLabel.className).toContain('text-slate-600');
    expect(minLabel.className).toContain('dark:text-slate-300');
  });

  it('captures trigger focus before moving focus into Modal, traps Tab, and restores trigger focus on Escape', () => {
    const Harness: React.FC = () => {
      const [open, setOpen] = React.useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open Test Modal
          </button>
          <Modal isOpen={open} onClose={() => setOpen(false)} title="Test Dialog">
            <button type="button">Action One</button>
            <button type="button">Action Two</button>
          </Modal>
        </div>
      );
    };

    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open Test Modal' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Tabbing from last focusable wraps back to first focusable inside dialog
    const actionTwo = within(dialog).getByRole('button', { name: 'Action Two' });
    const closeBtn = within(dialog).getByRole('button', { name: 'Close modal' });
    actionTwo.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    // Pressing Escape closes modal and restores focus to trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('moves focus into ShareModal, traps Tab, and restores trigger focus on Escape', async () => {
    const { container } = render(<ShareButton code="begin model\nend model" modelName="Demo" />);
    const trigger = within(container).getByRole('button', { name: /Share/i });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    const textarea = within(dialog).getByLabelText('Embed Code');
    const closeBtn = within(dialog).getByRole('button', { name: 'Close share modal' });
    textarea.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('moves focus into CheatsheetModal, traps Tab, and restores trigger focus on Escape', () => {
    const Harness: React.FC = () => {
      const [open, setOpen] = React.useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open Cheatsheet
          </button>
          <CheatsheetModal isOpen={open} onClose={() => setOpen(false)} />
        </div>
      );
    };

    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open Cheatsheet' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    const doneBtn = within(dialog).getByRole('button', { name: 'Close' });
    const closeBtn = within(dialog).getByRole('button', { name: 'Close cheatsheet' });
    doneBtn.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('uses AA contrast theme/labels in DesignerPanel and traps focus in INDRA Guide modal', async () => {
    const { container } = render(
      <DesignerPanel
        text="Define A"
        onTextChange={vi.fn()}
        onCodeChange={vi.fn()}
        onParse={vi.fn().mockResolvedValue(null)}
        onSimulate={vi.fn()}
      />,
    );

    const monacoStub = await within(container).findByTestId('monaco-editor-stub');
    expect(monacoStub.getAttribute('data-language')).toBe('bngl');
    expect(monacoStub.getAttribute('data-readonly')).toBe('true');
    expect(monacoStub.getAttribute('aria-label')).toBe('Generated BNGL code');

    // Switch to INDRA NLP tab and verify Generated BNGL line count contrast + INDRA Guide focus trap
    const indraTab = within(container).getByRole('tab', { name: 'INDRA NLP' });
    fireEvent.click(indraTab);

    const lineCount = await within(container).findByText('No code generated');
    expect(lineCount.className).toContain('text-slate-600');
    expect(lineCount.className).not.toContain('text-slate-400');

    const guideTrigger = within(container).getByRole('button', { name: 'INDRA Guide' });
    guideTrigger.focus();
    fireEvent.click(guideTrigger);

    const guideDialog = screen.getByRole('dialog', { name: 'INDRA Guide' });
    expect(guideDialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'INDRA Guide' })).toBeNull();
    expect(document.activeElement).toBe(guideTrigger);
  });

  it('moves focus into SimulationControls options dialog, traps Tab, and restores trigger focus on Escape', () => {
    render(
      <SimulationControls
        onRun={vi.fn()}
        isSimulating={false}
        modelExists={true}
        model={sampleModel}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Configure simulation options' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Simulation options' });
    expect(dialog.contains(document.activeElement)).toBe(true);

    const resetBtn = within(dialog).getByRole('button', { name: 'Reset' });
    const firstMethodBtn = within(dialog).getByRole('button', { name: 'Select Auto method' });
    resetBtn.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(firstMethodBtn);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Simulation options' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('supports ARIA menu keyboard navigation and Escape focus restoration in Dropdown', () => {
    render(
      <Dropdown trigger={<button type="button">Actions</button>}>
        <DropdownItem>First item</DropdownItem>
        <DropdownItem disabled>Disabled item</DropdownItem>
        <DropdownItem>Last item</DropdownItem>
      </Dropdown>,
    );

    const trigger = screen.getByRole('button', { name: 'Actions' });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    const firstItem = screen.getByRole('menuitem', { name: 'First item' });
    const lastItem = screen.getByRole('menuitem', { name: 'Last item' });
    expect(document.activeElement).toBe(firstItem);

    // ArrowDown skips disabled item and moves to Last item
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(lastItem);

    // ArrowDown wraps back to First item
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(firstItem);

    // End jumps to Last item, Home jumps to First item
    fireEvent.keyDown(document, { key: 'End' });
    expect(document.activeElement).toBe(lastItem);
    fireEvent.keyDown(document, { key: 'Home' });
    expect(document.activeElement).toBe(firstItem);

    // Escape closes menu and restores focus to trigger
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('safely transitions SimulationModal from closed to open, traps focus, uses h2, and cancels on Escape', () => {
    const onCancel = vi.fn();
    const { rerender } = render(
      <div>
        <button type="button">Run Trigger</button>
        <SimulationModal
          isGenerating={false}
          progressMessage=""
          onCancel={onCancel}
          model={sampleModel}
        />
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'Run Trigger' });
    trigger.focus();

    // Toggling false -> true must not violate React Rules of Hooks
    rerender(
      <div>
        <button type="button">Run Trigger</button>
        <SimulationModal
          isGenerating={true}
          progressMessage="Generating..."
          onCancel={onCancel}
          speciesCount={12}
          reactionCount={24}
          iteration={3}
          model={sampleModel}
        />
      </div>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('h2')?.textContent?.trim()).toBe('Generating Network...');
    expect(dialog.querySelector('h3')).toBeNull();

    const cancelBtn = within(dialog).getByRole('button', { name: 'Cancel simulation' });
    expect(document.activeElement).toBe(cancelBtn);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('gives Model Explorer umap.html semantic header/main landmarks, h1 heading, ARIA controls, and button Enter guard', () => {
    const html = readFileSync(resolve(process.cwd(), 'public/umap.html'), 'utf8');
    expect(html).toContain('<header class="header" aria-label="Model Explorer header">');
    expect(html).toContain('<h1 class="title">');
    expect(html).toContain('<main class="viz" aria-label="Model Explorer visualization">');
    expect(html).toContain('aria-label="Search models"');
    expect(html).toContain('id="btn-2d" type="button" class="btn active" aria-pressed="true"');
    expect(html).toContain('id="btn-3d" type="button" class="btn" aria-pressed="false"');
    expect(html).toContain("tag === 'BUTTON'");
  });

  it('uses sequential h3 headings in AboutModal BNGL Syntax Guide and unique banner label on Header', () => {
    render(<AboutModal isOpen={true} onClose={vi.fn()} focus="bngl" />);
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('h2')?.textContent?.trim()).toBe('What is BNGL?');
    const h3s = Array.from(dialog.querySelectorAll('h3')).map((h) => h.textContent?.trim());
    expect(h3s).toEqual(['Key Concepts', 'Example']);
    expect(dialog.querySelector('h4')).toBeNull();

    const { container } = render(
      <Header
        onAboutClick={vi.fn()}
        viewMode="code"
        onViewModeChange={vi.fn()}
      />,
    );
    const banner = within(container).getByRole('banner');
    expect(banner.getAttribute('aria-label')).toBe('BNG Playground header');
  });

  it('matches visible label text and exposes aria-pressed on ParameterEstimationTab import mode buttons', () => {
    const { container } = render(<ParameterEstimationTab model={sampleModel} />);
    const csvBtn = within(container).getByRole('button', { name: 'Set import mode to CSV / GDAT' });
    const petabBtn = within(container).getByRole('button', { name: 'Set import mode to PEtab' });
    expect(csvBtn.textContent?.trim()).toBe('CSV / GDAT');
    expect(csvBtn.getAttribute('aria-pressed')).toBe('true');
    expect(petabBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(petabBtn);
    expect(csvBtn.getAttribute('aria-pressed')).toBe('false');
    expect(petabBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('uses WCAG AA contrast on PKPDTab empty state and dosing labels', () => {
    const { container } = render(
      <PKPDTab
        model={sampleModel}
        results={null}
        onSimulate={vi.fn()}
        onCodeChange={vi.fn()}
        isSimulating={false}
      />,
    );
    const emptyState = within(container).getByText('Generate a model and run simulation to see results.');
    expect(emptyState.className).toContain('text-slate-600');
    expect(emptyState.className).toContain('dark:text-slate-300');
    expect(emptyState.className).not.toContain('text-slate-400');

    const doseCount = within(container).getByText(/\d+ dose\(s\)/);
    expect(doseCount.className).toContain('text-slate-600');
    expect(doseCount.className).toContain('dark:text-slate-300');
  });

  it('supports WAI-ARIA arrow, Home, and End keyboard navigation on VisualizationPanel primary tabs', () => {
    const { container } = render(
      <VisualizationPanel
        model={sampleModel}
        results={null}
        onSimulate={vi.fn()}
        isSimulating={false}
        onCancelSimulation={vi.fn()}
      />,
    );
    const timeTab = within(container).getByRole('tab', { name: /Time Courses/i });
    const networkTab = within(container).getByRole('tab', { name: /Network/i });
    expect(timeTab.getAttribute('tabindex')).toBe('0');
    expect(networkTab.getAttribute('tabindex')).toBe('-1');

    timeTab.focus();
    fireEvent.keyDown(timeTab, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(networkTab);
    expect(networkTab.getAttribute('aria-selected')).toBe('true');
    expect(networkTab.getAttribute('tabindex')).toBe('0');

    fireEvent.keyDown(networkTab, { key: 'Home' });
    expect(document.activeElement).toBe(timeTab);
    expect(timeTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(timeTab, { key: 'End' });
    expect(document.activeElement).toBe(networkTab);
    expect(networkTab.getAttribute('aria-selected')).toBe('true');
  });

  it('uses semantic role="group" instead of invalid bare role="list" on NetworkAnalysisTab graph legend', () => {
    const source = readFileSync(resolve(process.cwd(), 'components/tabs/NetworkAnalysisTab.tsx'), 'utf8');
    expect(source).toContain('role="group" aria-label="Graph legend"');
    expect(source).not.toContain('role="list" aria-label="Graph legend"');
  });

  it('aligns TimeSeriesChart scale toggle labels with visible text, uses AA contrast, and uses theme-aware SVG fills', () => {
    const { container } = render(
      <TimeSeriesChart
        data={[{ time: 0, A: 1 }, { time: 1, A: 2 }]}
        series={[{ name: 'A', color: '#2563eb' }]}
      />,
    );
    const xBtn = within(container).getByRole('button', { name: /X: LINEAR/i });
    const yBtn = within(container).getByRole('button', { name: /Y: LINEAR/i });
    expect((xBtn.getAttribute('aria-label') || '').toLowerCase()).toContain((xBtn.textContent || '').trim().toLowerCase());
    expect((yBtn.getAttribute('aria-label') || '').toLowerCase()).toContain((yBtn.textContent || '').trim().toLowerCase());
    expect(xBtn.className).toContain('text-slate-700');
    expect(yBtn.className).toContain('text-slate-700');

    const scaleText = within(container).getByText('Scale');
    expect(scaleText.className).toContain('text-slate-600');
    expect(scaleText.className).not.toContain('text-slate-400');
    expect(scaleText.parentElement?.className).not.toContain('opacity-80');

    const source = readFileSync(resolve(process.cwd(), 'components/charts/TimeSeriesChart.tsx'), 'utf8');
    expect(source).not.toContain("fill: '#0f172a'");
    expect(source).not.toContain("fill: '#334155'");
    expect(source).toContain("fill: 'currentColor'");
  });

  it('uses theme-aware currentColor SVG fills and dark-safe tooltip in SteadyStateBarChart', () => {
    const chartSource = readFileSync(resolve(process.cwd(), 'components/charts/SteadyStateBarChart.tsx'), 'utf8');
    expect(chartSource).not.toContain("fill: '#334155'");
    expect(chartSource).toContain("fill: 'currentColor'");
    expect(chartSource).toContain('dark:bg-slate-800');
    expect(chartSource).toContain('dark:text-slate-100');
    expect(chartSource).toContain('content={<SteadyStateTooltip />}');
  });

  it('maintains valid heading hierarchy without skipped h4 headings in TrajectoryExplorerTab', () => {
    const source = readFileSync(resolve(process.cwd(), 'components/tabs/TrajectoryExplorerTab.tsx'), 'utf8');
    expect(source).not.toMatch(/<h4\b/);
    expect(source).toContain('<h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">UMAP inputs</h3>');
  });

  it('supports WAI-ARIA arrow, Home, and End keyboard navigation on DesignerPanel mode tabs', async () => {
    const { container } = render(
      <DesignerPanel
        text="A binds B at rate 0.1"
        onTextChange={vi.fn()}
        onCodeChange={vi.fn()}
        onParse={vi.fn(async () => null)}
        onSimulate={vi.fn()}
      />,
    );
    const tablist = await within(container).findByRole('tablist', { name: 'Designer input mode' });
    const grammarTab = within(tablist).getByRole('tab', { name: 'Local Grammar' });
    const nlpTab = within(tablist).getByRole('tab', { name: 'INDRA NLP' });
    const dbTab = within(tablist).getByRole('tab', { name: 'INDRA Database' });

    expect(grammarTab.getAttribute('tabindex')).toBe('0');
    expect(nlpTab.getAttribute('tabindex')).toBe('-1');
    expect(dbTab.getAttribute('tabindex')).toBe('-1');

    grammarTab.focus();
    fireEvent.keyDown(grammarTab, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(nlpTab);
    expect(nlpTab.getAttribute('aria-selected')).toBe('true');
    expect(nlpTab.getAttribute('tabindex')).toBe('0');

    fireEvent.keyDown(nlpTab, { key: 'End' });
    expect(document.activeElement).toBe(dbTab);
    expect(dbTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(dbTab, { key: 'Home' });
    expect(document.activeElement).toBe(grammarTab);
    expect(grammarTab.getAttribute('aria-selected')).toBe('true');
  });

  it('renders keyboard-accessible non-nested model tab buttons in EditorTabBar', () => {
    const onSelectTab = vi.fn();
    const { container } = render(
      <EditorTabBar
        tabs={[
          { id: 't1', title: 'alpha.bngl', path: '/alpha.bngl', content: '', saveState: 'saved', isScratch: false, readOnly: false },
          { id: 't2', title: 'beta.bngl', path: '/beta.bngl', content: '', saveState: 'dirty', isScratch: false, readOnly: false },
        ]}
        activeTabId="t1"
        hasWritableWorkspace={true}
        onSelectTab={onSelectTab}
        onCloseTab={vi.fn()}
        onSaveNow={vi.fn()}
        onSaveScratchToProject={vi.fn()}
        onUnlockReadOnly={vi.fn()}
      />,
    );
    const nav = within(container).getByRole('navigation', { name: 'Open model tabs' });
    const alphaBtn = within(nav).getByRole('button', { name: 'alpha.bngl' });
    const betaBtn = within(nav).getByRole('button', { name: 'beta.bngl' });
    expect(alphaBtn.getAttribute('aria-current')).toBe('page');
    expect(alphaBtn.querySelector('button')).toBeNull();

    alphaBtn.focus();
    fireEvent.keyDown(alphaBtn, { key: 'ArrowRight' });
    expect(onSelectTab).toHaveBeenCalledWith('t2');
    expect(document.activeElement).toBe(betaBtn);
  });

  it('uses theme-aware currentColor fills for HeatmapChart and shared chartStyle axes', () => {
    expect(CHART_TICK.fill).toBe('currentColor');
    expect(CHART_AXIS_LABEL_STYLE.fill).toBe('currentColor');

    const { container } = render(
      <HeatmapChart
        data={[
          { x: 1, y: 10, value: 0.25 },
          { x: 2, y: 20, value: 0.75 },
        ]}
        xAxisLabel="k1"
        yAxisLabel="k2"
        zAxisLabel="A"
        width={320}
        height={240}
      />,
    );

    const svg = container.querySelector('svg[role="img"]');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('class')).toContain('dark:text-slate-200');
    const texts = Array.from(container.querySelectorAll('svg text'));
    expect(texts.length).toBeGreaterThanOrEqual(4);
    for (const t of texts) {
      expect(t.getAttribute('fill')).toBe('currentColor');
    }
  });

  it('renders keyboard-focusable non-nested buttons and focus-visible actions in FileNavigator', () => {
    const onOpenFile = vi.fn();
    const onToggleDirectory = vi.fn();
    const { container } = render(
      <FileNavigator
        snapshot={{
          workspace: {
            id: 'ws-1',
            name: 'Demo',
            kind: 'opfs',
            readOnly: false,
          },
          tree: [
            {
              kind: 'directory',
              name: 'models',
              path: 'models',
              children: [{ kind: 'file', name: 'egfr.bngl', path: 'models/egfr.bngl' }],
            },
          ],
          expandedDirs: ['models'],
          openTabs: [
            {
              id: 'tab-1',
              title: 'egfr.bngl',
              path: 'models/egfr.bngl',
              content: '',
              saveState: 'saved',
              isScratch: false,
              readOnly: false,
            },
          ],
          activeTabId: 'tab-1',
          recentWorkspaces: [],
          pendingReconnect: null,
          recoveryDrafts: [],
          isLoadingTree: false,
          settings: { autoSaveEnabled: true, notifyOnSave: false },
          simulationControlsByPath: {},
        }}
        capabilities={{ localDirectory: false, opfs: true }}
        onCloseSidebar={vi.fn()}
        onOpenLocalFolder={vi.fn(async () => true)}
        onCreateBrowserProject={vi.fn(async () => true)}
        onReconnectWorkspace={vi.fn(async () => true)}
        onRemoveRecent={vi.fn(async () => {})}
        onCloseWorkspace={vi.fn(async () => {})}
        onRefreshTree={vi.fn(async () => {})}
        onToggleDirectory={onToggleDirectory}
        onOpenFile={onOpenFile}
        onCreateFile={vi.fn(async () => {})}
        onCreateFolder={vi.fn(async () => {})}
        onRenameEntry={vi.fn(async () => {})}
        onDeleteEntry={vi.fn(async () => {})}
        onExportZip={vi.fn(async () => {})}
        onImportZip={vi.fn(async () => {})}
        onApplyRecoveryDraft={vi.fn(async () => {})}
        onDismissRecoveryDraft={vi.fn(async () => {})}
        onOpenFromUrl={vi.fn(async () => {})}
        onUpdateSettings={vi.fn()}
      />,
    );

    const dirBtn = within(container).getByRole('button', { name: 'models' });
    expect(dirBtn.getAttribute('aria-expanded')).toBe('true');
    expect(dirBtn.querySelector('button')).toBeNull();
    fireEvent.click(dirBtn);
    expect(onToggleDirectory).toHaveBeenCalledWith('models');

    const fileBtn = within(container).getByRole('button', { name: 'egfr.bngl' });
    expect(fileBtn.getAttribute('aria-current')).toBe('page');
    expect(fileBtn.querySelector('button')).toBeNull();
    fireEvent.click(fileBtn);
    expect(onOpenFile).toHaveBeenCalledWith('models/egfr.bngl');

    const renameBtn = within(container).getByRole('button', { name: 'Rename egfr.bngl' });
    expect(renameBtn.parentElement?.className).toContain('group-focus-within:opacity-100');
    expect(renameBtn.parentElement?.className).not.toContain('hidden');
  });

  it('renders HelpSection without skipped heading levels or low-contrast opacity-70 labels', () => {
    const { container } = render(
      <HelpSection
        title="Time Courses"
        description="Visualize observable trajectories over time."
        features={['Real-time plotting', 'Custom expressions']}
        plotDescription="Concentration on Y-axis vs time on X-axis."
      />,
    );

    const toggle = within(container).getByRole('button', { name: /About Time Courses/i });
    expect(toggle.getAttribute('type')).toBe('button');
    fireEvent.click(toggle);

    expect(container.querySelector('h5')).toBeNull();
    const keyFeatures = within(container).getByText('Key Features');
    const understandingPlot = within(container).getByText('Understanding the Plot');
    expect(keyFeatures.className).not.toContain('opacity-70');
    expect(understandingPlot.className).not.toContain('opacity-70');
    expect(keyFeatures.className).toContain('text-blue-800');
    expect(understandingPlot.className).toContain('text-blue-800');
  });

  it('gives Modal close button type="button" and WCAG AA icon contrast', () => {
    const { container } = render(
      <Modal isOpen={true} onClose={vi.fn()} title="Test Dialog">
        <p>Body</p>
      </Modal>,
    );

    const closeBtn = within(container).getByRole('button', { name: 'Close modal' });
    expect(closeBtn.getAttribute('type')).toBe('button');
    expect(closeBtn.className).toContain('text-slate-600');
    expect(closeBtn.className).toContain('dark:text-slate-300');
    expect(closeBtn.className).not.toContain('text-slate-400');
  });

  it('uses theme-aware currentColor SVG ticks/grid in lazy ABCSMCResultsChart and ProfileLikelihoodChart', () => {
    for (const relPath of [
      'components/charts/ABCSMCResultsChart.tsx',
      'components/charts/ProfileLikelihoodChart.tsx',
    ]) {
      const source = readFileSync(resolve(process.cwd(), relPath), 'utf8');
      expect(source).toContain('dark:text-slate-200');
      expect(source).toContain("fill: 'currentColor'");
      expect(source).toContain('stroke="currentColor"');
      expect(source).not.toContain('stroke="#f1f5f9"');
    }
  });

  it('defers recharts and resultsExport off initial tab open for ABC-SMC, Profile Likelihood, Verification, and Steady State', () => {
    for (const relPath of [
      'components/tabs/ABCSMCTab.tsx',
      'components/tabs/ProfileLikelihoodTab.tsx',
      'components/tabs/SteadyStateTab.tsx',
    ]) {
      const source = readFileSync(resolve(process.cwd(), relPath), 'utf8');
      expect(source).not.toMatch(/from\s+['"]recharts['"]/);
      expect(source).not.toMatch(/import\s+\{[^}]*\}\s+from\s+['"]\.\.\/\.\.\/services\/resultsExport['"]/);
      expect(source).toContain("await import('../../services/resultsExport')");
    }
    for (const relPath of [
      'components/tabs/VerificationTab.tsx',
    ]) {
      const source = readFileSync(resolve(process.cwd(), relPath), 'utf8');
      expect(source).not.toMatch(/import\s+\{[^}]*\}\s+from\s+['"]\.\.\/\.\.\/services\/resultsExport['"]/);
      expect(source).toContain("await import('../../services/resultsExport')");
    }
    const designerSource = readFileSync(resolve(process.cwd(), 'components/DesignerPanelContent.tsx'), 'utf8');
    expect(designerSource).toContain("import('./DesignerIndraPanel')");
    expect(designerSource).not.toContain("import('../services/indra')");
  });

  it('uses WCAG AA contrast in VerificationTab badges and ABCSMCTab dark-mode particle pill/headings', () => {
    const verifSource = readFileSync(resolve(process.cwd(), 'components/tabs/VerificationTab.tsx'), 'utf8');
    expect(verifSource).not.toContain('text-green-600');
    expect(verifSource).toContain('text-green-700 dark:text-green-400');

    const abcSource = readFileSync(resolve(process.cwd(), 'components/tabs/ABCSMCTab.tsx'), 'utf8');
    expect(abcSource).toContain('dark:text-indigo-200');
    expect(abcSource).toContain('BNG3 Posterior Means</h3>');
    expect(abcSource).toContain('Detailed Parameter Statistics');
  });

  it('uses WCAG AA contrast backgrounds on CompactRuleVisualization operation badges', () => {
    const { container } = render(
      <CompactRuleVisualization
        ruleId="r1"
        displayName="Bind_and_Mod"
        rule={{
          name: 'Bind_and_Mod',
          rate: 'k1',
          context: [],
          operations: [
            { type: 'bind', target: 'A.b-B.a', bondLabel: '!1' },
            { type: 'unbind', target: 'A.b-B.a', bondLabel: '!1' },
            { type: 'state_change', target: 'A.Y', from: 'U', to: 'P' },
            { type: 'add_molecule', target: 'C' },
          ],
        }}
      />,
    );

    const html = container.innerHTML;
    expect(html).toContain('bg-emerald-700 text-white');
    expect(html).toContain('bg-rose-700 text-white');
    expect(html).toContain('bg-sky-700 text-white');
    expect(html).toContain('bg-violet-700 text-white');
    expect(html).not.toContain('bg-emerald-500');
    expect(html).not.toContain('bg-rose-500');
    expect(html).not.toContain('bg-sky-500');
    expect(html).not.toContain('bg-violet-500');
  });

  it('uses WCAG AA red-700/red-300 contrast for invalid DesignerPanelContent logic parser cards', () => {
    const { container } = render(
      <DesignerPanel
        text="this is invalid syntax"
        onTextChange={vi.fn()}
        onCodeChange={vi.fn()}
        onParse={vi.fn(async () => null)}
        onSimulate={vi.fn()}
      />,
    );

    const invalidType = within(container).getByText('INVALID');
    expect(invalidType.className).not.toContain('opacity-70');
    expect(invalidType.className).toContain('text-slate-700');

    const errorEl = container.querySelector('.text-red-700');
    expect(errorEl).not.toBeNull();
    expect(errorEl?.className).toContain('dark:text-red-300');
    expect(container.querySelector('.text-red-600')).toBeNull();
  });
});
