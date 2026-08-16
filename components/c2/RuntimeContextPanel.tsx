"use client";

import React, { memo, useMemo } from "react";
import { Activity, ArrowUpRight, Database, Network, Radio, Server } from "lucide-react";
import type { NodeData } from "@/lib/ontology";
import type { ProjectionMode } from "@/lib/projections";
import { getNodeHealth, getNodeResourcePressure } from "@/lib/health";

interface RuntimeContextPanelProps {
  activeNode: NodeData;
  nodes: Record<string, NodeData>;
  projection: ProjectionMode;
  onSelectNode: (nodeId: string) => void;
}

export const RuntimeContextPanel = memo(function RuntimeContextPanel({ activeNode, nodes, projection, onSelectNode }: RuntimeContextPanelProps) {
  const health = getNodeHealth(activeNode);
  const pressure = getNodeResourcePressure(activeNode);
  const children = useMemo(() => activeNode.childrenIds.map((id) => nodes[id]).filter(Boolean), [activeNode.childrenIds, nodes]);
  const metrics = useMemo(() => Object.entries(activeNode.metrics || {}).slice(0, 4), [activeNode.metrics]);
  const activity = useMemo(() => activeNode.logs.slice(0, 4), [activeNode.logs]);

  return (
    <aside aria-label="Runtime context" className="hidden xl:flex absolute bottom-4 left-4 top-4 z-30 w-80 flex-col overflow-hidden rounded-xl border border-[var(--color-border-c2)] bg-[var(--color-panel)]/95 shadow-2xl backdrop-blur-xl">
      <div className="border-b border-[var(--color-border-c2)] bg-[var(--color-raised)] px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--color-focus)]">
            <Radio size={13} className="animate-pulse" />
            Runtime context
          </div>
          <span className="rounded border border-[var(--color-border-c2)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--color-text-secondary)]">{projection.toUpperCase()}</span>
        </div>
        <div className="mt-3 flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border" style={{ borderColor: health.color, color: health.color, backgroundColor: health.color + "18" }}>
            <Server size={16} />
          </div>
          <div className="min-w-0">
            <div className="truncate font-mono text-sm font-bold text-[var(--color-text-primary)]">{activeNode.label}</div>
            <div className="mt-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">{activeNode.id.toUpperCase()} / {activeNode.type}</div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <section>
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-[var(--color-text-secondary)]">
            <span>Live posture</span>
            <span style={{ color: health.color }}>{health.label}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[var(--color-border-c2)] bg-[var(--color-canvas)] p-2.5">
              <div className="font-mono text-[9px] uppercase text-[var(--color-text-muted)]">Pressure</div>
              <div className="mt-1 font-mono text-xs font-bold" style={{ color: pressure.color }}>{pressure.load === null ? pressure.label : pressure.load + "%"}</div>
            </div>
            <div className="rounded-lg border border-[var(--color-border-c2)] bg-[var(--color-canvas)] p-2.5">
              <div className="font-mono text-[9px] uppercase text-[var(--color-text-muted)]">Children</div>
              <div className="mt-1 font-mono text-xs font-bold text-[var(--color-text-primary)]">{children.length}</div>
            </div>
          </div>
        </section>

        <section>
          <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[var(--color-text-secondary)]"><Activity size={12} className="text-[var(--color-info)]" /> Telemetry</div>
          <div className="space-y-1.5">
            {metrics.length > 0 ? metrics.map(([key, value]) => (
              <div key={key} className="flex items-center justify-between gap-3 rounded border border-[var(--color-border-subtle)] bg-[var(--color-canvas)] px-2.5 py-2 font-mono text-[10px]">
                <span className="truncate uppercase text-[var(--color-text-muted)]">{key.replace(/_/g, " ")}</span>
                <span className="shrink-0 font-bold text-[var(--color-text-primary)]">{String(value)}</span>
              </div>
            )) : <div className="rounded border border-dashed border-[var(--color-border-c2)] p-3 text-center font-mono text-[10px] text-[var(--color-text-muted)]">No telemetry reported.</div>}
          </div>
        </section>

        <section>
          <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[var(--color-text-secondary)]"><Network size={12} className="text-[var(--color-focus)]" /> Linked nodes</div>
          <div className="space-y-1.5">
            {children.length > 0 ? children.slice(0, 5).map((node) => (
              <button key={node.id} type="button" onClick={() => onSelectNode(node.id)} className="flex w-full items-center justify-between gap-2 rounded border border-[var(--color-border-subtle)] bg-[var(--color-canvas)] px-2.5 py-2 text-left transition hover:border-[var(--color-focus)] hover:bg-[var(--color-raised)]">
                <span className="min-w-0 truncate font-mono text-[10px] text-[var(--color-text-primary)]">{node.label}</span>
                <ArrowUpRight size={12} className="shrink-0 text-[var(--color-text-secondary)]" />
              </button>
            )) : <div className="rounded border border-dashed border-[var(--color-border-c2)] p-3 text-center font-mono text-[10px] text-[var(--color-text-muted)]">No linked children.</div>}
          </div>
        </section>

        <section>
          <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[var(--color-text-secondary)]"><Database size={12} className="text-[var(--color-healthy)]" /> Recent activity</div>
          <div className="space-y-2">
            {activity.length > 0 ? activity.map((entry, index) => <div key={index} className="border-l-2 border-[var(--color-border-c2)] pl-2.5 font-mono text-[10px] leading-4 text-[var(--color-text-secondary)]">{entry}</div>) : <div className="font-mono text-[10px] text-[var(--color-text-muted)]">No recent events for this node.</div>}
          </div>
        </section>
      </div>
    </aside>
  );
});