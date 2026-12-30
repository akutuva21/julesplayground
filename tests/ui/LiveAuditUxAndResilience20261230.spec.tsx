// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockFindCatalogExampleByQuery, mockLoadModelCode, mockDownloadTextFile } = vi.hoisted(() => ({
  mockFindCatalogExampleByQuery: vi.fn(),
  mockLoadModelCode: vi.fn(),
  mockDownloadTextFile: vi.fn(),
}));

vi.mock('../../services/modelCatalog', () => ({
  findCatalogExampleByQuery: mockFindCatalogExampleByQuery,
}));

vi.mock('../../services/modelLoader', () => ({
  loadModelCode: mockLoadModelCode,
}));

vi.mock('../../src/utils/download', () => ({
  downloadTextFile: mockDownloadTextFile,
}));

import {
  parseParameters,
  countNonNumericParameters,
  updateParameterInCode,
} from '../../src/utils/bnglManipulation';
import { ParameterPanel } from '../../components/ParameterPanel';
import { EditorPanel } from '../../components/EditorPanel';
import { JupyterExportTab } from '../../components/tabs/JupyterExportTab';
import { ModelExplorerTab } from '../../components/tabs/ModelExplorerTab';
import type { BNGLModel } from '../../types';

const SAMPLE_MODEL: BNGLModel = {
  name: 'AB',
  parameters: { ka: 0.01 },
  moleculeTypes: [{ name: 'A', components: [] }],
  species: [{ name: 'A()', initialConcentration: 100 }],
  observables: [{ name: 'A_tot', type: 'Molecules', pattern: 'A()' }],
  reactions: [],
  reactionRules: [],
};

