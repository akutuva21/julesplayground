// @vitest-environment jsdom
import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { parseBNGL as parseBNGLStrict } from '../services/parseBNGL';
import {
  DesignerPanelContent,
  getDesignerGrammarSyncState,
} from '../components/DesignerPanelContent';
import { ProfileLikelihoodTab } from '../components/tabs/ProfileLikelihoodTab';

vi.mock('../components/MonacoEditor', () => {
  const MockMonacoEditor = ({ value }: { value?: string }) => <pre data-testid="mock-monaco">{value}</pre>;
  return { default: MockMonacoEditor, MonacoEditor: MockMonacoEditor };
});

const SIMPLE_XY_MODEL = `begin model
begin parameters
  kx 0.5
  ky 0.2
end parameters
begin molecule types
  X()
  Y()
end molecule types
begin seed species
  X() 100
  Y() 0
end seed species
begin observables
  Molecules Xobs X()
  Molecules Yobs Y()
end observables
begin reaction rules
  X() -> Y() kx
end reaction rules
end model`;

describe('DesignerPanelContent grammar UX', () => {
  it('reports clear disabled reasons for empty and invalid grammar input', () => {
    const emptyState = getDesignerGrammarSyncState('   ', [], '');
    expect(emptyState.canSync).toBe(false);
    expect(emptyState.reason).toMatch(/Enter at least one biological statement/i);

    const invalidState = getDesignerGrammarSyncState(
      'not valid syntax',
      [{ type: 'INVALID', isValid: false }],
      '',
    );
    expect(invalidState.canSync).toBe(false);
    expect(invalidState.reason).toMatch(/No valid biological statements found/i);

    const validState = getDesignerGrammarSyncState(
      'Define A',
      [{ type: 'DEFINITION', isValid: true }],
      'begin model\nend model',
    );
    expect(validState.canSync).toBe(true);
    expect(validState.reason).toBeNull();
  });

  it('allows clearing input without snapping back and disables Sync and Visualize with feedback', () => {
    const Harness: React.FC = () => {
      const [text, setText] = useState('');
      return (
        <DesignerPanelContent
          text={text}
          onTextChange={setText}
          onCodeChange={vi.fn()}
          onParse={vi.fn().mockResolvedValue(null)}
          onSimulate={vi.fn()}
        />
      );
    };

    render(<Harness />);
    const textarea = screen.getByLabelText('Natural language input') as HTMLTextAreaElement;
    // Initial mount populates the starter example once
    expect(textarea.value).toContain('Define Lck');

    // Clearing the textarea must stay empty (not reset back to default) and disable Sync
    fireEvent.change(textarea, { target: { value: '' } });
    expect(textarea.value).toBe('');
    const syncBtn = screen.getByRole('button', { name: /Sync and Visualize/i });
    expect(syncBtn.hasAttribute('disabled')).toBe(true);
    expect(syncBtn.getAttribute('title')).toMatch(/Enter at least one biological statement/i);
    expect(screen.getByRole('button', { name: /Load Example/i })).toBeTruthy();

    // Unrecognized text disables Sync and displays an alert banner
    fireEvent.change(textarea, { target: { value: 'totally invalid random gibberish 12345 ???' } });
    expect(syncBtn.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/No valid biological statements found/i);
  });
});

describe('ProfileLikelihoodTab pre-run validation and responsive layout', () => {
  it('disables Start Analysis with plain-English guidance on mismatched observables, empty data, and zero selected params', () => {
    const model = parseBNGLStrict(SIMPLE_XY_MODEL);
    render(<ProfileLikelihoodTab model={model} />);

    // Default data has columns A, B which do not match Xobs, Yobs
    const startButtons = screen.getAllByRole('button', { name: /Start Analysis/i });
    for (const btn of startButtons) {
      expect(btn.hasAttribute('disabled')).toBe(true);
      expect(btn.getAttribute('title')).toMatch(/must match model observables/i);
    }
    expect(screen.getByRole('alert').textContent).toMatch(/must match model observables/i);

    // Clearing data shows empty-data guidance
    fireEvent.click(screen.getByRole('button', { name: /^Clear$/i }));
    expect(screen.getByRole('alert').textContent).toMatch(/Provide experimental CSV data or click Auto-Generate/i);

    // Providing matching CSV enables Start Analysis
    const editor = screen.getByLabelText('Experimental data editor');
    fireEvent.change(editor, { target: { value: 'time, Xobs, Yobs\n0, 100, 0\n5, 20, 80' } });
    for (const btn of screen.getAllByRole('button', { name: /Start Analysis/i })) {
      expect(btn.hasAttribute('disabled')).toBe(false);
    }

    // Unchecking all parameters disables Start Analysis with explicit hint
    for (const cb of screen.getAllByRole('checkbox')) {
      const labelText = cb.closest('label')?.textContent ?? '';
      if (labelText.includes('kx') || labelText.includes('ky')) {
        fireEvent.click(cb);
      }
    }
    expect(screen.getByRole('alert').textContent).toMatch(/Select at least one parameter/i);
  });
});
