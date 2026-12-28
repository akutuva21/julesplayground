// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ResultsChart } from '../../components/ResultsChart';
import ShareModal from '../../components/ShareModal';
import { SimulationControls } from '../../components/SimulationControls';

describe('recovering from input and browser limits', () => {
  it('reopens options rather than dispatching an unsupported output count', () => {
    const onRun = vi.fn();
    render(<SimulationControls onRun={onRun} isSimulating={false} modelExists />);
    const configure = screen.getByRole('button', { name: 'Configure simulation options' });
    fireEvent.click(configure);
    fireEvent.change(screen.getByLabelText('Steps'), { target: { value: '10000001' } });
    fireEvent.click(configure);
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));
    expect(onRun).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('10,000,000');
    fireEvent.change(screen.getByLabelText('Steps'), { target: { value: '1e7' } });
    fireEvent.click(configure);
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));
    expect(onRun).toHaveBeenCalledWith(expect.objectContaining({ n_steps: 10_000_000 }));
  });

  it('selects the entire link for manual copying when the clipboard is blocked', async () => {
    vi.stubGlobal('navigator', Object.create(window.navigator, {
      clipboard: { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } },
    }));
    try {
      render(<ShareModal code="begin model" onClose={() => {}} />);
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
      expect((await screen.findByRole('alert')).textContent).toMatch(/Ctrl\+C/);
      const link = screen.getByLabelText<HTMLInputElement>('Shareable Link');
      expect(document.activeElement).toBe(link);
      expect([link.selectionStart, link.selectionEnd]).toEqual([0, link.value.length]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('restores every series and clears the search when resetting a filtered plot', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    try {
      const change = vi.fn();
      render(<ResultsChart results={{ headers: ['time', 'A', 'B'], data: [{ time: 0, A: 1, B: 2 }] }}
        model={null} visibleSpecies={new Set(['B'])} onVisibleSpeciesChange={change} />);
      fireEvent.click(screen.getByText('Search'));
      fireEvent.change(screen.getByLabelText('Filter series'), { target: { value: 'B' } });
      fireEvent.click(screen.getByText('Reset View'));
      expect(screen.queryByLabelText('Filter series')).toBeNull();
      expect(change).toHaveBeenCalledWith(new Set(['A', 'B']));
      fireEvent.click(screen.getByText('Search'));
      expect(screen.getByLabelText<HTMLInputElement>('Filter series').value).toBe('');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
