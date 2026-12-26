import React, { useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  Check,
  X,
  AlertTriangle,
  Plus,
  Download,
} from 'lucide-react';
import { api } from '../api';
import type { GraphNode, GraphPayload, UserRole } from '../types';

interface DependencyGraphPageProps {
  graph: GraphPayload | null;
  userRole?: UserRole;
  onGraphChanged: () => void;
}

export const DependencyGraphPage: React.FC<DependencyGraphPageProps> = ({
  graph,
  userRole = 'student',
  onGraphChanged,
}) => {
  const [domainFilter, setDomainFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [highlightMode, setHighlightMode] = useState<boolean>(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [panOrigin, setPanOrigin] = useState({ x: 0, y: 0 });

  // Node drag-and-drop position overrides
  const [customPositions, setCustomPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [newSource, setNewSource] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newEvidence, setNewEvidence] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const canGovernEdges = userRole === 'professor' || userRole === 'admin';

  const domains = useMemo(() => {
    if (!graph) return ['All'];
    return ['All', ...Array.from(new Set(graph.nodes.map((n) => n.domain)))];
  }, [graph]);

  const categories = useMemo(() => {
    if (!graph) return ['All'];
    return ['All', ...Array.from(new Set(graph.nodes.map((n) => n.category)))];
  }, [graph]);

  const scopedData = useMemo(() => {
    if (!graph) return null;
    const nodes = graph.nodes.filter((n) => {
      const okDomain = domainFilter === 'All' || n.domain === domainFilter;
      const okCat = categoryFilter === 'All' || n.category === categoryFilter;
      return okDomain && okCat;
    });
    const nodeIds = new Set(nodes.map((n) => n.id));
    const approvedEdges =
      statusFilter === 'pending'
        ? []
        : graph.approvedEdges.filter((e) => nodeIds.has(e.sourceId) && nodeIds.has(e.targetId));
    const pendingEdges =
      statusFilter === 'approved'
        ? []
        : graph.pendingEdges.filter((e) => nodeIds.has(e.sourceId) && nodeIds.has(e.targetId));

    const depthMap = new Map<string, number>();
    nodes.forEach((n) => depthMap.set(n.id, 0));
    for (let iter = 0; iter < nodes.length; iter++) {
      let changed = false;
      for (const edge of approvedEdges) {
        const dSrc = depthMap.get(edge.sourceId) || 0;
        const dDst = depthMap.get(edge.targetId) || 0;
        if (dSrc + 1 > dDst) {
          depthMap.set(edge.targetId, dSrc + 1);
          changed = true;
        }
      }
      if (!changed) break;
    }

    const columns = new Map<number, GraphNode[]>();
    for (const n of nodes) {
      const col = n.role === 'Isolated' ? 0 : depthMap.get(n.id) || 0;
      if (!columns.has(col)) columns.set(col, []);
      columns.get(col)!.push(n);
    }

    const positions = new Map<string, { x: number; y: number }>();
    const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
    const colSpacing = 230;
    const rowSpacing = 105;

    sortedCols.forEach((colKey, colIdx) => {
      const colNodes = columns.get(colKey)!;
      colNodes.sort((a, b) => a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name));
      colNodes.forEach((n, rowIdx) => {
        const override = customPositions[n.id];
        positions.set(
          n.id,
          override || {
            x: 120 + colIdx * colSpacing,
            y: 75 + rowIdx * rowSpacing,
          },
        );
      });
    });

    const width = Math.max(920, 240 + sortedCols.length * colSpacing);
    const maxRows = Math.max(1, ...Array.from(columns.values()).map((arr) => arr.length));
    const height = Math.max(460, 130 + maxRows * rowSpacing);

    return { nodes, approvedEdges, pendingEdges, positions, width, height };
  }, [graph, domainFilter, categoryFilter, statusFilter, customPositions]);

  // Compute upstream prerequisite & downstream dependent chains for selected node
  const highlightedChains = useMemo(() => {
    const ancestors = new Set<string>();
    const descendants = new Set<string>();
    const edgeSet = new Set<string>();

    if (!graph || !selectedNodeId) {
      return { ancestors, descendants, edgeSet };
    }

    // BFS upstream (target === curr)
    const upQ = [selectedNodeId];
    while (upQ.length > 0) {
      const curr = upQ.shift()!;
      for (const e of graph.approvedEdges) {
        if (e.targetId === curr) {
          edgeSet.add(e.id);
          if (!ancestors.has(e.sourceId)) {
            ancestors.add(e.sourceId);
            upQ.push(e.sourceId);
          }
        }
      }
    }

    // BFS downstream (source === curr)
    const downQ = [selectedNodeId];
    while (downQ.length > 0) {
      const curr = downQ.shift()!;
      for (const e of graph.approvedEdges) {
        if (e.sourceId === curr) {
          edgeSet.add(e.id);
          if (!descendants.has(e.targetId)) {
            descendants.add(e.targetId);
            downQ.push(e.targetId);
          }
        }
      }
    }

    return { ancestors, descendants, edgeSet };
  }, [graph, selectedNodeId]);

  if (!graph || !scopedData) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
        Loading dependency graph…
      </div>
    );
  }

  const selectedNode =
    scopedData.nodes.find((n) => n.id === selectedNodeId) || null;
  const inspectorNode = selectedNode || scopedData.nodes[0] || null;
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  const roleColor = (role: GraphNode['role']) => {
    switch (role) {
      case 'Foundational':
        return { fill: '#EFF6FF', stroke: '#1D4ED8', text: '#1E3A8A' };
      case 'Advanced':
        return { fill: '#ECFDF5', stroke: '#059669', text: '#065F46' };
      case 'Isolated':
        return { fill: '#F8FAFC', stroke: '#94A3B8', text: '#475569' };
      default:
        return { fill: '#FFFFFF', stroke: '#475569', text: '#0F172A' };
    }
  };

  const clientToSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = scopedData.width / Math.max(1, rect.width);
    const scaleY = scopedData.height / Math.max(1, rect.height);
    const rawX = (clientX - rect.left) * scaleX;
    const rawY = (clientY - rect.top) * scaleY;
    return {
      x: (rawX - pan.x) / zoom,
      y: (rawY - pan.y) / zoom,
    };
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skill_dependency_graph.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      nodes: scopedData.nodes,
      approvedEdges: scopedData.approvedEdges,
      pendingEdges: scopedData.pendingEdges,
      analysis: graph.analysis,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skill_dependency_graph.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStatusChange = async (id: string, status: 'approved' | 'pending' | 'rejected') => {
    setActionError(null);
    try {
      await api.updateRelationshipStatus(id, status);
      onGraphChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update edge status.');
    }
  };

  const handlePropose = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      await api.proposeRelationship({
        sourceId: newSource,
        targetId: newTarget,
        evidence: newEvidence,
      });
      setNewEvidence('');
      onGraphChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to propose relationship.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Interactive Skill Dependency Graph
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Drag any skill node to reposition, click a node to highlight its prerequisite and dependent chains, or export the DAG.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportSvg}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export SVG
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search skill node…"
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white w-44"
            />
          </div>
          <select
            aria-label="Filter graph domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {domains.map((d) => (
              <option key={d} value={d}>
                Domain: {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter skill category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                Category: {c}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter relationship status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'approved' | 'pending')}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">Edges: Approved + Pending</option>
            <option value="approved">Edges: Approved Only</option>
            <option value="pending">Edges: Pending Review Only</option>
          </select>
          {selectedNodeId && (
            <button
              type="button"
              onClick={() => setHighlightMode((v) => !v)}
              className={`px-3 py-1.5 text-xs font-medium border rounded-lg cursor-pointer ${
                highlightMode
                  ? 'bg-blue-50 border-blue-300 text-blue-900'
                  : 'bg-white border-slate-300 text-slate-700'
              }`}
            >
              {highlightMode ? 'Chain Highlight: On' : 'Chain Highlight: Off'}
            </button>
          )}
        </div>
      </div>

      {/* DAG Status Alert */}
      {!graph.analysis.isValidDag && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-sm text-red-900">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Cycle Detected in Approved Graph — Not a Valid DAG</p>
            <p className="mt-0.5">
              Cycle path: {graph.analysis.cyclePath.join(' → ')}. Topological sorting is disabled
              until the cyclic approved edge is reverted or rejected below.
            </p>
          </div>
        </div>
      )}

      {actionError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-900">
          {actionError}
        </div>
      )}

      {/* Graph Canvas + Node Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span>Blue: Foundational</span>
              <span>Green: Advanced</span>
              <span>Solid: Approved</span>
              <span>Dashed Amber: Pending</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 border border-slate-300 rounded bg-white hover:bg-slate-100 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4 text-slate-700" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 border border-slate-300 rounded bg-white hover:bg-slate-100 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4 text-slate-700" />
              </button>
              <button
                type="button"
                title="Reset zoom, pan, and node positions"
                aria-label="Reset view and positions"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                  setCustomPositions({});
                  setSelectedNodeId(null);
                }}
                className="p-1.5 border border-slate-300 rounded bg-white hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-slate-700" />
              </button>
            </div>
          </div>

          <div
            className="relative h-[480px] bg-slate-50/60 overflow-hidden select-none cursor-grab active:cursor-grabbing"
            onMouseDown={(e) => {
              if (draggingNodeId) return;
              setPanning(true);
              setPanOrigin({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            }}
            onMouseMove={(e) => {
              if (draggingNodeId) {
                const coords = clientToSvgCoords(e.clientX, e.clientY);
                setCustomPositions((prev) => ({
                  ...prev,
                  [draggingNodeId]: {
                    x: Math.max(90, Math.min(scopedData.width - 90, coords.x)),
                    y: Math.max(40, Math.min(scopedData.height - 40, coords.y)),
                  },
                }));
                return;
              }
              if (panning) {
                setPan({ x: e.clientX - panOrigin.x, y: e.clientY - panOrigin.y });
              }
            }}
            onMouseUp={() => {
              setPanning(false);
              setDraggingNodeId(null);
            }}
            onMouseLeave={() => {
              setPanning(false);
              setDraggingNodeId(null);
            }}
          >
            <svg
              ref={svgRef}
              width="100%"
              height="100%"
              viewBox={`0 0 ${scopedData.width} ${scopedData.height}`}
              className="w-full h-full"
            >
              <defs>
                <marker
                  id="arrow-approved"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#1D4ED8" />
                </marker>
                <marker
                  id="arrow-highlight"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                </marker>
                <marker
                  id="arrow-pending"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706" />
                </marker>
              </defs>

              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* Approved Edges */}
                {scopedData.approvedEdges.map((edge) => {
                  const from = scopedData.positions.get(edge.sourceId);
                  const to = scopedData.positions.get(edge.targetId);
                  if (!from || !to) return null;
                  const x1 = from.x + 88;
                  const y1 = from.y;
                  const x2 = to.x - 92;
                  const y2 = to.y;
                  const midX = (x1 + x2) / 2;
                  const activeHighlight = selectedNodeId && highlightMode;
                  const inChain = highlightedChains.edgeSet.has(edge.id);

                  return (
                    <path
                      key={edge.id}
                      d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={activeHighlight && inChain ? '#0F172A' : '#1D4ED8'}
                      strokeOpacity={activeHighlight && !inChain ? 0.2 : 1}
                      strokeWidth={activeHighlight && inChain ? 2.75 : 2}
                      markerEnd={
                        activeHighlight && inChain ? 'url(#arrow-highlight)' : 'url(#arrow-approved)'
                      }
                    />
                  );
                })}

                {/* Pending Edges */}
                {scopedData.pendingEdges.map((edge) => {
                  const from = scopedData.positions.get(edge.sourceId);
                  const to = scopedData.positions.get(edge.targetId);
                  if (!from || !to) return null;
                  const x1 = from.x + 88;
                  const y1 = from.y;
                  const x2 = to.x - 92;
                  const y2 = to.y;
                  const midX = (x1 + x2) / 2;
                  return (
                    <path
                      key={edge.id}
                      d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke="#D97706"
                      strokeOpacity={selectedNodeId && highlightMode ? 0.35 : 1}
                      strokeWidth={1.75}
                      strokeDasharray="6 4"
                      markerEnd="url(#arrow-pending)"
                    />
                  );
                })}

                {/* Nodes */}
                {scopedData.nodes.map((node) => {
                  const pos = scopedData.positions.get(node.id);
                  if (!pos) return null;
                  const style = roleColor(node.role);
                  const isSelected = selectedNodeId === node.id;
                  const isAncestor = highlightedChains.ancestors.has(node.id);
                  const isDescendant = highlightedChains.descendants.has(node.id);
                  const activeHighlight = Boolean(selectedNodeId && highlightMode);
                  const isDimmed =
                    activeHighlight && !isSelected && !isAncestor && !isDescendant;

                  const matchesSearch =
                    searchTerm.trim().length > 0 &&
                    node.name.toLowerCase().includes(searchTerm.trim().toLowerCase());

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x - 88}, ${pos.y - 30})`}
                      opacity={isDimmed ? 0.32 : 1}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setSelectedNodeId(node.id);
                        setDraggingNodeId(node.id);
                      }}
                      className="cursor-move"
                    >
                      <rect
                        width={176}
                        height={60}
                        rx={8}
                        fill={
                          matchesSearch
                            ? '#FEF3C7'
                            : isAncestor
                              ? '#DBEAFE'
                              : isDescendant
                                ? '#D1FAE5'
                                : style.fill
                        }
                        stroke={isSelected ? '#0F172A' : style.stroke}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <text x={10} y={22} fontSize={11} fontWeight={600} fill={style.text}>
                        {node.name.length > 22 ? `${node.name.slice(0, 21)}…` : node.name}
                      </text>
                      <text x={10} y={42} fontSize={10} fill="#64748B">
                        {node.role} · in:{node.inDegree} out:{node.outDegree}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        </div>

        {/* Right Column: Selected Node & Graph Analysis */}
        <div className="lg:col-span-4 space-y-6">
          {inspectorNode && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-mono text-slate-500">
                  {inspectorNode.id} · {inspectorNode.role}
                </p>
                {selectedNodeId && (
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                  >
                    Clear focus
                  </button>
                )}
              </div>
              <h2 className="text-base font-bold text-slate-900">{inspectorNode.name}</h2>
              <p className="text-xs text-slate-600 leading-relaxed">{inspectorNode.description}</p>
              <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">In-degree: </span>
                  <span className="font-mono tabular-nums font-semibold">
                    {inspectorNode.inDegree}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Out-degree: </span>
                  <span className="font-mono tabular-nums font-semibold">
                    {inspectorNode.outDegree}
                  </span>
                </div>
              </div>
              {selectedNodeId && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                  <p className="font-medium text-blue-800">
                    Upstream Prerequisites ({highlightedChains.ancestors.size}):{' '}
                    <span className="font-normal text-slate-600">
                      {Array.from(highlightedChains.ancestors)
                        .map((id) => nodeMap.get(id)?.name || id)
                        .join(', ') || 'None'}
                    </span>
                  </p>
                  <p className="font-medium text-emerald-800">
                    Downstream Dependents ({highlightedChains.descendants.size}):{' '}
                    <span className="font-normal text-slate-600">
                      {Array.from(highlightedChains.descendants)
                        .map((id) => nodeMap.get(id)?.name || id)
                        .join(', ') || 'None'}
                    </span>
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Graph Analysis</h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Nodes</span>
                <span className="font-mono tabular-nums font-medium">{graph.analysis.totalNodes}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Approved Prerequisite Edges</span>
                <span className="font-mono tabular-nums font-medium">
                  {graph.analysis.totalApprovedEdges}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Pending Review Edges</span>
                <span className="font-mono tabular-nums font-medium text-amber-700">
                  {graph.analysis.totalPendingEdges}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">DAG Validation</span>
                <span
                  className={`font-medium ${
                    graph.analysis.isValidDag ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {graph.analysis.isValidDag ? 'Valid DAG (Acyclic)' : 'Cycle Detected'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Isolated Nodes</span>
                <span className="font-mono tabular-nums font-medium">
                  {graph.analysis.isolatedNodes.length}
                </span>
              </div>
            </div>

            {graph.analysis.isValidDag && (
              <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
                <p className="font-medium text-slate-700">Topological Order</p>
                <ol className="list-decimal list-inside space-y-0.5 text-slate-600 max-h-44 overflow-y-auto">
                  {graph.analysis.topologicalOrder.map((s) => (
                    <li key={s.id}>{s.name}</li>
                  ))}
                </ol>
              </div>
            )}

            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
              {graph.analysis.methodologyNote}
            </p>
          </div>
        </div>
      </div>

      {/* Human Review Table for Pending & Approved Edges */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Prerequisite Edge Governance (Approved vs. Proposed Review)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Only approved relationships constrain topological learning paths. Pending proposals remain isolated until approved by a Professor or Administrator.
            </p>
          </div>
          {!canGovernEdges && (
            <span className="text-xs font-medium text-amber-800">
              Read-only view (Professor or Admin role required to modify edges)
            </span>
          )}
        </div>

        {canGovernEdges && (
          <form onSubmit={handlePropose} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label className="block text-xs text-slate-600 mb-1">Prerequisite Skill</label>
              <select
                required
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select prerequisite…</option>
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs text-slate-600 mb-1">Dependent Skill</label>
              <select
                required
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select dependent…</option>
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs text-slate-600 mb-1">Supporting Evidence</label>
              <input
                type="text"
                required
                value={newEvidence}
                onChange={(e) => setNewEvidence(e.target.value)}
                placeholder="Curriculum or operational evidence…"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Propose Edge
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Prerequisite → Dependent</th>
                <th className="py-2.5 px-4 font-medium">Evidence &amp; Source</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                {canGovernEdges && (
                  <th className="py-2.5 pl-4 font-medium text-right">Review Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...graph.pendingEdges, ...graph.approvedEdges, ...graph.rejectedEdges].map(
                (edge) => {
                  const srcName = nodeMap.get(edge.sourceId)?.name || edge.sourceId;
                  const dstName = nodeMap.get(edge.targetId)?.name || edge.targetId;
                  return (
                    <tr key={edge.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900">
                        {srcName} <span className="text-slate-400">→</span> {dstName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <p>{edge.evidence}</p>
                        <p className="text-slate-400 mt-0.5">{edge.sourceDataset}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        {edge.status === 'approved' && (
                          <span className="text-emerald-700">Approved</span>
                        )}
                        {edge.status === 'pending' && (
                          <span className="text-amber-700">Pending Review</span>
                        )}
                        {edge.status === 'rejected' && (
                          <span className="text-red-700">Rejected</span>
                        )}
                      </td>
                      {canGovernEdges && (
                        <td className="py-3 pl-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {edge.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(edge.id, 'approved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> Approve
                              </button>
                            )}
                            {edge.status !== 'pending' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(edge.id, 'pending')}
                                className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Set Pending
                              </button>
                            )}
                            {edge.status !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(edge.id, 'rejected')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-red-200 text-red-700 rounded hover:bg-red-50 cursor-pointer"
                              >
                                <X className="w-3 h-3" /> Reject
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                },
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
