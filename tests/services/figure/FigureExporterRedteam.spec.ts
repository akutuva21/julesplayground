// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  encodeTIFF,
  exportFigure,
  extractSVGDims,
} from '../../../src/services/figure/FigureExporter';

describe('FigureExporter EPS, RGB alpha compositing, and SVG dimension parsing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('extracts unitless and px SVG dimensions from the root tag without being hijacked by child elements', () => {
    const MM_TO_PX = 3.7795275591;
    const svgPx = '<svg width="800px" height="600px"><rect width="10mm" height="10mm" /></svg>';
    expect(extractSVGDims(svgPx)).toEqual({
      widthMm: 800 / MM_TO_PX,
      heightMm: 600 / MM_TO_PX,
      widthPx: 800,
      heightPx: 600,
    });

    const svgUnitless = '<svg width="640" height="480"></svg>';
    expect(extractSVGDims(svgUnitless)).toEqual({
      widthMm: 640 / MM_TO_PX,
      heightMm: 480 / MM_TO_PX,
      widthPx: 640,
      heightPx: 480,
    });
  });

  it('composites transparent and semi-transparent RGBA pixels over white in encodeTIFF', () => {
    const rgba = new Uint8ClampedArray([
      0, 0, 0, 0,         // fully transparent -> white (255, 255, 255)
      255, 0, 0, 255,     // opaque red -> (255, 0, 0)
      0, 0, 255, 128,     // ~50% blue over white -> (~127, ~127, 255)
    ]);
    const tiff = encodeTIFF(rgba, 3, 1, 300);
    const rgbStart = tiff.length - 9;

    // Pixel 0: white instead of black
    expect([tiff[rgbStart], tiff[rgbStart + 1], tiff[rgbStart + 2]]).toEqual([255, 255, 255]);
    // Pixel 1: exact opaque red
    expect([tiff[rgbStart + 3], tiff[rgbStart + 4], tiff[rgbStart + 5]]).toEqual([255, 0, 0]);
    // Pixel 2: blended blue over white
    expect(tiff[rgbStart + 6]).toBeGreaterThan(120);
    expect(tiff[rgbStart + 7]).toBeGreaterThan(120);
    expect(tiff[rgbStart + 8]).toBe(255);
  });

  it('emits valid PostScript row buffer syntax (picstr) and white-composited hex data in EPS export', async () => {
    const originalCreateElement = document.createElement.bind(document);
    const fillRectSpy = vi.fn();
    const rgbaPixels = new Uint8ClampedArray([
      0, 0, 0, 0,       // transparent -> ffffff
      255, 0, 0, 255,   // red -> ff0000
      0, 255, 0, 255,   // green -> 00ff00
      0, 0, 255, 255,   // blue -> 0000ff
    ]);

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName.toLowerCase() === 'canvas') {
        const fakeCanvas = {
          width: 0,
          height: 0,
          getContext: () => ({
            fillStyle: '',
            fillRect: fillRectSpy,
            drawImage: vi.fn(),
            getImageData: () => ({ data: rgbaPixels }),
          }),
        };
        return fakeCanvas as unknown as HTMLCanvasElement;
      }
      return originalCreateElement(tagName);
    });

    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-svg'),
      revokeObjectURL: vi.fn(),
    });

    class MockImage {
      onload: (() => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', MockImage);

    // 2px x 2px at 300 DPI => 2 * 25.4 / 300 mm
    const mmFor2Px = (2 * 25.4) / 300;
    const result = await exportFigure({
      svg: '<svg width="2" height="2"></svg>',
      format: 'eps',
      widthMm: mmFor2Px,
      heightMm: mmFor2Px,
      filename: 'test.eps',
    });

    const epsText = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(result.blob);
    });

    expect(fillRectSpy).toHaveBeenCalledWith(0, 0, 2, 2);
    expect(epsText).toContain('/picstr 6 string def');
    expect(epsText).toContain('{currentfile picstr readhexstring pop} false 3 colorimage');
    expect(epsText).not.toContain('currentfile 3 mul');
    expect(epsText).toContain('ffffffff000000ff000000ff');
  });
});
