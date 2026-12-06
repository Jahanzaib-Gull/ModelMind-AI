"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Background,
  BaseEdge,
  Controls,
  Handle,
  Position,
  ReactFlow,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { BrainCircuit, Play, RotateCcw, Sparkles } from "lucide-react";
import {
  AGENT_ARCHITECTURE_EDGES,
  AGENT_ARCHITECTURE_NODES,
  type AgentNodeDetail,
} from "../../lib/demo-data";
import { usePrefersReducedMotion } from "../motion-primitives";

const PHASE_STYLES: Record<AgentNodeDetail["phase"], string> = {
  Observe: "border-cyan-400/50 text-cyan-300 bg-cyan-500/15",
  Reason: "border-indigo-400/50 text-indigo-300 bg-indigo-500/15",
  Search: "border-violet-400/50 text-violet-300 bg-violet-500/15",
  Act: "border-sky-400/50 text-sky-300 bg-sky-500/15",
  Evaluate: "border-emerald-400/50 text-emerald-300 bg-emerald-500/15",
  Adapt: "border-amber-400/50 text-amber-300 bg-amber-500/15",
};

const DEMO_SEQUENCE: {
  phase: AgentNodeDetail["phase"];
  nodeIds: string[];
  caption: string;
}[] = [
  {
    phase: "Observe",
    nodeIds: ["dataset-env", "software-sensors", "dataset-profiling"],
    caption: "Observe: Software sensors & profiler read CSV schema, missing values, and class skew.",
  },
  {
    phase: "Reason",
    nodeIds: ["knowledge-base", "rule-reasoning", "internal-state"],
    caption: "Reason: Knowledge base & rules choose Macro F1 metric and prioritize eligible families.",
  },
  {
    phase: "Search",
    nodeIds: ["heuristic-search"],
    caption: "Search: Heuristic engine selects distance-1 hyperparameter neighbors around top families.",
  },
  {
    phase: "Act",
    nodeIds: ["action-selection", "software-actuators", "ml-training"],
    caption: "Act: Action gate dispatches zero-leakage ColumnTransformer + scikit-learn fit.",
  },
  {
    phase: "Evaluate",
    nodeIds: ["performance-eval", "utility-function"],
    caption: "Evaluate: Validation metrics & fit duration combine into scalar validation utility.",
  },
  {
    phase: "Adapt",
    nodeIds: ["feedback-mech", "internal-state", "heuristic-search"],
    caption: "Adapt: Feedback mechanism updates episodic memory and redirects the next search iteration.",
  },
];

type CustomNodeData = {
  detail: AgentNodeDetail;
  isSelected: boolean;
  isConnected: boolean;
  isDemoActive: boolean;
};

