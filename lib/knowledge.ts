import type { NodeData } from './ontology';

export interface KnowledgeItem {
  id: string;
  title: string;
  category: string;
  summary: string;
  tags: string[];
  ontologyNodeId?: string;
}

export interface KnowledgeDomain {
  id: string;
  name: string;
  code: string;
  color: string;
  tagline: string;
  description: string;
  items: KnowledgeItem[];
}

/** Curated navigation metadata for the Knowledge Space; live node data remains the source of truth. */
export const KNOWLEDGE_DOMAINS: KnowledgeDomain[] = [
  {
    id: 'operations', name: 'Operations Domain', code: 'DOM-01', color: '#6366f1',
    tagline: 'Topology, routing, and active command surfaces',
    description: 'Navigate the runtime through its active operational nodes and projection views.',
    items: [
      { id: 'global-runtime', title: 'Global Runtime', category: 'Core System', summary: 'Root topology, regional coordination, and global health aggregation.', tags: ['runtime', 'topology'], ontologyNodeId: 'earth' },
      { id: 'regional-routing', title: 'Regional Routing', category: 'Network', summary: 'Regional grids, gateways, and routing relationships.', tags: ['network', 'regions'], ontologyNodeId: 'na' },
      { id: 'command-surface', title: 'Command Surface', category: 'Interface', summary: 'Node-focused control plane with snapshots, diagnostics, and command actions.', tags: ['c2', 'command'], ontologyNodeId: 'pdx' },
    ],
  },
  {
    id: 'infrastructure', name: 'Infrastructure Domain', code: 'DOM-02', color: '#10b981',
    tagline: 'Compute, storage, services, and delivery layers',
    description: 'Inspect runtime infrastructure without embedding location-specific or personally identifying data.',
    items: [
      { id: 'compute', title: 'Compute Fabric', category: 'Infrastructure', summary: 'Host, terminal, and runtime execution resources.', tags: ['compute', 'health'], ontologyNodeId: 'ws' },
      { id: 'environment', title: 'Development Environment', category: 'Platform', summary: 'Development services and local runtime dependencies.', tags: ['development', 'services'], ontologyNodeId: 'dev_env' },
      { id: 'repositories', title: 'Repository Layer', category: 'Engineering', summary: 'Source control and delivery artifacts attached to the active runtime.', tags: ['source', 'delivery'], ontologyNodeId: 'repos' },
    ],
  },
  {
    id: 'resilience', name: 'Resilience Domain', code: 'DOM-03', color: '#f59e0b',
    tagline: 'Health, recovery, and operational evidence',
    description: 'Review status, diagnostics, recent navigation, and captured visual evidence.',
    items: [
      { id: 'health', title: 'Health Signals', category: 'Observability', summary: 'Connectivity health and resource-pressure signals remain intentionally distinct.', tags: ['health', 'pressure'], ontologyNodeId: 'pdx' },
      { id: 'artifacts', title: 'Visual Artifacts', category: 'Evidence', summary: 'Snapshots captured from a projection are retained with their target node.', tags: ['snapshots', 'evidence'], ontologyNodeId: 'earth' },
      { id: 'diagnostics', title: 'Diagnostics', category: 'Operations', summary: 'Validated terminal actions and node diagnostics.', tags: ['diagnostics', 'actions'], ontologyNodeId: 'arch' },
    ],
  },
];

export function getKnowledgeSearchResults(query: string, nodes: Record<string, NodeData>) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];
  return KNOWLEDGE_DOMAINS.flatMap((domain) => domain.items.map((item) => ({ domain, item })))
    .filter(({ domain, item }) => {
      const node = item.ontologyNodeId ? nodes[item.ontologyNodeId] : undefined;
      return [domain.name, domain.description, item.title, item.category, item.summary, item.tags.join(' '), node?.label, node?.type]
        .filter(Boolean).join(' ').toLowerCase().includes(normalized);
    });
}