describe('Live audit UX and resilience regressions (2026-12-30)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Parameter Sliders & BNGL parameter parsing', () => {
    it('supports BNG2 = syntax and indexed parameters while ignoring arithmetic expressions', () => {
      const code = [
        'begin model',
        'begin parameters',
        '  ka = 0.01 # binding rate',
        '  kb=0.05',
        '  1 kc 2.5e-3',
        '  k_expr 2*ka',
        '  k_pow 10^3',
        '  k_zero 0',
        'end parameters',
        'end model',
      ].join('\n');

      const params = parseParameters(code);
      expect(params.map((p) => [p.name, p.value])).toEqual([
        ['ka', 0.01],
        ['kb', 0.05],
        ['kc', 0.0025],
        ['k_zero', 0],
      ]);
      expect(countNonNumericParameters(code)).toBe(2);

      const updatedEq = updateParameterInCode(code, params[0], 0.02);
      expect(updatedEq).toContain('  ka = 0.02 # binding rate');
      expect(updatedEq).toContain('  k_expr 2*ka');

      const updatedIndexed = updateParameterInCode(code, params[2], 0.005);
      expect(updatedIndexed).toContain('  1 kc 0.005');
    });

    it('clears stale sliders on model switch, guides 0-parameter models, keeps zero params non-negative, and resets modified sliders', () => {
      const onCodeChange = vi.fn();
      const modelWithParams = [
        'begin model',
        'begin parameters',
        '  ka = 0.01',
        '  k_expr 2*ka',
        '  k_zero 0',
        'end parameters',
        'end model',
      ].join('\n');

      const view = render(<ParameterPanel code={modelWithParams} onCodeChange={onCodeChange} />);

      // Expression parameter is omitted, = parameter is included, zero parameter has non-negative min=0
      expect(screen.queryByLabelText('k_expr')).toBeNull();
      const kaSlider = screen.getByLabelText('ka') as HTMLInputElement;
      const zeroSlider = screen.getByLabelText('k_zero') as HTMLInputElement;
      expect(zeroSlider.min).toBe('0');
      expect(zeroSlider.max).toBe('1');
      expect(screen.getByText(/1 formula-defined parameter omitted from sliders/i)).toBeTruthy();

      // Drag ka without pointerup, then reset sliders
      fireEvent.change(kaSlider, { target: { value: '0.30103' } });
      expect(onCodeChange).toHaveBeenCalledTimes(1);
      expect(onCodeChange.mock.calls[0][0]).toContain('ka = 0.02');

      const resetBtn = screen.getByRole('button', { name: /Reset sliders/i });
      fireEvent.click(resetBtn);
      expect(onCodeChange).toHaveBeenCalledTimes(2);
      expect(onCodeChange.mock.calls[1][0]).toContain('ka = 0.01');

      // Drag again without pointerup, then switch to a 0-parameter model: stale sliders must clear
      fireEvent.change(kaSlider, { target: { value: '0.5' } });
      view.rerender(
        <ParameterPanel
          code={'begin model\nbegin reaction rules\n  A() -> 0 0.1\nend reaction rules\nend model'}
          onCodeChange={onCodeChange}
        />,
      );
      expect(screen.queryByLabelText('ka')).toBeNull();
      expect(screen.getByRole('status').textContent).toMatch(/No adjustable numeric parameters/i);
    });
  });

  describe('EditorPanel local file upload guards', () => {
    it('rejects unsupported, empty, and binary files without overwriting current BNGL code', async () => {
      const onCodeChange = vi.fn();
      const onLoadCode = vi.fn();
      const onParse = vi.fn(async () => SAMPLE_MODEL);

      render(
        <EditorPanel
          code={'begin model\n# KEEP ME\nend model'}
          onCodeChange={onCodeChange}
          onLoadCode={onLoadCode}
          onParse={onParse}
          onSimulate={vi.fn()}
          isSimulating={false}
          modelExists={true}
          model={SAMPLE_MODEL}
          validationWarnings={[]}
          editorMarkers={[]}
        />,
      );

      const input = screen.getByTestId('editor-load-input') as HTMLInputElement;

      // 1. Unsupported extension (.png)
      const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00])], 'diagram.png', {
        type: 'image/png',
      });
      fireEvent.change(input, { target: { files: [pngFile] } });
      expect(screen.getByRole('alert').textContent).toMatch(/Unsupported file "diagram\.png"/i);
      expect(onCodeChange).not.toHaveBeenCalled();
      expect(onLoadCode).not.toHaveBeenCalled();
      expect(onParse).not.toHaveBeenCalled();

      // 2. Empty .bngl file (0 bytes)
      const emptyFile = new File([], 'empty.bngl', { type: 'text/plain' });
      fireEvent.change(input, { target: { files: [emptyFile] } });
      expect(screen.getByRole('alert').textContent).toMatch(/Selected file "empty\.bngl" is empty/i);
      expect(onCodeChange).not.toHaveBeenCalled();

      // 3. Binary bytes disguised with .bngl extension
      const binaryBngl = new File(['ABC\0DEF'], 'fake.bngl', { type: 'application/octet-stream' });
      fireEvent.change(input, { target: { files: [binaryBngl] } });
      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toMatch(/appears to be a binary file/i);
      });
      expect(onCodeChange).not.toHaveBeenCalled();
      expect(onLoadCode).not.toHaveBeenCalled();

      // 4. Dismissible alert
      fireEvent.click(screen.getByRole('button', { name: /Dismiss file upload error/i }));
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  describe('JupyterExportTab validation, sanitization, and inline error handling', () => {
    it('disables export with tooltip and guidance on whitespace-only editor input', () => {
      render(<JupyterExportTab model={null} bnglCode={'   \n  '} results={null} />);

      const btn = screen.getByRole('button', { name: /Download Analysis Notebook/i }) as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
      expect(btn.getAttribute('title')).toMatch(/Enter or load a BNGL model/i);
      expect(screen.getByRole('status').textContent).toMatch(/Enter BNGL code/i);
    });

    it('sanitizes punctuation-only model names and reports errors inline instead of calling window.alert', () => {
      const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
      const punctuationModel: BNGLModel = { ...SAMPLE_MODEL, name: '!!!' };

      const { rerender } = render(
        <JupyterExportTab
          model={punctuationModel}
          bnglCode={'begin model\nend model'}
          results={null}
        />,
      );

      const btn = screen.getByRole('button', { name: /Download Analysis Notebook/i });
      fireEvent.click(btn);
      expect(mockDownloadTextFile).toHaveBeenCalledWith(
        expect.any(String),
        'model_analysis.ipynb',
        'application/x-ipynb+json',
      );
      expect(screen.getByRole('status').textContent).toContain('Downloaded model_analysis.ipynb');

      mockDownloadTextFile.mockImplementationOnce(() => {
        throw new Error('Disk full');
      });
      rerender(
        <JupyterExportTab
          model={{ ...SAMPLE_MODEL, name: 'EGFR Signaling' }}
          bnglCode={'begin model\nend model'}
          results={null}
        />,
      );
      fireEvent.click(btn);
      expect(alertSpy).not.toHaveBeenCalled();
      expect(screen.getByRole('alert').textContent).toContain('Disk full');
    });
  });

  describe('ModelExplorerTab error handling and race cancellation', () => {
    it('surfaces an inline alert for unknown models and failed fetches without unhandled rejections', async () => {
      const onLoadModel = vi.fn();
      mockFindCatalogExampleByQuery.mockResolvedValueOnce(undefined);

      render(<ModelExplorerTab onLoadModel={onLoadModel} />);

      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'LOAD_MODEL', id: 'missing_model_42' },
        }),
      );

      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toMatch(/Model "missing_model_42" was not found/i);
      });
      expect(onLoadModel).not.toHaveBeenCalled();

      mockFindCatalogExampleByQuery.mockResolvedValueOnce({
        id: 'Faeder_2003',
        name: 'Faeder 2003',
      });
      mockLoadModelCode.mockRejectedValueOnce(new Error('Failed to fetch'));

      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'LOAD_MODEL', id: 'Faeder_2003' },
        }),
      );

      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toMatch(/Could not load model "Faeder_2003": Failed to fetch/i);
      });
      expect(onLoadModel).not.toHaveBeenCalled();
    });

    it('cancels stale in-flight model loads when a newer model is selected', async () => {
      const onLoadModel = vi.fn();
      let resolveFirst!: (code: string) => void;
      const firstCodePromise = new Promise<string>((resolve) => {
        resolveFirst = resolve;
      });

      mockFindCatalogExampleByQuery
        .mockResolvedValueOnce({ id: 'slow_model', name: 'Slow Model' })
        .mockResolvedValueOnce({ id: 'fast_model', name: 'Fast Model', code: 'begin model\n# fast\nend model' });
      mockLoadModelCode.mockReturnValueOnce(firstCodePromise);

      render(<ModelExplorerTab onLoadModel={onLoadModel} />);

      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'LOAD_MODEL', id: 'slow_model' },
        }),
      );
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'LOAD_MODEL', id: 'fast_model' },
        }),
      );

      await waitFor(() => {
        expect(onLoadModel).toHaveBeenCalledWith('begin model\n# fast\nend model', 'Fast Model', 'fast_model');
      });

      resolveFirst('begin model\n# stale slow\nend model');
      await new Promise((r) => setTimeout(r, 20));
      expect(onLoadModel).toHaveBeenCalledTimes(1);
    });
  });
});