function AgentNodeCard({ data }: NodeProps<Node<CustomNodeData>>) {
  const { detail, isSelected, isConnected, isDemoActive } = data;
  const activeRing = isDemoActive
    ? "border-cyan-400 shadow-[0_0_28px_-4px_rgba(34,211,238,0.75)] scale-[1.03]"
    : isSelected
      ? "border-indigo-400 shadow-[0_0_24px_-6px_rgba(99,102,241,0.7)]"
      : isConnected
        ? "border-cyan-400/60"
        : "border-[var(--border-subtle)] opacity-90";

  return (
    <div
      className={`min-w-[174px] rounded-xl border bg-[var(--bg-surface)] px-3.5 py-2.5 transition-all duration-300 ${activeRing}`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-cyan-400" />
      <div className="flex items-center justify-between gap-2">
        <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${PHASE_STYLES[detail.phase]}`}>
          {detail.phase}
        </span>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">{detail.shortTag}</span>
      </div>
      <div className="mt-1.5 font-display text-xs font-bold text-[var(--text-primary)]">{detail.label}</div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-indigo-400" />
    </div>
  );
}

type SignalEdgeData = {
  highlighted?: boolean;
  animatedSignal?: boolean;
};

function SignalEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<Edge<SignalEdgeData>>) {
  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const highlighted = data?.highlighted;
  const animatedSignal = data?.animatedSignal;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: highlighted ? "#22d3ee" : "#6366f1",
          strokeOpacity: highlighted ? 0.95 : 0.35,
          strokeWidth: highlighted ? 2.4 : 1.4,
        }}
      />
      {animatedSignal && (
        <circle r={highlighted ? 4 : 2.5} fill={highlighted ? "#22d3ee" : "#818cf8"}>
          <animateMotion dur={highlighted ? "1.2s" : "2.8s"} repeatCount="indefinite" path={edgePath} />
        </circle>
      )}
    </>
  );
}

const nodeTypes = { agentNode: AgentNodeCard };
const edgeTypes = { signalEdge: SignalEdge };

export function AgentArchitectureSection() {
  const reduced = usePrefersReducedMotion();
  const [selectedId, setSelectedId] = useState<string>("heuristic-search");
  const [demoStep, setDemoStep] = useState<number | null>(null);
  const [runningDemo, setRunningDemo] = useState(false);

  useEffect(() => {
    if (!runningDemo) return;
    let current = 0;
    setDemoStep(0);
    setSelectedId(DEMO_SEQUENCE[0].nodeIds[0]);

    const timer = setInterval(() => {
      current += 1;
      if (current >= DEMO_SEQUENCE.length) {
        setRunningDemo(false);
        setDemoStep(null);
        clearInterval(timer);
        return;
      }
      setDemoStep(current);
      setSelectedId(DEMO_SEQUENCE[current].nodeIds[0]);
    }, 1500);

    return () => clearInterval(timer);
  }, [runningDemo]);

  const activeDemoNodeSet = useMemo(() => {
    if (demoStep === null) return new Set<string>();
    return new Set(DEMO_SEQUENCE[demoStep].nodeIds);
  }, [demoStep]);

  const connectedNodeIds = useMemo(() => {
    const ids = new Set<string>();
    AGENT_ARCHITECTURE_EDGES.forEach((edge) => {
      if (edge.source === selectedId) ids.add(edge.target);
      if (edge.target === selectedId) ids.add(edge.source);
    });
    return ids;
  }, [selectedId]);

  const nodes: Node<CustomNodeData>[] = useMemo(
    () =>
      AGENT_ARCHITECTURE_NODES.map((detail) => ({
        id: detail.id,
        type: "agentNode",
        position: detail.position,
        data: {
          detail,
          isSelected: detail.id === selectedId,
          isConnected: connectedNodeIds.has(detail.id),
          isDemoActive: activeDemoNodeSet.has(detail.id),
        },
      })),
    [selectedId, connectedNodeIds, activeDemoNodeSet]
  );

  const edges: Edge<SignalEdgeData>[] = useMemo(
    () =>
      AGENT_ARCHITECTURE_EDGES.map((edge) => {
        const isIncident = edge.source === selectedId || edge.target === selectedId;
        const isDemoEdge =
          demoStep !== null &&
          (activeDemoNodeSet.has(edge.source) || activeDemoNodeSet.has(edge.target));
        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: "signalEdge",
          data: {
            highlighted: isIncident || isDemoEdge,
            animatedSignal: !reduced && (isIncident || isDemoEdge || demoStep === null),
          },
        };
      }),
    [selectedId, demoStep, activeDemoNodeSet, reduced]
  );

  const selectedNode =
    AGENT_ARCHITECTURE_NODES.find((n) => n.id === selectedId) ?? AGENT_ARCHITECTURE_NODES[0];

  const incomingNames = AGENT_ARCHITECTURE_EDGES.filter((e) => e.target === selectedId).map(
    (e) => AGENT_ARCHITECTURE_NODES.find((n) => n.id === e.source)?.label ?? e.source
  );
  const outgoingNames = AGENT_ARCHITECTURE_EDGES.filter((e) => e.source === selectedId).map(
    (e) => AGENT_ARCHITECTURE_NODES.find((n) => n.id === e.target)?.label ?? e.target
  );

  return (
    <section
      id="inside-the-intelligence"
      className="relative border-b border-[var(--border-subtle)] py-20 lg:py-28"
    >
      <div className="mx-auto max-w-[1340px] px-5 sm:px-8">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs font-medium text-cyan-300">
              <BrainCircuit className="h-3.5 w-3.5" />
              <span>Inside the Intelligence · Interactive Agent Graph</span>
            </div>
            <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
              Inspect every sensor, rule, memory, and actuator.
            </h2>
            <p className="text-base text-[var(--text-secondary)]">
              Click any of the 13 architectural components below to trace its connections, inputs, outputs, and role in
              the autonomous decision cycle.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 font-mono text-[11px] text-amber-300">
              Simulated Architecture Demo (Not Live Backend)
            </span>
            <button
              type="button"
              onClick={() => setRunningDemo(true)}
              disabled={runningDemo}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-all hover:brightness-110 disabled:opacity-60"
            >
              {runningDemo ? <RotateCcw className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              <span>{runningDemo ? "Executing Cycle..." : "Run Agent Demo"}</span>
            </button>
          </div>
        </div>

        {/* Live 6-phase demo progress bar */}
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {DEMO_SEQUENCE.map((step, idx) => {
            const active = demoStep === idx;
            return (
              <button
                key={step.phase}
                type="button"
                onClick={() => {
                  setRunningDemo(false);
                  setDemoStep(idx);
                  setSelectedId(step.nodeIds[0]);
                }}
                className={`rounded-xl border px-3 py-2 text-left transition-all ${
                  active
                    ? "border-cyan-400 bg-cyan-500/15 text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="font-mono text-[10px] uppercase">0{idx + 1} · {step.phase}</div>
                <div className="mt-0.5 truncate text-xs font-semibold text-[var(--text-primary)]">
                  {step.nodeIds.length} active module{step.nodeIds.length > 1 ? "s" : ""}
                </div>
              </button>
            );
          })}
        </div>

        {demoStep !== null && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2.5 font-mono text-xs text-cyan-200">
            <Sparkles className="h-4 w-4 shrink-0 text-cyan-400" />
            <span>{DEMO_SEQUENCE[demoStep].caption}</span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.45fr_0.85fr]">
          {/* Interactive React Flow Canvas */}
          <div className="glass-panel h-[520px] overflow-hidden rounded-3xl">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodeClick={(_, node) => {
                setRunningDemo(false);
                setDemoStep(null);
                setSelectedId(node.id);
              }}
              fitView
              fitViewOptions={{ padding: 0.16 }}
              nodesDraggable={false}
              nodesConnectable={false}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={24} size={1} color="rgba(148,163,184,0.16)" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>

          {/* Node Inspector Panel */}
          <aside className="glass-panel flex flex-col justify-between rounded-3xl p-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <span
                    className={`inline-block rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${PHASE_STYLES[selectedNode.phase]}`}
                  >
                    {selectedNode.phase} Phase · {selectedNode.shortTag}
                  </span>
                  <h3 className="mt-2 font-display text-2xl font-bold text-[var(--text-primary)]">
                    {selectedNode.label}
                  </h3>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{selectedNode.description}</p>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3.5">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                  Role in Decision Cycle
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {selectedNode.decisionRole}
                </p>
              </div>

              <div className="grid gap-2.5">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                  <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Example Input</div>
                  <code className="mt-1 block font-mono text-xs text-cyan-300">{selectedNode.exampleInput}</code>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3">
                  <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Example Output</div>
                  <code className="mt-1 block font-mono text-xs text-emerald-300">{selectedNode.exampleOutput}</code>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                <div>
                  <div className="mb-1 font-mono text-[10px] uppercase text-[var(--text-muted)]">Inputs From</div>
                  <div className="flex flex-wrap gap-1">
                    {incomingNames.length ? (
                      incomingNames.map((n) => (
                        <span
                          key={n}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                        >
                          {n}
                        </span>
                      ))
                    ) : (
                      <span className="text-[var(--text-muted)]">External CSV Source</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="mb-1 font-mono text-[10px] uppercase text-[var(--text-muted)]">Feeds Into</div>
                  <div className="flex flex-wrap gap-1">
                    {outgoingNames.length ? (
                      outgoingNames.map((n) => (
                        <span
                          key={n}
                          className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300"
                        >
                          {n}
                        </span>
                      ))
                    ) : (
                      <span className="text-[var(--text-muted)]">Terminal</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
              <div className="mb-2 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Quick-Jump All 13 Nodes
              </div>
              <div className="flex flex-wrap gap-1">
                {AGENT_ARCHITECTURE_NODES.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => {
                      setRunningDemo(false);
                      setDemoStep(null);
                      setSelectedId(node.id);
                    }}
                    className={`rounded-md px-2 py-1 font-mono text-[10px] transition-colors ${
                      node.id === selectedId
                        ? "bg-indigo-600 text-white"
                        : "bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {node.shortTag}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
