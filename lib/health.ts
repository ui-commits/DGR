import type { NodeData } from './ontology';

export type HealthStatus = 'healthy' | 'warning' | 'critical';

export interface NodeHealthInfo {
  status: HealthStatus;
  color: string;
  ringColor: string;
  glowColor: string;
  badgeClass: string;
  label: string;
  pingClass: string;
}
export interface NodeResourcePressure {
  load: number | null;
  status: 'unknown' | 'nominal' | 'elevated' | 'high';
  color: string;
  label: string;
}

function parsePercent(value: string | number | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.min(100, value));
  if (typeof value !== 'string') return null;
  const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ''));
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : null;
}

/** Resource pressure is independent from connectivity health. */
export function getNodeResourcePressure(node?: NodeData | null): NodeResourcePressure {
  if (!node) return { load: null, status: 'unknown', color: '#64748b', label: 'NO SIGNAL' };
  const metrics = node.metrics ?? {};
  const candidates = [metrics.resource_load, metrics.load, metrics.cpu_usage, metrics.backpressure];
  const load = candidates.map((value) => parsePercent(value)).find((value): value is number => value !== null) ?? null;
  if (load === null) return { load, status: 'unknown', color: '#64748b', label: 'UNREPORTED' };
  if (load >= 80) return { load, status: 'high', color: '#f43f5e', label: 'HIGH PRESSURE' };
  if (load >= 60) return { load, status: 'elevated', color: '#f59e0b', label: 'ELEVATED' };
  return { load, status: 'nominal', color: '#10b981', label: 'NOMINAL' };
}

export function isNodeHighPressure(node?: NodeData | null): boolean {
  return getNodeResourcePressure(node).status === 'high';
}

/**
 * Computes the connectivity health metadata for any node.
 * Green (#10b981) for healthy/online/stable/synced
 * Yellow (#f59e0b) for warning/standby/high latency
 * Red (#f43f5e) for critical/offline/degraded
 */
export function getNodeHealth(node?: NodeData | null): NodeHealthInfo {
  if (!node) {
    return {
      status: 'healthy',
      color: '#10b981',
      ringColor: 'rgba(16, 185, 129, 0.7)',
      glowColor: 'rgba(16, 185, 129, 0.25)',
      badgeClass: 'text-emerald-400 bg-emerald-950/80 border-emerald-700/80',
      label: 'HEALTHY',
      pingClass: 'fill-emerald-500',
    };
  }

  const isOffline = node.status === 'OFFLINE';
  const isStandby = node.status === 'STANDBY';

  const latency = typeof node.metrics?.latency === 'string' ? parseInt(node.metrics.latency, 10) : 0;
  const dropped = typeof node.metrics?.dropped === 'number' ? node.metrics.dropped : 0;

  if (isOffline || dropped > 50) {
    return {
      status: 'critical',
      color: '#f43f5e',
      ringColor: 'rgba(244, 63, 94, 0.8)',
      glowColor: 'rgba(244, 63, 94, 0.35)',
      badgeClass: 'text-rose-400 bg-rose-950/80 border-rose-700/80',
      label: 'CRITICAL',
      pingClass: 'fill-rose-500',
    };
  }

  if (isStandby || latency > 100) {
    return {
      status: 'warning',
      color: '#f59e0b',
      ringColor: 'rgba(245, 158, 11, 0.8)',
      glowColor: 'rgba(245, 158, 11, 0.35)',
      badgeClass: 'text-amber-400 bg-amber-950/80 border-amber-700/80',
      label: 'WARNING',
      pingClass: 'fill-amber-500',
    };
  }

  return {
    status: 'healthy',
    color: '#10b981',
    ringColor: 'rgba(16, 185, 129, 0.75)',
    glowColor: 'rgba(16, 185, 129, 0.25)',
    badgeClass: 'text-emerald-400 bg-emerald-950/80 border-emerald-700/80',
    label: 'HEALTHY',
    pingClass: 'fill-emerald-500',
  };
}
