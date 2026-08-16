'use client';

import React, { useState, useMemo } from 'react';
import { getNodePriority, NodeData, NodeArtifact } from '@/lib/ontology';
import { getNodeResourcePressure } from '@/lib/health';
import { useC2 } from '@/lib/c2Context';
import { 
  Terminal, 
  Database, 
  Activity, 
  BarChart2, 
  Camera, 
  Download, 
  Trash2, 
  ExternalLink, 
  Maximize2, 
  X,
  Layers,
  Image as ImageIcon,
  Clock,
  Sparkles,
  Sliders
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from 'recharts';

interface InspectorProps {
  activeNode: NodeData;
  onCaptureSnapshot?: () => void;
  onClose?: () => void;
}

interface ChartDataPoint {
  name: string;
  fullName: string;
  value: number;
  displayValue: string;
  category: 'utilization' | 'health' | 'throughput' | 'general';
  fill: string;
}

const emptySubscribe = () => () => {};

export function Inspector({ activeNode, onCaptureSnapshot, onClose }: InspectorProps) {
  const { deleteNodeArtifact, overlayOpacity, toggleNodePin, setNodeResourceLoad } = useC2();
  const resourcePressure = getNodeResourcePressure(activeNode);
  const [activeTab, setActiveTab] = useState<'overview' | 'artifacts' | 'trace'>('overview');
  const [chartMode, setChartMode] = useState<'metrics' | 'health'>('metrics');
  const [selectedArtifact, setSelectedArtifact] = useState<NodeArtifact | null>(null);

  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const artifacts = activeNode?.artifacts || [];

  // Parse and normalize metrics into structured numerical data for Recharts
  const parsedChartData = useMemo<ChartDataPoint[]>(() => {
    if (!activeNode || !activeNode.metrics) return [];

    if (chartMode === 'health') {
      const isOnline = activeNode.status === 'ONLINE' || activeNode.status === 'SYNCED' || activeNode.status === 'FLOWING' || activeNode.status === 'STABLE';
      const baseHealth = isOnline ? 94 : activeNode.status === 'STANDBY' ? 68 : 32;
      
      let latencyScore = 90;
      if (activeNode.metrics.latency) {
        const ms = parseFloat(String(activeNode.metrics.latency).replace(/[^0-9.]/g, '')) || 20;
        latencyScore = Math.max(20, Math.min(99, Math.round(100 - (ms / 150) * 80)));
      }

      let loadScore = 48;
      if (activeNode.metrics.cpu_usage) {
        loadScore = parseFloat(String(activeNode.metrics.cpu_usage).replace(/[^0-9.]/g, '')) || 48;
      } else if (activeNode.metrics.complexity_score) {
        loadScore = (parseFloat(String(activeNode.metrics.complexity_score)) || 5) * 10;
      }

      const secWarnings = activeNode.logs.filter(l => l.includes('[SEC]') || l.includes('Anomaly') || l.includes('FAULT')).length;
      const stabilityScore = Math.max(40, 98 - secWarnings * 15);

      return [
        {
          name: 'CONN',
          fullName: 'Connectivity Health',
          value: latencyScore,
          displayValue: `${latencyScore}%`,
          category: 'health' as const,
          fill: latencyScore > 75 ? '#10b981' : latencyScore > 50 ? '#f59e0b' : '#ef4444',
        },
        {
          name: 'STAB',
          fullName: 'Node Stability',
          value: stabilityScore,
          displayValue: `${stabilityScore}%`,
          category: 'health' as const,
          fill: stabilityScore > 80 ? '#6366f1' : '#f59e0b',
        },
        {
          name: 'LOAD',
          fullName: 'Resource Load',
          value: Math.round(loadScore),
          displayValue: `${Math.round(loadScore)}%`,
          category: 'utilization' as const,
          fill: loadScore > 80 ? '#ef4444' : loadScore > 50 ? '#f59e0b' : '#38bdf8',
        },
        {
          name: 'AVAIL',
          fullName: 'Uptime Reliability',
          value: baseHealth,
          displayValue: `${baseHealth}%`,
          category: 'health' as const,
          fill: baseHealth > 80 ? '#10b981' : '#f59e0b',
        },
      ];
    }

    const entries = Object.entries(activeNode.metrics);
    if (entries.length === 0) return [];

    return entries.map(([key, rawValue]) => {
      const strVal = String(rawValue);
      let numVal = 0;
      
      if (strVal.includes('%')) {
        numVal = parseFloat(strVal.replace(/[^0-9.]/g, '')) || 0;
      } else if (strVal.includes('GB') && strVal.includes('/')) {
        const parts = strVal.split('/');
        const used = parseFloat(parts[0]?.replace(/[^0-9.]/g, '') || '1');
        const total = parseFloat(parts[1]?.replace(/[^0-9.]/g, '') || '1');
        numVal = Math.round((used / total) * 100);
      } else if (strVal.includes('ms')) {
        numVal = parseFloat(strVal.replace(/[^0-9.]/g, '')) || 0;
      } else if (strVal.includes('kW') || strVal.includes('Gbps') || strVal.includes('MB')) {
        numVal = parseFloat(strVal.replace(/[^0-9.]/g, '')) || 0;
      } else {
        const parsed = parseFloat(strVal);
        numVal = isNaN(parsed) ? (key.length * 12) % 100 : parsed;
      }

      const shortName = key
        .split('_')
        .map(w => w.slice(0, 3).toUpperCase())
        .join('')
        .slice(0, 5);

      const isHigh = numVal > 75;
      const isWarn = key.includes('latency') ? numVal > 50 : key.includes('cpu') ? numVal > 80 : false;
      const fill = isWarn ? '#f59e0b' : isHigh ? '#6366f1' : '#10b981';

      return {
        name: shortName,
        fullName: key.replace(/_/g, ' ').toUpperCase(),
        value: numVal,
        displayValue: strVal,
        category: 'general' as const,
        fill,
      };
    });
  }, [activeNode, chartMode]);

  return (
    <div 
      id="c2-inspector-panel"
      className="h-full w-full flex flex-col text-sm border-l border-border-c2 transition-all duration-200"
      style={{
        backgroundColor: `rgba(13, 17, 23, ${overlayOpacity})`,
        backdropFilter: `blur(${Math.max(4, overlayOpacity * 16)}px)`,
      }}
    >
      {/* Header */}
      <div className="p-3 border-b border-border-c2 shrink-0 bg-[var(--color-canvas)]">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">Node Metadata</h2>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-slate-500 uppercase">ID: {activeNode.id}</span>
            {onClose && (
              <button
                onClick={onClose}
                className="p-1 text-slate-400 hover:text-white hover:bg-[var(--color-raised)] rounded transition-colors cursor-pointer"
                title="Close Inspector (Hotkey: I)"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
        <div className="text-[11px] font-mono text-white flex items-center justify-between border-l-2 border-indigo-500 pl-3 py-1 bg-indigo-500/10 rounded-r">
          <div className="flex items-center gap-2">
            <Activity size={14} className="text-indigo-400" />
            <span>INSPECTOR MATRIX</span>
          </div>
          
          {/* EKG Status Indicator */}
          <div className="flex items-center gap-2 bg-[#09090c] border border-border-c2/80 px-2 py-0.5 rounded">
            <div className="flex flex-col text-[8px] font-mono leading-none">
              <span className={`font-bold ${activeNode.status === 'ONLINE' || activeNode.status === 'SYNCED' || activeNode.status === 'FLOWING' || activeNode.status === 'STABLE' ? 'text-emerald-400' : activeNode.status === 'STANDBY' ? 'text-amber-400' : 'text-red-400'}`}>
                {activeNode.status}
              </span>
            </div>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-3 gap-1 mt-2.5 bg-[var(--color-panel)] p-1 rounded-lg border border-[var(--color-border-c2)] text-[10px] font-mono">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-1 rounded font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Activity size={11} />
            <span>Telemetry</span>
          </button>
          
          <button
            onClick={() => setActiveTab('artifacts')}
            className={`py-1 rounded font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
              activeTab === 'artifacts'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Camera size={11} />
            <span>Artifacts</span>
            {artifacts.length > 0 && (
              <span className="w-4 h-4 rounded-full bg-indigo-900 text-indigo-300 text-[9px] flex items-center justify-center">
                {artifacts.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('trace')}
            className={`py-1 rounded font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
              activeTab === 'trace'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Terminal size={11} />
            <span>Trace</span>
          </button>
        </div>
      </div>

      {/* Main Tab Content */}
      <div className="flex-1 overflow-y-auto flex flex-col gap-4 p-4">
        {activeTab === 'overview' && (
          <>
            {/* Node Identity */}
            <section>
              <div className="flex items-center justify-between mb-2 text-slate-400 border-b border-border-c2 pb-1">
                <div className="flex items-center gap-1.5">
                  <Database size={13} className="text-indigo-400" />
                  <span className="text-xs font-bold uppercase tracking-widest">Entity Details</span>
                </div>
                {onCaptureSnapshot && (
                  <button
                    onClick={onCaptureSnapshot}
                    className="flex items-center gap-1 text-[10px] text-indigo-300 bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/80 px-2 py-0.5 rounded transition-colors cursor-pointer"
                  >
                    <Camera size={10} />
                    <span>Snapshot [S]</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-[var(--color-raised)] border border-border-c2 p-2 rounded">
                  <div className="text-[9px] text-slate-400 uppercase mb-0.5 font-mono">Node ID</div>
                  <div className="font-mono text-xs text-indigo-400 font-semibold truncate">{activeNode.id}</div>
                </div>
                <div className="bg-[var(--color-raised)] border border-border-c2 p-2 rounded">
                  <div className="text-[9px] text-slate-400 uppercase mb-0.5 font-mono">Node Class</div>
                  <div className="text-xs text-white uppercase font-mono truncate">{activeNode.type}</div>
                </div>
              </div>
              {activeNode.description && (
                <div className="mt-2 p-2 bg-[#0d0d10] border border-border-c2 rounded text-xs text-slate-300 leading-relaxed">
                  {activeNode.description}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-border-c2 bg-[#0b0b0e] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[9px] font-mono uppercase text-slate-400">Operational controls</div>
                  <div className="mt-1 flex items-center gap-2 text-[11px]"><span className={getNodePriority(activeNode) === 'CRITICAL' ? 'text-rose-400 font-bold' : 'text-slate-300'}>{getNodePriority(activeNode)} PRIORITY</span><span className="text-slate-600">Ã¢â‚¬Â¢</span><span style={{ color: resourcePressure.color }}>{resourcePressure.load === null ? resourcePressure.label : resourcePressure.load + '% ' + resourcePressure.label}</span></div>
                </div>
                <button onClick={() => toggleNodePin(activeNode.id)} className={activeNode.pinned ? 'rounded border border-amber-500/70 bg-amber-950/50 px-2 py-1 text-[10px] font-bold text-amber-300' : 'rounded border border-[var(--color-border-c2)] bg-[var(--color-panel)] px-2 py-1 text-[10px] text-slate-300 hover:text-white'}>{activeNode.pinned ? 'PINNED' : 'PIN LAYOUT'}</button>
              </div>
              <div className="mt-3 flex items-center gap-2"><label className="text-[9px] font-mono uppercase text-slate-500">Pressure</label><input aria-label="Resource pressure" type="range" min="0" max="100" value={resourcePressure.load ?? 0} onChange={(event) => setNodeResourceLoad(activeNode.id, Number(event.target.value))} className="h-1.5 flex-1 cursor-pointer accent-indigo-500" /><span className="w-8 text-right text-[10px] font-mono text-slate-300">{resourcePressure.load === null ? 'Ã¢â‚¬â€' : resourcePressure.load + '%'}</span></div>
              <div className="mt-2 flex gap-1.5"><button onClick={() => setNodeResourceLoad(activeNode.id, 92)} className="rounded border border-fuchsia-500/50 bg-fuchsia-950/30 px-2 py-1 text-[9px] font-bold text-fuchsia-200 hover:bg-fuchsia-900/50">DEMO: PRESSURE PULSE</button><button onClick={() => setNodeResourceLoad(activeNode.id, 0)} className="rounded border border-[var(--color-border-c2)] bg-[var(--color-panel)] px-2 py-1 text-[9px] text-slate-400 hover:text-white">CLEAR SAMPLE</button></div>
              <p className="mt-2 text-[9px] leading-4 text-slate-500">Demo pulse is an explicit operator action. Resource pressure is sample telemetry and does not alter connectivity health.</p>
            </section>

            {/* Recharts Mini-Bar Chart Visualization */}
            <section className="bg-[#0b0b0e] border border-border-c2 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2 border-b border-border-c2/60 pb-1.5">
                <div className="flex items-center gap-1.5 text-white font-mono text-xs">
                  <BarChart2 size={13} className="text-indigo-400" />
                  <span className="font-bold tracking-wider uppercase text-[11px]">Telemetry Visualizer</span>
                </div>
                
                {/* Chart Mode Toggle */}
                <div className="flex items-center space-x-1 bg-[#151518] p-0.5 border border-border-c2 rounded text-[9px] font-mono">
                  <button
                    onClick={() => setChartMode('metrics')}
                    className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                      chartMode === 'metrics'
                        ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Metrics
                  </button>
                  <button
                    onClick={() => setChartMode('health')}
                    className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                      chartMode === 'health'
                        ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Health
                  </button>
                </div>
              </div>

              {/* Recharts Bar Chart Container */}
              <div className="w-full h-32 relative">
                {mounted && parsedChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={parsedChartData}
                      margin={{ top: 8, right: 8, left: -24, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="2 2" stroke="#1f1f24" vertical={false} />
                      <XAxis
                        dataKey="name"
                        stroke="#555"
                        fontSize={9}
                        tickLine={false}
                        axisLine={{ stroke: '#222' }}
                      />
                      <YAxis
                        stroke="#555"
                        fontSize={8}
                        tickLine={false}
                        axisLine={{ stroke: '#222' }}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload as ChartDataPoint;
                            return (
                              <div className="bg-[#121216] border border-border-c2 p-2 rounded shadow-xl font-mono text-[10px] space-y-1">
                                <div className="text-slate-400 uppercase text-[9px]">{data.fullName}</div>
                                <div className="text-white font-bold flex items-center justify-between gap-3">
                                  <span>Raw Value:</span>
                                  <span className="text-indigo-400">{data.displayValue}</span>
                                </div>
                                <div className="text-slate-400 flex items-center justify-between gap-3">
                                  <span>Scale Index:</span>
                                  <span>{data.value}</span>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={28}>
                        {parsedChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-[10px] text-slate-500 font-mono">
                    {mounted ? 'No metrics available to graph.' : 'Initializing graph render...'}
                  </div>
                )}
              </div>
            </section>

            {/* Real-time Metrics Matrix */}
            <section>
              <div className="flex items-center gap-2 mb-2 text-slate-400 border-b border-border-c2 pb-1">
                <Activity size={13} className="text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-widest">Live Telemetry</span>
              </div>
              {Object.keys(activeNode.metrics).length > 0 ? (
                <div className="space-y-2 mt-2">
                  {Object.entries(activeNode.metrics).map(([key, value], i) => (
                    <div key={key} className="bg-[var(--color-raised)] border border-border-c2/70 p-2 rounded">
                      <div className="flex justify-between items-center text-[10px] mb-1">
                        <span className="text-slate-400 uppercase font-mono">{key.replace(/_/g, ' ')}</span>
                        <span className="text-emerald-400 font-mono font-bold">{value}</span>
                      </div>
                      <div className="w-full bg-[#1a1a1c] h-1 rounded overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-indigo-500 to-emerald-400 h-full rounded"
                          style={{ width: `${((i * 23 + key.length * 17) % 55) + 35}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-500 italic mt-2">No telemetry data points available.</div>
              )}
            </section>
          </>
        )}

        {/* Artifacts Tab: Visual Snapshots saved in Node Metadata */}
        {activeTab === 'artifacts' && (
          <section className="flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3 text-slate-400 border-b border-border-c2 pb-1.5">
              <div className="flex items-center gap-2">
                <ImageIcon size={14} className="text-indigo-400" />
                <span className="text-xs font-bold uppercase tracking-widest">Node Artifacts</span>
              </div>
              {onCaptureSnapshot && (
                <button
                  onClick={onCaptureSnapshot}
                  className="flex items-center gap-1.5 text-xs text-white bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1 rounded transition-colors font-mono font-semibold shadow cursor-pointer"
                >
                  <Camera size={12} />
                  <span>Capture New</span>
                </button>
              )}
            </div>

            {artifacts.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center border border-dashed border-[var(--color-border-c2)] rounded-xl bg-[var(--color-canvas)] font-mono">
                <div className="w-10 h-10 rounded-full bg-indigo-950/60 border border-indigo-800/80 flex items-center justify-center text-indigo-400 mb-2">
                  <Camera size={20} />
                </div>
                <div className="text-xs font-bold text-slate-200 mb-1">No Visual Artifacts Saved</div>
                <p className="text-[11px] text-slate-400 max-w-[220px] mb-3">
                  Capture a high-res snapshot of the current projection view to attach it directly to this node.
                </p>
                {onCaptureSnapshot && (
                  <button
                    onClick={onCaptureSnapshot}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera size={12} />
                    <span>Capture Snapshot [S]</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-[10px] text-slate-400 font-mono flex items-center justify-between">
                  <span>{artifacts.length} CAPTURED ARTIFACT{artifacts.length > 1 ? 'S' : ''}</span>
                  <span className="text-emerald-400">PERSISTED IN METADATA</span>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {artifacts.map((art) => (
                    <div
                      key={art.id}
                      className="group bg-[var(--color-panel)] border border-[var(--color-border-c2)] rounded-xl overflow-hidden shadow hover:border-[var(--color-focus)] transition-all font-mono"
                    >
                      {/* Image Thumbnail Preview */}
                      <div 
                        onClick={() => setSelectedArtifact(art)}
                        className="relative aspect-video w-full bg-[#0a0d14] overflow-hidden cursor-pointer flex items-center justify-center group-hover:opacity-95"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={art.previewDataUrl}
                          alt={art.label}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <span className="px-2 py-1 bg-indigo-600 text-white text-[10px] font-bold rounded flex items-center gap-1 shadow">
                            <Maximize2 size={10} /> Expand
                          </span>
                        </div>

                        {/* Projection Badge */}
                        <div className="absolute top-2 left-2 px-2 py-0.5 bg-black/80 backdrop-blur border border-white/10 rounded text-[9px] font-bold uppercase text-indigo-300">
                          {art.projection}
                        </div>
                      </div>

                      {/* Info & Action Buttons */}
                      <div className="p-2.5 flex items-center justify-between gap-2 border-t border-[var(--color-border-c2)]">
                        <div className="truncate">
                          <div className="text-xs font-bold text-slate-200 truncate">{art.label}</div>
                          <div className="text-[9px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <Clock size={10} />
                            <span>{art.timestamp}</span>
                            <span>Ã¢â‚¬Â¢</span>
                            <span>{art.dimensions || '1280x720'}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={art.previewDataUrl}
                            download={`c2_snapshot_${activeNode.id}_${art.projection}_${art.id}.png`}
                            title="Download PNG Artifact"
                            className="p-1.5 bg-[var(--color-raised)] hover:bg-indigo-600 text-slate-300 hover:text-white rounded transition-colors"
                          >
                            <Download size={13} />
                          </a>
                          <button
                            onClick={() => deleteNodeArtifact(activeNode.id, art.id)}
                            title="Purge Artifact"
                            className="p-1.5 bg-[var(--color-raised)] hover:bg-red-600 text-slate-400 hover:text-white rounded transition-colors cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Trace Tab */}
        {activeTab === 'trace' && (
          <section className="flex-1 flex flex-col min-h-[220px]">
            <div className="flex items-center gap-2 mb-2 text-slate-400 border-b border-border-c2 pb-1">
              <Terminal size={13} className="text-indigo-400" />
              <span className="text-xs font-bold uppercase tracking-widest">Execution Trace</span>
            </div>
            <div className="flex-1 bg-[#09090b] border border-[#222] p-2.5 overflow-y-auto text-[10px] font-mono rounded mt-1 space-y-1">
              {activeNode.logs.length > 0 ? (
                <div className="flex flex-col gap-1">
                  {activeNode.logs.map((log, i) => (
                    <motion.div 
                      key={`${activeNode.id}-${i}`}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="text-slate-300 leading-relaxed"
                    >
                      <span className="text-slate-500 mr-1.5 select-none">{new Date().toISOString().split('T')[1].slice(0, 8)}</span>
                      <span className={log.includes('[SEC]') || log.includes('[SYS]') ? 'text-amber-300/90' : 'text-slate-200'}>{log}</span>
                    </motion.div>
                  ))}
                  <div className="animate-pulse text-indigo-400 mt-1">_</div>
                </div>
              ) : (
                <div className="text-slate-500">Awaiting event stream...</div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Fullscreen Artifact Lightbox Modal */}
      <AnimatePresence>
        {selectedArtifact && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-4xl bg-[var(--color-panel)] border border-[var(--color-border-c2)] rounded-2xl overflow-hidden shadow-2xl flex flex-col font-mono"
            >
              {/* Lightbox Header */}
              <div className="flex items-center justify-between px-4 py-3 bg-[var(--color-canvas)] border-b border-[var(--color-border-c2)]">
                <div className="flex items-center gap-2">
                  <Camera size={16} className="text-indigo-400" />
                  <div>
                    <h3 className="text-sm font-bold text-white truncate">{selectedArtifact.label}</h3>
                    <div className="text-[10px] text-slate-400">{selectedArtifact.timestamp} Ã¢â‚¬Â¢ {selectedArtifact.dimensions}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={selectedArtifact.previewDataUrl}
                    download={`c2_snapshot_${selectedArtifact.nodeId}_${selectedArtifact.projection}.png`}
                    className="flex items-center gap-1.5 px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-bold transition-colors"
                  >
                    <Download size={13} />
                    <span>Download PNG</span>
                  </a>
                  <button
                    onClick={() => setSelectedArtifact(null)}
                    className="p-1.5 text-slate-400 hover:text-white hover:bg-[var(--color-raised)] rounded transition-colors cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Lightbox Image Preview */}
              <div className="p-4 bg-[#090d14] flex items-center justify-center max-h-[70vh] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedArtifact.previewDataUrl}
                  alt={selectedArtifact.label}
                  className="max-h-full max-w-full rounded border border-[var(--color-border-c2)] shadow-2xl object-contain"
                />
              </div>

              {/* Lightbox Footer */}
              <div className="px-4 py-2.5 bg-[var(--color-canvas)] border-t border-[var(--color-border-c2)] flex items-center justify-between text-xs text-slate-400">
                <span>Node ID: <strong className="text-white">{selectedArtifact.nodeId}</strong></span>
                <span>Projection: <strong className="text-indigo-400 uppercase">{selectedArtifact.projection}</strong></span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
