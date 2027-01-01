// @vitest-environment jsdom

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { registerBnglMonacoSupport } from '../../src/utils/monacoBnglSetup';
import { Tabs, TabList, Tab, TabPanels, TabPanel } from '../../components/ui/Tabs';
import { VersionHistoryTab } from '../../components/tabs/VersionHistoryTab';
import {
  clearModelVersionDAG,
  getVersionHistoryKey,
  recordModelSnapshot,
} from '../../services/versionHistoryStore';
import type { BNGLModel } from '../../types';

function relativeLuminance(hex: string): number {
  const clean = hex.replace(/^#/, '');
  const [r, g, b] = [0, 2, 4]
    .map((offset) => parseInt(clean.slice(offset, offset + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const BASE_MODEL_CODE = `begin model
begin parameters
  kf 0.1
  kr 0.05
end parameters
begin molecule types
  A(b)
  B(a)
end molecule types
begin seed species
  A(b) 100
  B(a) 100
end seed species
begin observables
  Molecules AB A(b!1).B(a!1)
end observables
begin reaction rules
  bind: A(b) + B(a) -> A(b!1).B(a!1) kf
  unbind: A(b!1).B(a!1) -> A(b) + B(a) kr
end reaction rules
end model`;

const EDITED_MODEL_CODE = `begin model
begin parameters
  kf 0.25
  k_new 0.5
end parameters
begin molecule types
  A(b,s~u~p)
  B(a)
end molecule types
begin seed species
  A(b,s~u) 100
  B(a) 100
end seed species
begin observables
  Molecules AB A(b!1).B(a!1)
end observables
begin reaction rules
  bind: A(b,s~u) + B(a) -> A(b!1,s~u).B(a!1) kf
  phos: A(b!1,s~u).B(a!1) -> A(b!1,s~p).B(a!1) k_new
end reaction rules
end model`;

const MOCK_MODEL = {
  name: 'vh_contrast_test',
  parameters: { kf: 0.25, k_new: 0.5 },
  moleculeTypes: [{ name: 'A', components: ['b', 's~u~p'] }],
  species: [{ name: 'A(b,s~u)', initialConcentration: 100, isConstant: false }],
  observables: [{ type: 'Molecules', name: 'AB', pattern: 'A(b!1).B(a!1)' }],
  reactionRules: [],
} as unknown as BNGLModel;

describe('2027-01-01 perf & UX/a11y regressions', () => {
  beforeEach(() => {
    localStorage.clear();
    clearModelVersionDAG(getVersionHistoryKey('vh_contrast_test', null));
  });

  afterEach(() => {
    cleanup();
  });

  it('defines WCAG AA (>= 4.5:1) token foreground colors across bngl-light and bngl-dark Monaco themes', () => {
    const definedThemes: Record<string, { rules: Array<{ token: string; foreground?: string }> }> = {};
    registerBnglMonacoSupport({
      languages: {
        getLanguages: () => [],
        register: vi.fn(),
        setMonarchTokensProvider: vi.fn(),
        setLanguageConfiguration: vi.fn(),
      },
      editor: {
        defineTheme: (name, theme) => {
          definedThemes[name] = theme as { rules: Array<{ token: string; foreground?: string }> };
        },
      },
    });

    expect(definedThemes['bngl-light']).toBeDefined();
    expect(definedThemes['bngl-dark']).toBeDefined();

    for (const rule of definedThemes['bngl-light'].rules) {
      if (!rule.foreground) continue;
      expect(
        contrastRatio(rule.foreground, 'FFFFFF'),
        `bngl-light token "${rule.token}" (#${rule.foreground}) on #FFFFFF`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    for (const rule of definedThemes['bngl-dark'].rules) {
      if (!rule.foreground) continue;
      expect(
        contrastRatio(rule.foreground, '0F172A'),
        `bngl-dark token "${rule.token}" (#${rule.foreground}) on #0F172A`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('gives Tabs roving tabIndex, unique IDs across sibling instances, and a non-nav tablist container', () => {
    render(
      <div>
        <Tabs>
          <TabList ariaLabel="First tabs">
            <Tab>Alpha</Tab>
            <Tab>Beta</Tab>
          </TabList>
          <TabPanels>
            <TabPanel>Alpha panel</TabPanel>
            <TabPanel>Beta panel</TabPanel>
          </TabPanels>
        </Tabs>
        <Tabs>
          <TabList ariaLabel="Second tabs">
            <Tab>Gamma</Tab>
            <Tab>Delta</Tab>
          </TabList>
          <TabPanels>
            <TabPanel>Gamma panel</TabPanel>
            <TabPanel>Delta panel</TabPanel>
          </TabPanels>
        </Tabs>
      </div>,
    );

    const alpha = screen.getByRole('tab', { name: 'Alpha' });
    const beta = screen.getByRole('tab', { name: 'Beta' });
    const gamma = screen.getByRole('tab', { name: 'Gamma' });
    const delta = screen.getByRole('tab', { name: 'Delta' });

    expect(alpha.getAttribute('tabindex')).toBe('0');
    expect(beta.getAttribute('tabindex')).toBe('-1');
    expect(gamma.getAttribute('tabindex')).toBe('0');
    expect(delta.getAttribute('tabindex')).toBe('-1');

    // Sibling Tabs instances must not collide on DOM IDs
    expect(alpha.id).not.toBe(gamma.id);
    expect(alpha.getAttribute('aria-controls')).not.toBe(gamma.getAttribute('aria-controls'));

    // Tablists should be <div> elements rather than duplicate <nav> landmarks
    const tablists = screen.getAllByRole('tablist');
    expect(tablists).toHaveLength(2);
    for (const tablist of tablists) {
      expect(tablist.tagName).toBe('DIV');
    }

    // ArrowRight moves selection and roving tabIndex
    alpha.focus();
    fireEvent.keyDown(tablists[0], { key: 'ArrowRight' });
    expect(beta.getAttribute('aria-selected')).toBe('true');
    expect(beta.getAttribute('tabindex')).toBe('0');
    expect(alpha.getAttribute('tabindex')).toBe('-1');
  });

  it('uses WCAG AA diff contrast classes and explicit button types/aria-current in VersionHistoryTab', () => {
    const key = getVersionHistoryKey('vh_contrast_test', null);
    recordModelSnapshot(key, BASE_MODEL_CODE, 'Base v1', { force: true });
    recordModelSnapshot(key, EDITED_MODEL_CODE, 'Edited v2', { force: true });

    const { container } = render(
      <VersionHistoryTab
        model={MOCK_MODEL}
        bnglCode={EDITED_MODEL_CODE}
        modelName="vh_contrast_test"
        modelId={null}
        onCodeChange={vi.fn()}
        results={null}
        onSimulate={vi.fn()}
        isSimulating={false}
      />,
    );

    const timelineButton = screen.getByRole('button', { name: /Edited v2/i });
    expect(timelineButton.getAttribute('type')).toBe('button');
    expect(timelineButton.getAttribute('aria-current')).toBe('true');

    // Ensure low-contrast light-mode diff classes are gone
    expect(container.querySelector('.text-green-600')).toBeNull();
    expect(container.querySelector('.text-red-600')).toBeNull();
    expect(container.querySelector('.text-amber-600')).toBeNull();
    expect(screen.getByText(/Added \(/i)).toBeTruthy();
    expect(screen.getByText(/Removed \(/i)).toBeTruthy();
    expect(screen.getByText(/Modified \(/i)).toBeTruthy();
  });
});
