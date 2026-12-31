// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { FIMHeatmap } from '../../components/FIMHeatmap';
import { Button } from '../../components/ui/Button';
import { CheatsheetModal } from '../../components/CheatsheetModal';
import { MoleculeGlyph } from '../../components/MoleculeGlyph';

describe('Perf & UX/a11y regressions (2026-12-31)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark', 'light');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.documentElement.classList.remove('dark', 'light');
  });

  it('FIMHeatmap renders theme-aware cell strokes and updates live on light/dark toggle', async () => {
    localStorage.setItem('theme', 'dark');
    document.documentElement.classList.add('dark');

    const { container } = render(
      <FIMHeatmap
        correlations={[
          [1, -0.5],
          [-0.5, 1],
        ]}
        paramNames={['kf', 'kr']}
      />,
    );

    const rects = Array.from(container.querySelectorAll('svg rect'));
    expect(rects).toHaveLength(4);
    expect(rects.every((rect) => rect.getAttribute('stroke') === '#334155')).toBe(true);

    await act(async () => {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(rects.every((rect) => rect.getAttribute('stroke') === '#eee')).toBe(true);
  });

  it('Button defaults to type="button", preserves explicit type="submit", and omits literal undefined class', () => {
    render(
      <>
        <Button>Action</Button>
        <Button type="submit">Submit</Button>
      </>,
    );

    const actionBtn = screen.getByRole('button', { name: 'Action' });
    const submitBtn = screen.getByRole('button', { name: 'Submit' });

    expect(actionBtn.getAttribute('type')).toBe('button');
    expect(actionBtn.className).not.toContain('undefined');
    expect(submitBtn.getAttribute('type')).toBe('submit');
  });

  it('CheatsheetModal sets explicit type="button" on header and footer close buttons', () => {
    render(<CheatsheetModal isOpen={true} onClose={vi.fn()} />);

    const headerClose = screen.getByRole('button', { name: 'Close cheatsheet' });
    const footerClose = screen.getByRole('button', { name: 'Close' });
    expect(headerClose.getAttribute('type')).toBe('button');
    expect(footerClose.getAttribute('type')).toBe('button');
  });

  it('MoleculeGlyph renders WCAG AA contrast classes for context sites and bond requirement glyphs', () => {
    const { container } = render(
      <MoleculeGlyph
        molecule={{
          name: 'EGFR',
          components: [
            { name: 'l', role: 'context', bondRequirement: 'free' },
            { name: 'r', role: 'transformed', state: 'p', bondLabel: '!1', bondRequirement: 'bound' },
          ],
        }}
      />,
    );

    const html = container.innerHTML;
    expect(html).not.toContain('text-slate-400');
    expect(html).not.toContain('text-slate-500');
    expect(html).toContain('text-slate-700');
    expect(html).toContain('text-slate-600 dark:text-slate-300');
  });
});
