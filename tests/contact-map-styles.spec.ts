import { describe, expect, it } from 'vitest';
import { getContactMapStyles } from '../components/ContactMapViewer';

// This suite validates that the Cytoscape styles used by the contact map
// viewer position molecule labels at the top of their boxes.  A regression
// caused the label to sit in the middle of parent molecules, obscuring the
// component circles; the bugfix is captured here so it cannot accidentally
// regress.

describe('contact map cytoscape styles', () => {
  it('top-aligns molecule labels', () => {
    const styles = getContactMapStyles(false);
    const parentRule = styles.find((s: any) => s.selector === 'node[type = "molecule"]:parent');
    expect(parentRule).toBeDefined();
    expect(parentRule.style['text-valign']).toBe('top');
    expect(parentRule.style['text-margin-y']).toBe(20);

    const molRule = styles.find((s: any) => s.selector === 'node[type = "molecule"]');
    expect(molRule).toBeDefined();
    expect(molRule.style['text-valign']).toBe('top');
  });

  it('avoids deprecated Cytoscape "label" width and height values', () => {
    for (const isDark of [false, true]) {
      const styles = getContactMapStyles(isDark);
      for (const rule of styles) {
        expect(rule.style?.width).not.toBe('label');
        expect(rule.style?.height).not.toBe('label');
      }
    }
  });

  it('uses a dark surface background for molecule nodes in dark mode so white labels stay readable', () => {
    const darkStyles = getContactMapStyles(true);
    const baseNode = darkStyles.find((s: any) => s.selector === 'node');
    const molRule = darkStyles.find((s: any) => s.selector === 'node[type = "molecule"]');
    expect(baseNode?.style?.color).toBe('#ffffff');
    expect(molRule?.style?.['background-color']).toBe('#334155');
    expect(molRule?.style?.['background-color']).not.toBe('#D2D2D2');

    const lightStyles = getContactMapStyles(false);
    const lightMolRule = lightStyles.find((s: any) => s.selector === 'node[type = "molecule"]');
    expect(lightMolRule?.style?.['background-color']).toBe('#D2D2D2');
  });
});
