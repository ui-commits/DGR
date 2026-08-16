'use client';

import React, { useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import { getNodePriority, NodeData } from '@/lib/ontology';
import { getNodeHealth, NodeHealthInfo } from '@/lib/health';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Crosshair, 
  ArrowUp, 
  Zap, 
  Globe, 
  Cpu, 
  Network, 
  Layers, 
  Server, 
  MapPin, 
  Flame, 
  Power,
  MousePointerClick,
  Activity,
  Grid,
  CircleDot,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  BookOpen
} from 'lucide-react';
import { NodeHeartbeatRing, LiveEkgWaveform } from '@/components/c2/NodeHeartbeatRing';
import { DigitalDataFlowPaths, LayoutNodePosition } from '@/components/c2/DigitalDataFlowPaths';
import { useC2 } from '@/lib/c2Context';
import type { DigitalLayoutMode, ProjectionMode } from '@/lib/projections';
export type { DigitalLayoutMode, ProjectionMode } from '@/lib/projections';

const GeoMapOverlay = dynamic(() => import('@/components/c2/GeoMapOverlay').then((module) => module.GeoMapOverlay), { ssr: false });
const KnowledgeSpaceView = dynamic(() => import('@/components/c2/KnowledgeSpaceView').then((module) => module.KnowledgeSpaceView), { ssr: false });


interface OperationSphereProps {
  nodes: Record<string, NodeData>;
  activeNodeId: string;
  onSelectNode: (id: string) => void;
  projection?: ProjectionMode;
  onProjectionChange?: (projection: ProjectionMode) => void;
  hasRightPanel?: boolean;
}

export interface HoveredSphereNode {
  node: NodeData;
  health: NodeHealthInfo;
  x: number;
  y: number;
}

