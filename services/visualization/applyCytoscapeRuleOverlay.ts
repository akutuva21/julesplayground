/**
 * Apply rule overlay highlighting to an existing Cytoscape contact map.
 *
 * Port of RuleBender's VisualRule.pack() which assigns nodes to center
 * (red) and context (blue) aggregate bubbles.
 *
 * Strategy:
 * 1. Dim all elements
 * 2. Highlight CENTER elements (bonds added/removed, state changes) in red
 * 3. Highlight CONTEXT elements (tested components, preserved bonds) in blue
 * 4. Un-dim parent molecule nodes for any highlighted child
 */

import cytoscape from 'cytoscape';
import type { RuleOverlay } from './ruleOverlay';

/**
 * Apply rule overlay highlighting to a Cytoscape contact map instance.
 *
 * The contact map builder creates nodes with these data attributes:
 *   - Molecule nodes: id is numeric string, label is molecule name
 *   - Component nodes: id is "molIdx.compIdx", label is component name,
 *     parent is molecule id
 *   - State nodes: id is "molIdx.compIdx.stateIdx", label is state name,
 *     parent is component id
 *   - Edges: from/to are component node ids
 *
 * We need to reverse-map "Mol.Comp" keys from RuleOverlay back to these
 * numeric IDs using node labels.
 */
export function applyCytoscapeRuleOverlay(
  cy: cytoscape.Core,
  overlay: RuleOverlay | null,
): void {
  // Reset all elements to default
  cy.elements().removeClass('rule-center rule-context rule-dimmed');

  if (!overlay) return;

  // Build reverse lookup: moleculeName -> molecule node id
  const molNameToId = new Map<string, string>();
  cy.nodes().forEach(node => {
    const nodeData = node.data();
    // Molecule nodes have type 'molecule' (or, in minimal test graphs without type,
    // numeric IDs without '.' and not starting with 'compartment_').
    const isMolecule =
      nodeData.type === 'molecule' ||
      (nodeData.type === undefined &&
        !nodeData.id.includes('.') &&
        !nodeData.id.startsWith('compartment_'));
    if (isMolecule && nodeData.label) {
      molNameToId.set(nodeData.label, nodeData.id);
    }
  });

  // Build reverse lookup: "Mol.Comp" -> component node(s)
  // Only match actual component nodes whose parent is a molecule node so that
  // state nodes ("comp.state") and compartmentalized molecules ("Comp.Mol")
  // cannot collide with real "Mol.Comp" keys.
  const molCompToNodes = new Map<string, cytoscape.NodeCollection>();
  cy.nodes().forEach(node => {
    const nodeData = node.data();
    if (!nodeData.parent || !nodeData.label) return;
    const isComponent =
      nodeData.type === 'component' ||
      (nodeData.type === undefined && nodeData.id.includes('.'));
    if (!isComponent) return;

    const parentNode = cy.getElementById(nodeData.parent);
    if (parentNode.length === 0) return;
    const parentData = parentNode.data();
    const parentIsMolecule =
      parentData.type === 'molecule' ||
      (parentData.type === undefined && !String(parentData.id ?? '').startsWith('compartment_'));
    if (!parentIsMolecule) return;

    const parentLabel = parentData.label;
    if (parentLabel) {
      const key = `${parentLabel}.${nodeData.label}`;
      const existing = molCompToNodes.get(key);
      if (existing) {
        molCompToNodes.set(key, existing.union(node));
      } else {
        molCompToNodes.set(key, cy.collection().union(node));
      }
    }
  });

  // Dim everything first
  cy.elements().addClass('rule-dimmed');

  // --- Highlight CENTER elements ---

  // State changes: find component nodes by Mol.Comp key
  for (const key of overlay.center.stateChanges) {
    const nodes = molCompToNodes.get(key);
    if (nodes) {
      highlightCenter(cy, nodes);
    }
  }

  // Bonds added/removed: find edges between component nodes
  const allCenterBonds = [
    ...overlay.center.bondsAdded,
    ...overlay.center.bondsRemoved,
  ];
  for (const [src, tgt] of allCenterBonds) {
    const srcNodes = molCompToNodes.get(src);
    const tgtNodes = molCompToNodes.get(tgt);
    if (srcNodes && tgtNodes) {
      highlightCenter(cy, srcNodes);
      highlightCenter(cy, tgtNodes);
      // Find edges between them
      srcNodes.edgesWith(tgtNodes)
        .removeClass('rule-dimmed')
        .addClass('rule-center');
    }
  }

  // Molecules added/removed: highlight entire molecule group
  const allCenterMols = [
    ...overlay.center.moleculesAdded,
    ...overlay.center.moleculesRemoved,
  ];
  for (const mol of allCenterMols) {
    const molId = molNameToId.get(mol);
    if (molId) {
      const molNode = cy.getElementById(molId);
      molNode.removeClass('rule-dimmed').addClass('rule-center');
      // Also highlight children
      molNode.descendants()
        .removeClass('rule-dimmed')
        .addClass('rule-center');
    }
  }

  // --- Highlight CONTEXT elements ---

  for (const key of overlay.context.testedComponents) {
    const nodes = molCompToNodes.get(key);
    if (nodes) {
      // Only context if not already center
      highlightContext(cy, nodes);
    }
  }

  for (const [src, tgt] of overlay.context.requiredBonds) {
    const srcNodes = molCompToNodes.get(src);
    const tgtNodes = molCompToNodes.get(tgt);
    if (srcNodes && tgtNodes) {
      highlightContext(cy, srcNodes);
      highlightContext(cy, tgtNodes);
      srcNodes.edgesWith(tgtNodes)
        .filter(':not(.rule-center)')
        .removeClass('rule-dimmed')
        .addClass('rule-context');
    }
  }

  // Un-dim all ancestor aggregates (component, molecule, compartment) for anything highlighted
  cy.nodes('.rule-center, .rule-context').forEach(node => {
    node.ancestors().removeClass('rule-dimmed');
  });
}

