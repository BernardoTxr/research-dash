import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { PaperLookup } from "../components/PaperLookup";
import type { TreeNode } from "../types";

interface TreeEdge {
  source: string;
  target: string;
}

interface DrawnEdge extends TreeEdge {
  path: string;
}

function collectEdges(nodes: TreeNode[]): TreeEdge[] {
  return nodes.flatMap((node) => [
    ...node.children.map((child) => ({ source: node.id, target: child.id })),
    ...collectEdges(node.children),
  ]);
}

function countNodes(nodes: TreeNode[]): number {
  return nodes.reduce((total, node) => total + 1 + countNodes(node.children), 0);
}

function AtlasBranch({ node, depth = 0 }: { node: TreeNode; depth?: number }) {
  return (
    <div className="atlas-branch">
      <Link
        to={`/nodes/${node.id}`}
        className={`atlas-node atlas-node-depth-${Math.min(depth, 2)}${node.children.length > 0 ? " atlas-node-has-children" : ""}`}
        data-atlas-node={node.id}
      >
        <span className="atlas-node-kind">{node.type}</span>
        <span className="atlas-node-title">{node.title}</span>
      </Link>
      {node.children.length > 0 ? (
        <div className="atlas-children">
          {node.children.map((child) => (
            <AtlasBranch node={child} depth={depth + 1} key={child.id} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function AtlasPage() {
  const [params] = useSearchParams();
  return params.get("view") === "papers" ? <PaperLookup /> : <AtlasMap />;
}

function AtlasMap() {
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawnEdges, setDrawnEdges] = useState<DrawnEdge[]>([]);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const layoutRef = useRef<HTMLElement>(null);

  useEffect(() => {
    api
      .tree()
      .then(setTree)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load the atlas."))
      .finally(() => setLoading(false));
  }, []);

  const edges = useMemo(() => collectEdges(tree), [tree]);
  const nodeCount = useMemo(() => countNodes(tree), [tree]);

  useLayoutEffect(() => {
    const layout = layoutRef.current;
    if (!layout || tree.length === 0) return;

    let active = true;
    let frame = 0;

    const draw = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (!active) return;
        const layoutRect = layout.getBoundingClientRect();
        const elements = new Map<string, HTMLElement>();
        layout.querySelectorAll<HTMLElement>("[data-atlas-node]").forEach((element) => {
          const id = element.dataset.atlasNode;
          if (id) elements.set(id, element);
        });

        const nextEdges = edges.flatMap((edge): DrawnEdge[] => {
          const source = elements.get(edge.source)?.getBoundingClientRect();
          const target = elements.get(edge.target)?.getBoundingClientRect();
          if (!source || !target) return [];

          const startX = source.right - layoutRect.left;
          const startY = source.top + source.height / 2 - layoutRect.top;
          const endX = target.left - layoutRect.left;
          const endY = target.top + target.height / 2 - layoutRect.top;
          const bend = Math.max(26, (endX - startX) * 0.48);
          return [
            {
              ...edge,
              path: `M ${startX} ${startY} C ${startX + bend} ${startY}, ${endX - bend} ${endY}, ${endX} ${endY}`,
            },
          ];
        });

        setCanvasSize({ width: layout.scrollWidth, height: layout.scrollHeight });
        setDrawnEdges(nextEdges);
      });
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(layout);
    void document.fonts?.ready.then(draw);

    return () => {
      active = false;
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [edges, tree]);

  return (
    <main className="atlas-page">
      <header className="atlas-page-header">
        <div>
          <p className="eyebrow">Entire atlas</p>
          <h1>Every direction, one view.</h1>
        </div>
        <div className="map-actions">
          {!loading && !error ? <span>{nodeCount} nodes</span> : null}
          <Link to="/map?view=papers" className="full-map-link">Find a paper</Link>
        </div>
      </header>

      {loading ? <div className="loading-line">Drawing the atlas…</div> : null}
      {error ? <div className="error-panel">{error}</div> : null}
      {!loading && !error ? (
        <div className="atlas-viewport">
          <nav className="atlas-layout" ref={layoutRef} aria-label="Complete research atlas">
            <svg
              className="atlas-connectors"
              width={canvasSize.width}
              height={canvasSize.height}
              viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
              aria-hidden="true"
            >
              {drawnEdges.map((edge) => (
                <path d={edge.path} key={`${edge.source}-${edge.target}`} />
              ))}
            </svg>
            <div className="atlas-forest">
              {tree.map((node) => (
                <AtlasBranch node={node} key={node.id} />
              ))}
            </div>
          </nav>
        </div>
      ) : null}
    </main>
  );
}