export function OperationSphere({ 
  nodes, 
  activeNodeId, 
  onSelectNode,
  projection: externalProjection,
  onProjectionChange: externalOnProjectionChange,
  hasRightPanel = false,
}: OperationSphereProps) {
  const [internalProjection, setInternalProjection] = useState<ProjectionMode>('geographic');
  const [hoveredNodeInfo, setHoveredNodeInfo] = useState<HoveredSphereNode | null>(null);
  const [digitalLayout, setDigitalLayout] = useState<DigitalLayoutMode>('radial');
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [snapToast, setSnapToast] = useState<{ message: string; mode: DigitalLayoutMode; id: number } | null>(null);
  const [clickRipple, setClickRipple] = useState<{ x: number; y: number; id: number } | null>(null);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [layoutName, setLayoutName] = useState('');
  const { searchSelectedHaloNodeId, layoutSnapshots, saveLayoutSnapshot, deleteLayoutSnapshot, recentGhosts } = useC2();
  const containerRef = useRef<HTMLDivElement>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const projection = externalProjection || internalProjection;
  const atmosphereAccent = projection === 'digital'
    ? '#00FF87'
    : projection === 'physical'
    ? '#FFD700'
    : '#38BDF8';
  const setProjection = (mode: ProjectionMode) => {
    if (externalOnProjectionChange) {
      externalOnProjectionChange(mode);
    } else {
      setInternalProjection(mode);
    }
  };

  const activeNode = nodes[activeNodeId] || nodes['earth'];
  const parentNode = activeNode?.parentId && nodes[activeNode.parentId] ? nodes[activeNode.parentId] : null;
  const childrenNodes = (activeNode?.childrenIds || []).map(id => nodes[id]).filter(Boolean);

  const triggerSnapToGrid = (targetMode?: DigitalLayoutMode, clickCoord?: { x: number; y: number }) => {
    const nextMode = targetMode || (digitalLayout === 'radial' ? 'grid' : 'radial');
    setDigitalLayout(nextMode);

    if (clickCoord) {
      setClickRipple({ x: clickCoord.x, y: clickCoord.y, id: Date.now() });
    }

    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    const msg = nextMode === 'grid' 
      ? 'SNAP TO GRID: CARTESIAN MATRIX AUTO-ORGANIZED' 
      : 'SNAP TO GRID: RADIAL POLAR AUTO-ORGANIZED';
    
    setSnapToast({ message: msg, mode: nextMode, id: Date.now() });
    toastTimeoutRef.current = setTimeout(() => {
      setSnapToast(null);
    }, 2400);
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Only trigger if double-clicked on background canvas or non-interactive container
    const target = e.target as HTMLElement;
    const isInteractive = target.closest('button') || target.closest('[data-node-interactive="true"]');
    if (isInteractive) return;

    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      triggerSnapToGrid(undefined, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    } else {
      triggerSnapToGrid();
    }
  };

  const handleZoomChange = (delta: number) => {
    setZoomLevel(prev => {
      const next = Math.round((prev + delta) * 10) / 10;
      return Math.min(Math.max(next, 0.5), 1.8);
    });
  };

  const handleResetZoom = () => {
    setZoomLevel(1.0);
  };

  const saveCurrentLayout = () => {
    saveLayoutSnapshot({
      name: layoutName || "Digital " + digitalLayout + " layout",
      projection,
      digitalLayout,
      zoomLevel,
      activeNodeId: activeNode.id,
      description: "Saved from the digital topology canvas.",
    });
    setLayoutName("");
  };

  const applyLayoutSnapshot = (snapshot: { projection: ProjectionMode; digitalLayout: DigitalLayoutMode; zoomLevel: number; activeNodeId: string }) => {
    setProjection(snapshot.projection);
    setDigitalLayout(snapshot.digitalLayout);
    setZoomLevel(snapshot.zoomLevel);
    if (nodes[snapshot.activeNodeId]) onSelectNode(snapshot.activeNodeId);
    setLayoutMenuOpen(false);
  };

  const handleNodeHover = (node: NodeData | null, e?: React.MouseEvent) => {
    if (!node || !e) {
      setHoveredNodeInfo(null);
      return;
    }

    const health = getNodeHealth(node);

    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setHoveredNodeInfo({
        node,
        health,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    } else {
      setHoveredNodeInfo({
        node,
        health,
        x: e.clientX,
        y: e.clientY,
      });
    }
  };

  if (!activeNode) return <div className="text-amber-500 p-8 font-mono">NODE SIGNAL LOST</div>;

  return (
    <div 
      ref={containerRef}
      onDoubleClick={handleCanvasDoubleClick}
      className="OperationSphere relative h-full w-full bg-[var(--color-canvas)] border border-border-c2 rounded-lg overflow-hidden flex flex-col items-center justify-center panel-bg select-none"
    >
      {/* Projection-aware ambient canvas atmosphere */}
      {projection !== 'knowledge' && <>
        <div aria-hidden="true" className="canvas-atmosphere canvas-atmosphere__grid pointer-events-none" />
        <div
          aria-hidden="true"
          className="canvas-atmosphere canvas-atmosphere__glow pointer-events-none"
          style={{ background: "radial-gradient(circle at 50% 47%, " + atmosphereAccent + "24 0%, " + atmosphereAccent + "0c 28%, transparent 63%)" }}
        />
        <div aria-hidden="true" className="canvas-atmosphere canvas-atmosphere__scan pointer-events-none" />
        <div aria-hidden="true" className="canvas-atmosphere__signal canvas-atmosphere__signal-one pointer-events-none" />
        <div aria-hidden="true" className="canvas-atmosphere__signal canvas-atmosphere__signal-two pointer-events-none" />
        <div aria-hidden="true" className="canvas-atmosphere__signal canvas-atmosphere__signal-three pointer-events-none" />
      </>}

      {/* Snap to Grid Click Ripple */}
      {clickRipple && (
        <motion.div
          key={clickRipple.id}
          initial={{ scale: 0.1, opacity: 0.9 }}
          animate={{ scale: 3.5, opacity: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="absolute w-24 h-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-indigo-400 bg-indigo-500/10 pointer-events-none z-30"
          style={{ left: clickRipple.x, top: clickRipple.y }}
        />
      )}

      {/* Top Right Digital Controls: Snap to Grid & Zoom */}
      {projection === 'digital' && (
        <div className="absolute top-3 right-3 flex items-center gap-2 z-30">
          {/* Snap To Grid Auto-Organize Toggle */}
          <div className="flex items-center bg-[var(--color-panel)] backdrop-blur-md border border-border-c2 rounded-lg p-0.5 shadow-lg">
            <button
              onClick={() => triggerSnapToGrid('radial')}
              title="Snap to Radial Layout (or Double Click Canvas)"
              className={`px-2 py-1 text-[10px] font-mono rounded flex items-center gap-1 transition-all cursor-pointer ${
                digitalLayout === 'radial' 
                  ? 'bg-indigo-600 text-white font-bold shadow-sm' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              <CircleDot size={11} />
              <span>Radial</span>
            </button>
            <button
              onClick={() => triggerSnapToGrid('grid')}
              title="Snap to Matrix Grid Layout (or Double Click Canvas)"
              className={`px-2 py-1 text-[10px] font-mono rounded flex items-center gap-1 transition-all cursor-pointer ${
                digitalLayout === 'grid' 
                  ? 'bg-indigo-600 text-white font-bold shadow-sm' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              <Grid size={11} />
              <span>Grid</span>
            </button>
          </div>

          {/* Canvas Zoom Controls */}
          <div className="flex items-center bg-[var(--color-panel)] backdrop-blur-md border border-border-c2 rounded-lg p-0.5 shadow-lg text-[10px] font-mono text-slate-300">
            <button
              onClick={() => handleZoomChange(-0.15)}
              title="Zoom Out (Labels hide below 70%)"
              className="p-1 hover:bg-white/10 hover:text-white rounded transition-colors cursor-pointer"
            >
              <ZoomOut size={12} />
            </button>
            <button
              onClick={handleResetZoom}
              title="Reset Zoom to 1.0x"
              className="px-1.5 py-0.5 hover:bg-white/10 hover:text-white rounded font-bold text-[9px] transition-colors cursor-pointer"
            >
              {Math.round(zoomLevel * 100)}%
            </button>
            <button
              onClick={() => handleZoomChange(0.15)}
              title="Zoom In"
              className="p-1 hover:bg-white/10 hover:text-white rounded transition-colors cursor-pointer"
            >
              <ZoomIn size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Snap to Grid HUD Toast Notification */}
      <AnimatePresence>
        {snapToast && (
          <motion.div
            key={snapToast.id}
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.95 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="absolute top-14 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 bg-[#0e1322]/95 border border-indigo-500/60 rounded-full shadow-[0_0_20px_rgba(99,102,241,0.35)] backdrop-blur-md flex items-center gap-2 font-mono text-[10.5px] text-white"
          >
            <Sparkles size={13} className="text-amber-400 animate-spin" style={{ animationDuration: '6s' }} />
            <span className="font-bold tracking-wide text-indigo-300">{snapToast.message}</span>
            <span className="text-[8.5px] px-1.5 py-0.2 bg-indigo-500/20 text-indigo-300 rounded border border-indigo-400/30 uppercase">
              {snapToast.mode}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Projection Mode Content */}
      <div className="relative z-10 flex h-full w-full items-center justify-center overflow-hidden">
        {projection === 'geographic' && (
          <GeoMapOverlay nodes={nodes} activeNode={activeNode} onSelectNode={onSelectNode} />
        )}

        {projection === 'digital' && (
          <DigitalPolarView
            activeNode={activeNode}
            parentNode={parentNode}
            childrenNodes={childrenNodes}
            layoutMode={digitalLayout}
            zoomLevel={zoomLevel}
            onSelectNode={onSelectNode}
            onHoverNode={handleNodeHover}
            showSearchHalo={searchSelectedHaloNodeId === activeNode.id}
          />
        )}

        {projection === 'knowledge' && (
          <KnowledgeSpaceView nodes={nodes} activeNode={activeNode} onSelectNode={onSelectNode} />
        )}

        {projection === 'physical' && (
          <PhysicalHardwareView
            node={activeNode}
            nodes={nodes}
            onSelectNode={onSelectNode}
            onHoverNode={handleNodeHover}
            showSearchHalo={searchSelectedHaloNodeId === activeNode.id}
          />
        )}

        {projection === 'ontology' && (
          <OntologyGraphView
            nodes={nodes}
            activeNode={activeNode}
            onSelectNode={onSelectNode}
            onHoverNode={handleNodeHover}
            showSearchHalo={searchSelectedHaloNodeId === activeNode.id}
          />
        )}
      </div>

      {projection === 'digital' && <>
        <button onClick={() => setLayoutMenuOpen((value) => !value)} className="absolute bottom-4 left-[336px] z-30 rounded-lg border border-indigo-500/40 bg-[#0b0e17]/95 px-2.5 py-2 text-[10px] font-mono font-bold text-indigo-300 shadow-xl backdrop-blur hover:bg-[#18213a]">LAYOUTS</button>
        {layoutMenuOpen && <div className="absolute bottom-14 left-[336px] z-40 w-64 rounded-xl border border-indigo-500/50 bg-[#101522]/95 p-3 shadow-2xl backdrop-blur-md">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-indigo-300">Layout snapshots</div>
          <div className="flex gap-1">
            <input value={layoutName} onChange={(event) => setLayoutName(event.target.value)} placeholder="Snapshot name" className="min-w-0 flex-1 rounded border border-[var(--color-border-c2)] bg-[var(--color-canvas)] px-2 py-1.5 text-[10px] text-white outline-none focus:border-[var(--color-focus)]" />
            <button onClick={saveCurrentLayout} className="rounded bg-indigo-600 px-2 text-[10px] font-bold text-white hover:bg-indigo-500">SAVE</button>
          </div>
          <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
            {layoutSnapshots.length === 0 && <div className="py-3 text-center text-[10px] text-slate-500">No saved layouts</div>}
            {layoutSnapshots.map((snapshot) => <div key={snapshot.id} className="flex items-center gap-1 rounded border border-[var(--color-border-c2)] bg-[var(--color-canvas)] p-1.5 text-[10px]"><button onClick={() => applyLayoutSnapshot(snapshot)} className="min-w-0 flex-1 truncate text-left text-slate-300 hover:text-white">{snapshot.name}</button><button onClick={() => deleteLayoutSnapshot(snapshot.id)} className="px-1 text-slate-500 hover:text-rose-400">×</button></div>)}
          </div>
        </div>}
      </>}

      {/* Dynamic Hover-Based Node Tooltip for Digital/Physical/Ontology Views */}
      <AnimatePresence>
        {hoveredNodeInfo && projection !== 'geographic' && (
          <OperationSphereNodeTooltip
            info={hoveredNodeInfo}
            onSelectNode={onSelectNode}
          />
        )}
      </AnimatePresence>

      {/* Projection Switcher */}
      <div className={'absolute bottom-3 z-30 flex max-w-[calc(100%-1.5rem)] items-center space-x-1.5 overflow-x-auto rounded-lg border border-border-c2 bg-[var(--color-panel)]/95 p-1 shadow-xl backdrop-blur-md ' + (hasRightPanel ? 'right-3 sm:right-[410px]' : 'right-3')}>
        <button 
          type="button"
          aria-pressed={projection === 'geographic'}
          onClick={() => setProjection('geographic')}
          className={`px-2.5 py-1 text-[10px] rounded transition-all cursor-pointer font-mono font-semibold flex items-center gap-1.5 ${
            projection === 'geographic'
              ? 'bg-cobalt-c2 text-white shadow-[0_0_12px_rgba(99,102,241,0.4)]'
              : 'text-[var(--color-text-secondary)] hover:text-[#bbb] hover:bg-white/5'
          }`}
        >
          <Globe size={11} />
          <span>Geographic</span>
        </button>

        <button 
          type="button"
          aria-pressed={projection === 'digital'}
          onClick={() => setProjection('digital')}
          className={`px-2.5 py-1 text-[10px] rounded transition-all cursor-pointer font-mono font-semibold flex items-center gap-1.5 ${
            projection === 'digital'
              ? 'bg-cobalt-c2 text-white shadow-[0_0_12px_rgba(99,102,241,0.4)]'
              : 'text-[var(--color-text-secondary)] hover:text-[#bbb] hover:bg-white/5'
          }`}
        >
          <Network size={11} />
          <span>Digital</span>
        </button>

        <button 
          type="button"
          aria-pressed={projection === 'knowledge'}
          onClick={() => setProjection('knowledge')}
          className={'px-2.5 py-1 text-[10px] rounded transition-all cursor-pointer font-mono font-semibold flex items-center gap-1.5 ' + (projection === 'knowledge' ? 'bg-cobalt-c2 text-white shadow-[0_0_12px_rgba(99,102,241,0.4)]' : 'text-[var(--color-text-secondary)] hover:text-[#bbb] hover:bg-white/5')}
        >
          <BookOpen size={11} />
          <span>Knowledge</span>
        </button>

        <button 
          type="button"
          aria-pressed={projection === 'physical'}
          onClick={() => setProjection('physical')}
          className={`px-2.5 py-1 text-[10px] rounded transition-all cursor-pointer font-mono font-semibold flex items-center gap-1.5 ${
            projection === 'physical'
              ? 'bg-cobalt-c2 text-white shadow-[0_0_12px_rgba(99,102,241,0.4)]'
              : 'text-[var(--color-text-secondary)] hover:text-[#bbb] hover:bg-white/5'
          }`}
        >
          <Cpu size={11} />
          <span>Physical</span>
        </button>

        <button 
          type="button"
          aria-pressed={projection === 'ontology'}
          onClick={() => setProjection('ontology')}
          className={`px-2.5 py-1 text-[10px] rounded transition-all cursor-pointer font-mono font-semibold flex items-center gap-1.5 ${
            projection === 'ontology'
              ? 'bg-cobalt-c2 text-white shadow-[0_0_12px_rgba(99,102,241,0.4)]'
              : 'text-[var(--color-text-secondary)] hover:text-[#bbb] hover:bg-white/5'
          }`}
        >
          <Layers size={11} />
          <span>Ontology</span>
        </button>
      </div>
    </div>
  );
}

// ----------------------------------------------------
// DYNAMIC HOVER TOOLTIP FOR OPERATION SPHERE NODES
// ----------------------------------------------------
function OperationSphereNodeTooltip({
  info,
  onSelectNode,
}: {
  info: HoveredSphereNode;
  onSelectNode: (id: string) => void;
}) {
  const { node, health, x, y } = info;

  // Smart offset calculations to prevent edge overflow in OperationSphere container
  const offsetX = x > 380 ? -284 : 18;
  const offsetY = y > 260 ? -165 : 18;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.93, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.93, y: 4 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      style={{
        left: `${x + offsetX}px`,
        top: `${y + offsetY}px`,
      }}
      className="absolute z-50 pointer-events-none w-72 bg-[#0c1017]/95 backdrop-blur-xl border border-indigo-500/70 rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.85),0_0_20px_rgba(99,102,241,0.25)] p-3 font-mono text-xs text-slate-200 select-none overflow-hidden"
    >
      {/* Decorative top health glow accent */}
      <div 
        className="absolute top-0 left-0 right-0 h-1 transition-colors"
        style={{
          background: `linear-gradient(90deg, #6366f1, ${health.color}, #38bdf8)`
        }} 
      />

      {/* Header: Node Name, ID, Type & Health Badge */}
      <div className="flex items-start justify-between gap-2 mb-2 pt-1 border-b border-[var(--color-border-c2)] pb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider">
              {node.type}
            </span>
            <span className="text-[9px] text-slate-500 font-mono">#{node.id}</span>
          </div>
          <h4 className="text-sm font-bold text-white tracking-tight truncate">
            {node.label}
          </h4>
        </div>

        {/* Dynamic Status Pill from Connectivity Health Metadata */}
        <div className={`px-2 py-0.5 rounded border text-[9px] font-bold flex items-center gap-1.5 shrink-0 ${health.badgeClass}`}>
          <span 
            className="w-1.5 h-1.5 rounded-full animate-pulse"
            style={{ backgroundColor: health.color }} 
          />
          <span>{health.label}</span>
        </div>
      </div>

      {/* Live SVG Heartbeat / EKG Telemetry Stream */}
      <div className="mb-2 bg-[#090d16] p-2 rounded-lg border border-[#1e2538] flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-[8px] text-slate-400 font-mono flex items-center gap-1">
            <Activity size={10} className="text-indigo-400" />
            CONNECTIVITY EKG
          </span>
          <span className="text-[9px] font-mono font-bold" style={{ color: health.color }}>
            LIVE HEARTBEAT
          </span>
        </div>
        <LiveEkgWaveform health={health} width={130} height={20} />
      </div>

      {/* Current Operational Status & Latency Breakdown */}
      <div className="space-y-1.5 mb-2.5 bg-[#141824]/70 p-2 rounded-lg border border-[#262c3e]/80 text-[10px]">
        <div className="flex items-center justify-between text-slate-300">
          <span className="text-slate-400 text-[9px]">HEALTH STATUS:</span>
          <span className="font-bold flex items-center gap-1" style={{ color: health.color }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: health.color }} />
            {node.status} ({health.label})
          </span>
        </div>

        {node.metrics && (
          <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-[#212638] text-[9px]">
            {node.metrics.latency && (
              <div className="flex items-center justify-between text-slate-400">
                <span>LATENCY:</span>
                <span className="text-sky-300 font-bold">{node.metrics.latency}</span>
              </div>
            )}
            {node.metrics.load && (
              <div className="flex items-center justify-between text-slate-400">
                <span>LOAD:</span>
                <span className="text-amber-300 font-bold">{node.metrics.load}</span>
              </div>
            )}
            {node.metrics.dropped !== undefined && (
              <div className="flex items-center justify-between text-slate-400">
                <span>DROPPED:</span>
                <span className="text-rose-400 font-bold">{node.metrics.dropped}%</span>
              </div>
            )}
            {node.parentId && (
              <div className="flex items-center justify-between text-slate-400 truncate">
                <span>PARENT:</span>
                <span className="text-slate-300 font-mono truncate">{node.parentId}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Location or Address if present */}
      {node.geo?.address && (
        <div className="flex items-center gap-1 text-[9px] text-slate-400 mb-2 truncate bg-[#0f121a] px-2 py-1 rounded border border-[#1f2430]">
          <MapPin size={10} className="text-rose-400 shrink-0" />
          <span className="truncate">{node.geo.address}</span>
        </div>
      )}

      {/* Action Prompt */}
      <div className="flex items-center justify-between text-[9px] text-slate-500 pt-1 border-t border-[#1f2430]">
        <span className="flex items-center gap-1 text-indigo-400 font-sans">
          <MousePointerClick size={11} />
          Click to focus & inspect
        </span>
        <span className="text-[8px] text-slate-500 font-mono uppercase">{node.status}</span>
      </div>
    </motion.div>
  );
}

// ----------------------------------------------------
// DIGITAL VIEW: SEMANTIC POLAR WITH FRAMER-MOTION ZOOM TRANSITIONS
// ----------------------------------------------------
function getDigitalChildPosition(index: number, count: number, layoutMode: DigitalLayoutMode) {
  if (layoutMode === 'grid') {
    const columns = Math.min(3, Math.max(count, 1));
    const row = Math.floor(index / columns);
    const column = index % columns;
    return {
      x: (column - (columns - 1) / 2) * 190,
      y: 180 + row * 130,
    };
  }

  const angle = (index * (360 / Math.max(count, 1))) * (Math.PI / 180);
  const radius = 210;
  return {
    x: Math.sin(angle) * radius,
    y: -Math.cos(angle) * radius,
  };
}

function DigitalPolarView({
  activeNode,
  parentNode,
  childrenNodes,
  layoutMode,
  zoomLevel,
  onSelectNode,
  onHoverNode,
  showSearchHalo,
}: {
  activeNode: NodeData;
  parentNode: NodeData | null;
  childrenNodes: NodeData[];
  layoutMode: DigitalLayoutMode;
  zoomLevel: number;
  onSelectNode: (id: string) => void;
  onHoverNode: (node: NodeData | null, e?: React.MouseEvent) => void;
  showSearchHalo: boolean;
}) {
  const activeHealth = getNodeHealth(activeNode);
  const centerLayoutNode: LayoutNodePosition = {
    id: activeNode.id,
    node: activeNode,
    x: 0,
    y: 0,
    health: activeHealth,
  };
  const parentLayoutNode: LayoutNodePosition | null = parentNode
    ? {
        id: parentNode.id,
        node: parentNode,
        x: 0,
        y: -250,
        health: getNodeHealth(parentNode),
      }
    : null;
  const childLayoutNodes: LayoutNodePosition[] = childrenNodes.map((child, index) => ({
    id: child.id,
    node: child,
    ...getDigitalChildPosition(index, childrenNodes.length, layoutMode),
    health: getNodeHealth(child),
  }));

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {/* Concentric UI radar overlays */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none flex items-center justify-center">
        <motion.div 
          className="absolute w-[440px] h-[440px] rounded-full border border-cobalt-c2/10"
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 60, ease: "linear" }}
        />
        <div className="absolute w-[320px] h-[320px] rounded-full border border-cobalt-c2/20" />
        <div className="absolute w-[200px] h-[200px] rounded-full border border-cobalt-c2/30" />
        <div className="absolute w-full h-px bg-cobalt-c2/10" />
        <div className="absolute h-full w-px bg-cobalt-c2/10" />
      </div>

      <AnimatePresence mode="popLayout">
        <motion.div 
          key={activeNode.id}
          initial={{ opacity: 0, scale: 0.78, filter: 'blur(8px)' }}
          animate={{ opacity: 1, scale: zoomLevel, filter: 'blur(0px)' }}
          exit={{ opacity: 0, scale: 1.25, filter: 'blur(8px)' }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full h-full flex items-center justify-center"
        >
          <DigitalDataFlowPaths
            centerNode={centerLayoutNode}
            parentNode={parentLayoutNode}
            childrenNodes={childLayoutNodes}
          />

          {/* Parent Node Link (Zoom Out / Ascend) */}
          {parentNode && (
            <motion.div 
              className="absolute top-8 flex flex-col items-center cursor-pointer group z-20"
              onClick={() => onSelectNode(parentNode.id)}
              onMouseEnter={(e) => onHoverNode(parentNode, e)}
              onMouseMove={(e) => onHoverNode(parentNode, e)}
              onMouseLeave={() => onHoverNode(null)}
              whileHover={{ scale: 1.06, y: -2 }}
              transition={{ duration: 0.2 }}
            >
              <div className="flex items-center gap-2 px-3 py-1 bg-[#111116] border border-[#333] group-hover:border-cobalt-c2 text-[#aaa] group-hover:text-white rounded shadow-lg transition-colors mb-2">
                <ArrowUp size={14} className="text-cobalt-c2 group-hover:-translate-y-0.5 transition-transform" />
                <span className="text-[11px] uppercase tracking-wider font-bold font-mono">ASCEND: {parentNode.label}</span>
              </div>
              <div className="w-px h-10 bg-gradient-to-b from-cobalt-c2/60 to-transparent" />
            </motion.div>
          )}

          {/* Active Center Node */}
          <div className="absolute z-10 flex flex-col items-center">
            {showSearchHalo && <motion.div initial={{ opacity: 0.9, scale: 0.7 }} animate={{ opacity: [0.85, 0, 0.85], scale: [0.8, 1.55, 0.8] }} transition={{ duration: 1.8, repeat: Infinity }} className="absolute -inset-10 rounded-full border-2 border-fuchsia-400 pointer-events-none" />}
            {/* Subtle Pulsing SVG Heartbeat / EKG Ring Indicator */}
            <NodeHeartbeatRing 
              health={activeHealth} 
              size={236} 
              showBpmBadge={true} 
            />

            {/* Subtle Connectivity Health Outer Rotating Ring */}
            <div 
              className="absolute -inset-3 rounded-full border border-dashed animate-spin pointer-events-none opacity-40"
              style={{ 
                borderColor: activeHealth.ringColor, 
                animationDuration: '28s' 
              }} 
            />
            
            <motion.div 
              layoutId={`node-center-${activeNode.id}`}
              onClick={() => onSelectNode(activeNode.id)}
              onMouseEnter={(e) => onHoverNode(activeNode, e)}
              onMouseMove={(e) => onHoverNode(activeNode, e)}
              onMouseLeave={() => onHoverNode(null)}
              className="relative border-2 bg-[#0e0e14] p-6 flex flex-col items-center rounded-full cursor-pointer hover:border-white transition-all w-44 h-44 justify-center z-10"
              style={{ borderColor: activeHealth.color }}
              animate={{ 
                boxShadow: [
                  `0 0 12px ${activeHealth.glowColor}`, 
                  `0 0 36px ${activeHealth.glowColor}`, 
                  `0 0 12px ${activeHealth.glowColor}`
                ] 
              }}
              transition={{ repeat: Infinity, duration: 3.2, ease: "easeInOut" }}
            >
              <Crosshair size={22} className="text-cobalt-c2 mb-1 opacity-90 absolute top-3.5" />
              <div className="text-center mt-3 w-full px-2">
                <div className="text-[9px] font-mono text-cobalt-c2 font-bold mb-0.5 tracking-widest uppercase">{activeNode.type} · {getNodePriority(activeNode)}</div>
                <h1 className="text-xs font-bold text-white uppercase tracking-tight truncate w-full">{activeNode.label}</h1>
                <div className={`mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 border text-white text-[9px] font-bold rounded font-mono ${activeHealth.badgeClass}`}>
                  <span 
                    className="w-1.5 h-1.5 rounded-full animate-pulse"
                    style={{ backgroundColor: activeHealth.color }}
                  />
                  {activeNode.status}
                </div>
              </div>
            </motion.div>
          </div>

          {/* Satellite Children Nodes */}
          {childrenNodes.map((child, index) => {
            const childLayout = childLayoutNodes[index];
            const childHealth = childLayout.health;
            const { x, y } = childLayout;

            return (
              <React.Fragment key={child.id}>
                {/* Satellite Child Element with Subtle Pulsing Shadow Animation */}
                <motion.div 
                  className="absolute z-10"
                  style={{
                    x: `calc(-50% + ${x}px)`,
                    y: `calc(-50% + ${y}px)`,
                    left: '50%',
                    top: '50%',
                  }}
                  initial={{ opacity: 0, scale: 0.3 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, delay: 0.05 * index + 0.1 }}
                >
                  <motion.div 
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.95 }}
                    animate={{
                      boxShadow: [
                        `0 0 5px ${childHealth.glowColor}`,
                        `0 0 16px ${childHealth.glowColor}`,
                        `0 0 5px ${childHealth.glowColor}`
                      ]
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 3.4,
                      delay: (index % 4) * 0.4,
                      ease: "easeInOut"
                    }}
                    className="relative border bg-[#111116] p-2.5 flex flex-col items-center hover:bg-[#181822] transition-all cursor-pointer group w-36 text-center rounded-lg overflow-hidden"
                    style={{ borderColor: childHealth.ringColor }}
                    onClick={() => onSelectNode(child.id)}
                    onMouseEnter={(e) => onHoverNode(child, e)}
                    onMouseMove={(e) => onHoverNode(child, e)}
                    onMouseLeave={() => onHoverNode(null)}
                  >
                    {/* Subtle Pulsing SVG Heartbeat Ring / Dot on Child Node */}
                    <div className="absolute top-1.5 right-1.5 flex items-center justify-center">
                      <svg width="18" height="18" viewBox="0 0 18 18" className="overflow-visible">
                        {/* Systolic Expanding Heartbeat Wave */}
                        <motion.circle
                          cx="9"
                          cy="9"
                          r="6"
                          fill="none"
                          stroke={childHealth.color}
                          strokeWidth="1"
                          animate={{
                            scale: [0.9, 1.4, 1.7],
                            opacity: [0.8, 0.25, 0],
                          }}
                          transition={{
                            duration: childHealth.status === 'critical' ? 0.7 : childHealth.status === 'warning' ? 1.05 : 1.65,
                            repeat: Infinity,
                            ease: "easeOut",
                          }}
                          style={{ transformOrigin: "9px 9px" }}
                        />
                        {/* Center Heartbeat Core */}
                        <circle
                          cx="9"
                          cy="9"
                          r="3"
                          fill={childHealth.color}
                        />
                      </svg>
                    </div>
                    
                    <div className="text-[9px] text-[#777] mb-0.5 tracking-wider uppercase font-mono">{child.type}</div>
                    <div className="text-[11px] font-bold text-[#e0e0e0] group-hover:text-cobalt-c2 truncate w-full font-mono">{child.label}</div>
                    <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[9px] font-mono w-full" style={{ color: childHealth.color }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: childHealth.color }} />
                      <span className="font-bold">{childHealth.label}</span>
                    </div>
                  </motion.div>
                </motion.div>
              </React.Fragment>
            );
          })}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ----------------------------------------------------
// PHYSICAL VIEW: HARDWARE RACK, POWER & COOLING
// ----------------------------------------------------
function PhysicalHardwareView({
  node,
  nodes,
  onSelectNode,
  onHoverNode,
  showSearchHalo,
}: {
  node: NodeData;
  nodes: Record<string, NodeData>;
  onSelectNode: (id: string) => void;
  onHoverNode: (node: NodeData | null, e?: React.MouseEvent) => void;
  showSearchHalo: boolean;
}) {
  const spec = node.physicalSpec || {
    hardware: "Global Unified Virtualization Node",
    power: "Redundant Dual Supply 120V/240V",
    cooling: "Optimized Dynamic Airflow",
    rackLocation: node.geo?.address || "Base Alpha, Portland, OR",
  };

  return (
    <div className="w-full h-full overflow-y-auto p-6 flex flex-col items-center justify-center font-mono">
      <div 
        className="w-full max-w-lg bg-[#0b0b10] border border-border-c2 rounded-xl p-5 shadow-2xl space-y-4"
        onMouseEnter={(e) => onHoverNode(node, e)}
        onMouseMove={(e) => onHoverNode(node, e)}
        onMouseLeave={() => onHoverNode(null)}
      >
        {/* Hardware Header */}
        <div className="flex items-center justify-between border-b border-border-c2 pb-3">
          <div className="flex items-center gap-2">
            <Server size={18} className="text-cobalt-c2" />
            <h3 className="text-sm font-bold text-white uppercase">{node.label} {'// CHASSIS SPEC'}</h3>
          </div>
          <span className="text-[10px] px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-800 rounded font-bold">
            PHYSICAL OK
          </span>
        </div>

        {/* Specs Grid */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="bg-[#121218] border border-[#222] p-2.5 rounded-lg space-y-1">
            <div className="text-[9px] text-[#666] uppercase flex items-center gap-1">
              <Cpu size={11} className="text-cobalt-c2" /> Hardware Specification
            </div>
            <div className="text-white font-semibold">{spec.hardware}</div>
          </div>

          <div className="bg-[#121218] border border-[#222] p-2.5 rounded-lg space-y-1">
            <div className="text-[9px] text-[#666] uppercase flex items-center gap-1">
              <Power size={11} className="text-amber-400" /> Power Ingress
            </div>
            <div className="text-amber-300 font-semibold">{spec.power}</div>
          </div>

          <div className="bg-[#121218] border border-[#222] p-2.5 rounded-lg space-y-1">
            <div className="text-[9px] text-[#666] uppercase flex items-center gap-1">
              <Flame size={11} className="text-sky-400" /> Thermal / Cooling
            </div>
            <div className="text-sky-300 font-semibold">{spec.cooling}</div>
          </div>

          <div className="bg-[#121218] border border-[#222] p-2.5 rounded-lg space-y-1">
            <div className="text-[9px] text-[#666] uppercase flex items-center gap-1">
              <MapPin size={11} className="text-rose-400" /> Physical Address
            </div>
            <div className="text-zinc-300 font-semibold truncate">{spec.rackLocation}</div>
          </div>
        </div>

        {/* Chassis Rack Vector Graphic */}
        <div className="bg-[#08080c] border border-[#1f1f26] p-3 rounded-lg flex flex-col gap-1.5">
          <div className="text-[9px] text-[#666] uppercase tracking-wider mb-1">CHASSIS BLADE SLOTS (4U ARRAY)</div>
          <div className="flex gap-2">
            {[1, 2, 3, 4].map(slot => (
              <div key={slot} className="flex-1 bg-[#14141c] border border-[#282834] h-10 rounded flex items-center justify-between px-2 text-[8px] text-[var(--color-text-secondary)]">
                <span>SLOT {slot}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------
// ONTOLOGY VIEW: KNOWLEDGE GRAPH & SCHEMA RELATIONSHIPS
// ----------------------------------------------------
function OntologyGraphView({
  nodes,
  activeNode,
  onSelectNode,
  onHoverNode,
  showSearchHalo,
}: {
  nodes: Record<string, NodeData>;
  activeNode: NodeData;
  onSelectNode: (id: string) => void;
  onHoverNode: (node: NodeData | null, e?: React.MouseEvent) => void;
  showSearchHalo: boolean;
}) {
  const allNodes = Object.values(nodes);

  return (
    <div className="w-full h-full overflow-y-auto p-4 font-mono">
      <div className="text-xs text-[var(--color-text-secondary)] uppercase tracking-wider mb-3 flex items-center gap-2">
        <Layers size={13} className="text-cobalt-c2" />
        <span>Ontological Schema & Relationship Matrix</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {allNodes.map((n, idx) => {
          const isCurrent = n.id === activeNode.id;
          const nodeHealth = getNodeHealth(n);
          return (
            <motion.div
              key={n.id}
              onClick={() => onSelectNode(n.id)}
              onMouseEnter={(e) => onHoverNode(n, e)}
              onMouseMove={(e) => onHoverNode(n, e)}
              onMouseLeave={() => onHoverNode(null)}
              whileHover={{ scale: 1.02 }}
              animate={isCurrent ? {
                boxShadow: [
                  `0 0 8px ${nodeHealth.glowColor}`,
                  `0 0 20px ${nodeHealth.glowColor}`,
                  `0 0 8px ${nodeHealth.glowColor}`
                ]
              } : {
                boxShadow: [
                  `0 0 2px ${nodeHealth.glowColor}`,
                  `0 0 8px ${nodeHealth.glowColor}`,
                  `0 0 2px ${nodeHealth.glowColor}`
                ]
              }}
              transition={{ 
                repeat: Infinity, 
                duration: 3.5, 
                delay: (idx % 6) * 0.3, 
                ease: "easeInOut" 
              }}
              className={`p-2.5 rounded-lg border cursor-pointer transition-all ${
                isCurrent
                  ? 'bg-cobalt-c2/15 border-cobalt-c2'
                  : 'bg-[#0f0f14] border-[#222] hover:border-[#444] text-[var(--color-text-secondary)]'
              }`}
            >
              <div className="flex items-center justify-between text-[9px] mb-1">
                <span className="font-bold text-cobalt-c2">{n.type}</span>
                <span 
                  className={`px-1.5 py-0.2 rounded border text-[8px] font-bold flex items-center gap-1 ${nodeHealth.badgeClass}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: nodeHealth.color }} />
                  {nodeHealth.label}
                </span>
              </div>
              <div className="text-xs text-white font-bold truncate">{n.label}</div>
              <div className="text-[9px] text-[#666] mt-1 truncate">
                PARENT: {n.parentId || 'ROOT'} | CHILDREN: {n.childrenIds.length}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
