'use client';

import React from 'react';
import { motion } from 'motion/react';
import { NodeData } from '@/lib/ontology';
import { getNodeHealth, getNodeResourcePressure, NodeHealthInfo } from '@/lib/health';

export interface LayoutNodePosition {
  id: string;
  node: NodeData;
  x: number; // relative to center (0, 0)
  y: number; // relative to center (0, 0)
  health: NodeHealthInfo;
}

interface DigitalDataFlowPathsProps {
  centerNode: LayoutNodePosition;
  parentNode: LayoutNodePosition | null;
  childrenNodes: LayoutNodePosition[];
  siblingFlows?: boolean;
}

/**
 * DigitalDataFlowPaths: Renders subtle, animated SVG paths with continuous data packet
 * flow pulses between connected nodes in Digital projection mode.
 */
export function DigitalDataFlowPaths({
  centerNode,
  parentNode,
  childrenNodes,
  siblingFlows = true,
}: DigitalDataFlowPathsProps) {
  return (
    <svg 
      className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-0"
      style={{ filter: 'drop-shadow(0 0 6px rgba(99,102,241,0.25))' }}
    >
      <defs>
        {/* Glow Filters */}
        <filter id="data-glow-cyan" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Dynamic Flow Gradients */}
        <linearGradient id="flow-gradient-active" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0.8" />
        </linearGradient>

        <linearGradient id="flow-gradient-parent" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0.8" />
        </linearGradient>

        {/* Reusable Arrowhead Marker for Data Direction */}
        <marker
          id="flow-arrow"
          viewBox="0 0 6 6"
          refX="4"
          refY="3"
          markerWidth="4"
          markerHeight="4"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 5 3 L 0 5 z" fill="#38bdf8" fillOpacity="0.8" />
        </marker>
      </defs>

      <g transform="translate(0, 0)">
        {/* 1. Parent Node -> Center Active Node Data Flow */}
        {parentNode && (
          <ParentToCenterFlow
            parent={parentNode}
            center={centerNode}
          />
        )}

        {/* 2. Center Active Node <-> Children Satellite Nodes Data Flow */}
        {childrenNodes.map((child, idx) => (
          <CenterToChildFlow
            key={`flow-child-${child.id}`}
            center={centerNode}
            child={child}
            index={idx}
          />
        ))}

        {/* 3. Inter-Satellite Peer Mesh Flow Paths (Lateral data routing) */}
        {siblingFlows && childrenNodes.length > 1 && (
          <SiblingMeshFlows childrenNodes={childrenNodes} />
        )}
      </g>
    </svg>
  );
}

/**
 * Animated flow path between Parent Node and Center Active Node.
 */
function ParentToCenterFlow({
  parent,
  center,
}: {
  parent: LayoutNodePosition;
  center: LayoutNodePosition;
}) {
  // Convert relative coordinates (relative to center of container)
  // Let's use SVG coordinates centered via 50% / 50%
  const x1 = `calc(50% + ${parent.x}px)`;
  const y1 = `calc(50% + ${parent.y + 24}px)`;
  const x2 = `calc(50% + ${center.x}px)`;
  const y2 = `calc(50% + ${center.y - 78}px)`;

  return (
    <g className="parent-flow-group">
      {/* Static Sub-track */}
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="#6366f1"
        strokeWidth="1.2"
        strokeOpacity="0.25"
        strokeDasharray="2 4"
      />

      {/* Animated Data Stream Line */}
      <motion.line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="url(#flow-gradient-parent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="8 12"
        animate={{
          strokeDashoffset: [40, 0],
          strokeOpacity: [0.4, 0.9, 0.4],
        }}
        transition={{
          strokeDashoffset: { duration: 1.8, repeat: Infinity, ease: "linear" },
          strokeOpacity: { duration: 2.2, repeat: Infinity, ease: "easeInOut" },
        }}
      />
    </g>
  );
}

/**
 * Animated flow path between Center Node and each Satellite Child Node.
 */
function CenterToChildFlow({
  center,
  child,
  index,
}: {
  center: LayoutNodePosition;
  child: LayoutNodePosition;
  index: number;
}) {
  const startX = `calc(50% + ${center.x}px)`;
  const startY = `calc(50% + ${center.y}px)`;
  const targetX = `calc(50% + ${child.x}px)`;
  const targetY = `calc(50% + ${child.y}px)`;

  const pressure = getNodeResourcePressure(child.node);
  const flowColor = pressure.status === 'high' ? '#f43f5e' : pressure.status === 'elevated' ? '#f59e0b' : child.health.color;
  const duration = pressure.status === 'high' ? 0.85 : child.health.status === 'critical' ? 1.0 : child.health.status === 'warning' ? 1.5 : 2.2;

  return (
    <g className="center-child-flow">
      {/* 1. Underlying ambient spline track */}
      <line
        x1={startX}
        y1={startY}
        x2={targetX}
        y2={targetY}
        fill="none"
        stroke={flowColor}
        strokeWidth="1.2"
        strokeOpacity="0.18"
      />

      {/* 2. Pulsing Data Flow Track with Dash animation */}
      <motion.line
        x1={startX}
        y1={startY}
        x2={targetX}
        y2={targetY}
        fill="none"
        stroke={flowColor}
        strokeWidth={pressure.status === 'high' ? 2.6 : 1.8}
        strokeLinecap="round"
        strokeDasharray="6 14"
        animate={{
          strokeDashoffset: [0, -40],
          strokeOpacity: [0.35, 0.85, 0.35],
        }}
        transition={{
          strokeDashoffset: {
            duration,
            repeat: Infinity,
            ease: "linear",
          },
          strokeOpacity: {
            duration: duration * 1.5,
            repeat: Infinity,
            ease: "easeInOut",
          },
        }}
      />

      {/* 3. Fast High-Intensity Photon Packet along the path */}
      <motion.line
        x1={startX}
        y1={startY}
        x2={targetX}
        y2={targetY}
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="10 160"
        animate={{
          strokeDashoffset: [170, -170],
        }}
        transition={{
          duration: duration * 1.2,
          repeat: Infinity,
          ease: "easeInOut",
          delay: (index % 3) * 0.35,
        }}
        style={{ filter: `drop-shadow(0 0 3px ${child.health.color})` }}
      />
    </g>
  );
}

/**
 * Inter-satellite lateral bridges showing subtle cluster synchronization.
 */
function SiblingMeshFlows({
  childrenNodes,
}: {
  childrenNodes: LayoutNodePosition[];
}) {
  return (
    <g className="sibling-mesh-flow">
      {childrenNodes.map((child, idx) => {
        const nextChild = childrenNodes[(idx + 1) % childrenNodes.length];
        if (childrenNodes.length < 2 || idx === childrenNodes.length - 1 && childrenNodes.length > 2) return null;

        const startX = `calc(50% + ${child.x}px)`;
        const startY = `calc(50% + ${child.y}px)`;
        const targetX = `calc(50% + ${nextChild.x}px)`;
        const targetY = `calc(50% + ${nextChild.y}px)`;

        return (
          <motion.line
            key={`mesh-${child.id}-${nextChild.id}`}
            x1={startX}
            y1={startY}
            x2={targetX}
            y2={targetY}
            fill="none"
            stroke="#6366f1"
            strokeWidth="1"
            strokeOpacity="0.16"
            strokeDasharray="3 6"
            animate={{
              strokeDashoffset: [0, -18],
            }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: "linear",
            }}
          />
        );
      })}
    </g>
  );
}
