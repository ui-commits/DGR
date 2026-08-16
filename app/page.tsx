'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { OperationSphere, ProjectionMode } from '@/components/c2/OperationSphere';
import { TimeSyncOverlay } from '@/components/c2/TimeSyncOverlay';
import { CommandBar } from '@/components/c2/CommandBar';
import { KeyMapModal } from '@/components/c2/KeyMapModal';
import { generateCanvasSnapshot } from '@/components/c2/SnapshotUtility';
import { C2Provider, useC2 } from '@/lib/c2Context';
import {
  Activity,
  Camera,
  Globe2,
  House,
  MessageSquareText,
  PanelLeft,
  Plane,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

const TreeNav = dynamic(() => import('@/components/c2/TreeNav').then((module) => module.TreeNav), { ssr: false });
const Inspector = dynamic(() => import('@/components/c2/Inspector').then((module) => module.Inspector), { ssr: false });
const OperationsAssistant = dynamic(() => import('@/components/c2/TerminalChatbox').then((module) => module.TerminalChatbox), { ssr: false });
const RuntimeContextPanel = dynamic(() => import('@/components/c2/RuntimeContextPanel').then((module) => module.RuntimeContextPanel), { ssr: false });

const projectionNames: Record<ProjectionMode, string> = {
  geographic: 'Geographic',
  digital: 'Digital',
  physical: 'Physical',
  ontology: 'Ontology',
  knowledge: 'Knowledge',
};

type RightPanel = 'inspector' | 'assistant' | null;

function getLocationLevel(nodes: Record<string, { parentId?: string | null }>, activeNodeId: string): 'earth' | 'pdx' | 'apt' {
  let currentId = activeNodeId;
  const visited = new Set<string>();

  while (currentId && !visited.has(currentId)) {
    if (currentId === 'earth' || currentId === 'pdx' || currentId === 'apt') return currentId;
    visited.add(currentId);
    currentId = nodes[currentId]?.parentId || '';
  }

  return 'earth';
}

function HeaderIconButton({
  active = false,
  label,
  onClick,
  children,
  className = '',
}: {
  active?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)] ' + (active
        ? 'border-[var(--color-focus)] bg-[color:color-mix(in_srgb,var(--color-focus)_14%,transparent)] text-[var(--color-focus)]'
        : 'border-[var(--color-border-c2)] bg-[var(--color-panel)] text-[var(--color-text-secondary)] hover:border-[var(--color-focus)] hover:text-[var(--color-text-primary)]') + ' ' + className}
    >
      {children}
    </button>
  );
}