function highlightCenter(
  _cy: cytoscape.Core,
  nodes: cytoscape.NodeCollection,
): void {
  nodes.removeClass('rule-dimmed').addClass('rule-center');
  // Also highlight children (state nodes under component)
  nodes.descendants()
    .removeClass('rule-dimmed')
    .addClass('rule-center');
}

function highlightContext(
  _cy: cytoscape.Core,
  nodes: cytoscape.NodeCollection,
): void {
  nodes
    .filter(':not(.rule-center)')
    .removeClass('rule-dimmed')
    .addClass('rule-context');
  // Also highlight children
  nodes.descendants()
    .filter(':not(.rule-center)')
    .removeClass('rule-dimmed')
    .addClass('rule-context');
}

/** Cytoscape stylesheet entries for rule overlay classes */
export const ruleOverlayStyles: cytoscape.StylesheetCSS[] = [
  {
    selector: 'node.rule-center',
    css: {
      'border-color': '#e74c3c',
      'border-width': 3,
      'background-color': '#fdedec',
      'z-index': 10,
    },
  },
  {
    selector: 'node.rule-center:parent',
    css: {
      'border-color': '#e74c3c',
      'border-width': 3,
      'background-color': '#fcf0f0',
      'background-opacity': 0.4,
    },
  },
  {
    selector: 'edge.rule-center',
    css: {
      'line-color': '#e74c3c',
      'width': 3,
      'z-index': 10,
    },
  },
  {
    selector: 'node.rule-context',
    css: {
      'border-color': '#3498db',
      'border-width': 2,
      'background-color': '#eaf2f8',
      'z-index': 5,
    },
  },
  {
    selector: 'node.rule-context:parent',
    css: {
      'border-color': '#3498db',
      'border-width': 2,
      'background-color': '#eef6fc',
      'background-opacity': 0.3,
    },
  },
  {
    selector: 'edge.rule-context',
    css: {
      'line-color': '#3498db',
      'width': 2,
      'line-style': 'dashed',
      'z-index': 5,
    },
  },
  {
    selector: '.rule-dimmed',
    css: {
      'opacity': 0.15,
    },
  },
];