function GDRDashboardContent() {
  const {
    nodes,
    activeNodeId,
    selectNode,
    resetNodes,
    addNodeArtifact,
    overlayOpacity,
    setOverlayOpacity,
    commandBarOpen,
    setCommandBarOpen,
    keyMapOpen,
    setKeyMapOpen,
  } = useC2();

  const [treeOpen, setTreeOpen] = useState(false);
  const [rightPanel, setRightPanel] = useState<RightPanel>(null);
  const [projection, setProjection] = useState<ProjectionMode>('geographic');
  const [opacityOpen, setOpacityOpen] = useState(false);
  const [snapshotToast, setSnapshotToast] = useState('');

  const activeNode = useMemo(() => nodes[activeNodeId] || nodes.pdx || nodes.earth, [activeNodeId, nodes]);
  const activeLocationId = useMemo(() => getLocationLevel(nodes, activeNodeId), [activeNodeId, nodes]);
  const locationJumps = useMemo(() => [
    { id: 'earth' as const, label: 'Jump to Global Operations', icon: Globe2 },
    { id: 'pdx' as const, label: 'Jump to Portland Metro Operations', icon: Plane },
    { id: 'apt' as const, label: 'Jump to Base Alpha', icon: House },
  ], []);

  const openPanel = useCallback((panel: Exclude<RightPanel, null>) => {
    setRightPanel((current) => current === panel ? null : panel);
  }, []);

  const jumpTo = useCallback((nodeId: string) => {
    selectNode(nodeId);
    setProjection('geographic');
  }, [selectNode]);

  const selectNodeAndInspect = useCallback((nodeId: string) => {
    selectNode(nodeId);
    setRightPanel('inspector');
  }, [selectNode]);

  const handleCaptureSnapshot = useCallback(async () => {
    try {
      const artifact = await generateCanvasSnapshot(activeNode, projection);
      addNodeArtifact(activeNode.id, artifact);
      setSnapshotToast('Snapshot saved to ' + activeNode.label);
      window.setTimeout(() => setSnapshotToast(''), 3000);
      setRightPanel('inspector');
    } catch (error) {
      console.error('Failed to capture snapshot:', error);
      setSnapshotToast('Snapshot capture failed');
      window.setTimeout(() => setSnapshotToast(''), 3000);
    }
  }, [activeNode, addNodeArtifact, projection]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable));

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandBarOpen(!commandBarOpen);
        return;
      }
      if (typing) return;

      if (event.key === '/') {
        event.preventDefault();
        setCommandBarOpen(true);
      } else if (event.key === '?' || (event.shiftKey && event.key === '/')) {
        event.preventDefault();
        setKeyMapOpen(!keyMapOpen);
      } else if (event.key === '1' || event.key.toLowerCase() === 'g') {
        event.preventDefault();
        setProjection('geographic');
      } else if (event.key === '2' || event.key.toLowerCase() === 'd') {
        event.preventDefault();
        setProjection('digital');
      } else if (event.key === '3' || event.key.toLowerCase() === 'p') {
        event.preventDefault();
        setProjection('physical');
      } else if (event.key === '4' || event.key.toLowerCase() === 'o') {
        event.preventDefault();
        setProjection('ontology');
      } else if (event.key === '5') {
        event.preventDefault();
        setProjection('knowledge');
      } else if (event.key.toLowerCase() === 't') {
        event.preventDefault();
        setTreeOpen((value) => !value);
      } else if (event.key.toLowerCase() === 'i') {
        event.preventDefault();
        openPanel('inspector');
      } else if (event.key.toLowerCase() === 'a') {
        event.preventDefault();
        openPanel('assistant');
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        handleCaptureSnapshot();
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        resetNodes();
      } else if (event.key === 'Escape') {
        setOpacityOpen(false);
        setTreeOpen(false);
        setRightPanel(null);
        setCommandBarOpen(false);
        setKeyMapOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandBarOpen, handleCaptureSnapshot, keyMapOpen, openPanel, resetNodes, setCommandBarOpen, setKeyMapOpen]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <AnimatePresence>
        {snapshotToast && (
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="fixed left-1/2 top-4 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[var(--color-focus)] bg-[var(--color-raised)] px-3 py-2 font-mono text-xs text-[var(--color-text-primary)] shadow-2xl">
            <Camera size={13} className="text-[var(--color-focus)]" />
            {snapshotToast}
          </motion.div>
        )}
      </AnimatePresence>

      <header className="relative z-40 flex h-16 shrink-0 items-center gap-3 border-b border-[var(--color-border-c2)] bg-[var(--color-panel)]/95 px-3 shadow-[0_8px_30px_rgba(0,0,0,0.16)] backdrop-blur-md sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--color-focus)]/50 bg-[color:color-mix(in_srgb,var(--color-focus)_12%,transparent)] text-[var(--color-focus)]">
            <Sparkles size={17} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-mono text-sm font-bold tracking-wide text-[var(--color-text-primary)]">GDR</h1>
              <span className="hidden rounded border border-[var(--color-border-c2)] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--color-text-secondary)] sm:inline">v3.7</span>
            </div>
            <div className="max-w-40 truncate font-mono text-[10px] text-[var(--color-text-secondary)] sm:max-w-64">TARGET: <span className="font-semibold text-[var(--color-text-primary)]">{activeNode.label}</span></div>
          </div>
        </div>

        <div className="hidden h-7 w-px bg-[var(--color-border-c2)] md:block" />

        <nav aria-label="Location jumps" className="shrink-0">
          <div className="relative flex items-center gap-1 rounded-xl border border-[var(--color-border-c2)] bg-[var(--color-canvas)] p-1 shadow-inner">
            {locationJumps.map(({ id, label, icon: Icon }) => {
              const isActive = activeLocationId === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={isActive}
                  title={label}
                  onClick={() => jumpTo(id)}
                  className="relative z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)]"
                >
                  {isActive && <motion.span layoutId="active-location-jump" className="absolute inset-0 rounded-lg border border-[var(--color-focus)] bg-[color:color-mix(in_srgb,var(--color-focus)_13%,transparent)] shadow-[0_0_15px_color-mix(in_srgb,var(--color-focus)_62%,transparent)] animate-pulse" transition={{ type: 'spring', stiffness: 420, damping: 30 }} />}
                  <Icon size={15} className={isActive ? 'relative text-[var(--color-focus)]' : 'relative'} />
                </button>
              );
            })}
          </div>
        </nav>

        <div className="hidden min-w-0 flex-1 md:block" />

        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1.5">
          <button onClick={() => setCommandBarOpen(true)} title="Spotlight Search (Ctrl+K or /)" className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--color-border-c2)] bg-[var(--color-canvas)] px-2.5 font-mono text-xs text-[var(--color-text-secondary)] transition hover:border-[var(--color-focus)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)]">
            <Search size={14} className="text-[var(--color-info)]" />
            <span className="hidden lg:inline">Search</span>
            <kbd className="hidden rounded border border-[var(--color-border-c2)] px-1 text-[9px] text-[var(--color-text-muted)] xl:inline">Ctrl+K</kbd>
          </button>
          <button onClick={() => openPanel('assistant')} title="Ask GDR (A)" className={'inline-flex h-9 items-center gap-2 rounded-lg border px-2.5 font-mono text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)] ' + (rightPanel === 'assistant' ? 'border-[var(--color-focus)] bg-[color:color-mix(in_srgb,var(--color-focus)_14%,transparent)] text-[var(--color-focus)]' : 'border-[var(--color-border-c2)] bg-[var(--color-panel)] text-[var(--color-text-secondary)] hover:border-[var(--color-focus)] hover:text-[var(--color-text-primary)]')}>
            <MessageSquareText size={14} />
            <span className="hidden lg:inline">Ask GDR</span>
          </button>
          <HeaderIconButton label="Capture snapshot (S)" onClick={handleCaptureSnapshot}><Camera size={15} /></HeaderIconButton>
          <HeaderIconButton active={treeOpen} label="Toggle hierarchy (T)" onClick={() => setTreeOpen((value) => !value)} className="hidden sm:inline-flex"><PanelLeft size={15} /></HeaderIconButton>
          <HeaderIconButton active={rightPanel === 'inspector'} label="Toggle Inspector (I)" onClick={() => openPanel('inspector')}><Activity size={15} /></HeaderIconButton>
          <div className="relative">
            <HeaderIconButton active={opacityOpen} label="Overlay opacity" onClick={() => setOpacityOpen((value) => !value)}><SlidersHorizontal size={15} /></HeaderIconButton>
            {opacityOpen && <><button aria-label="Close opacity menu" onClick={() => setOpacityOpen(false)} className="fixed inset-0 z-40 cursor-default" /><div className="absolute right-0 top-11 z-50 w-56 rounded-xl border border-[var(--color-border-c2)] bg-[var(--color-raised)] p-3 shadow-2xl"><div className="mb-2 flex justify-between font-mono text-[10px] text-[var(--color-text-secondary)]"><span>OVERLAY OPACITY</span><span className="font-bold text-[var(--color-focus)]">{Math.round(overlayOpacity * 100)}%</span></div><input aria-label="Overlay opacity" type="range" min="0.25" max="1" step="0.05" value={overlayOpacity} onChange={(event) => setOverlayOpacity(Number(event.target.value))} className="w-full accent-[var(--color-focus)]" /></div></>}
          </div>
          <HeaderIconButton label="Reset runtime state (R)" onClick={resetNodes} className="hidden sm:inline-flex"><RotateCcw size={15} /></HeaderIconButton>
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <OperationSphere nodes={nodes} activeNodeId={activeNodeId} onSelectNode={selectNodeAndInspect} projection={projection} onProjectionChange={setProjection} hasRightPanel={rightPanel !== null} />
        <RuntimeContextPanel activeNode={activeNode} nodes={nodes} projection={projection} onSelectNode={selectNodeAndInspect} />

        <AnimatePresence>
          {treeOpen && <motion.aside initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.18 }} className="absolute bottom-4 left-4 top-4 z-30 hidden w-80 sm:block"><TreeNav nodes={nodes} activeNodeId={activeNodeId} onSelectNode={selectNode} onClose={() => setTreeOpen(false)} /></motion.aside>}
        </AnimatePresence>

        <AnimatePresence>
          {rightPanel && <motion.aside initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.18 }} className="absolute inset-x-3 bottom-3 top-3 z-40 flex min-h-0 flex-col sm:inset-x-auto sm:right-4 sm:w-[390px]">
            {rightPanel === 'inspector' ? <Inspector activeNode={activeNode} onCaptureSnapshot={handleCaptureSnapshot} onClose={() => setRightPanel(null)} /> : <OperationsAssistant onClose={() => setRightPanel(null)} />}
          </motion.aside>}
        </AnimatePresence>

        <CommandBar currentProjection={projection} onSelectProjection={setProjection} onCaptureSnapshot={handleCaptureSnapshot} onToggleTree={() => setTreeOpen((value) => !value)} onToggleInspector={() => openPanel('inspector')} onToggleTerminal={() => openPanel('assistant')} />
        <KeyMapModal />
      </main>

      <footer className="flex h-8 shrink-0 items-center justify-between gap-3 border-t border-[var(--color-border-c2)] bg-[var(--color-panel)] px-3 font-mono text-[10px] text-[var(--color-text-secondary)] sm:px-4">
        <div className="flex min-w-0 items-center gap-2"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-healthy)] shadow-[0_0_8px_var(--color-healthy)]" /><span className="truncate">RUNTIME NOMINAL</span><span className="hidden text-[var(--color-text-muted)] sm:inline"> / {Object.keys(nodes).length} NODES</span></div>
        <div className="flex shrink-0 items-center gap-2"><span className="hidden sm:inline">VIEW:</span><span className="font-bold text-[var(--color-focus)]">{projectionNames[projection].toUpperCase()}</span><TimeSyncOverlay activeNode={activeNode} /></div>
      </footer>
    </div>
  );
}

export default function HermesC2Dashboard() {
  return <C2Provider><GDRDashboardContent /></C2Provider>;
}