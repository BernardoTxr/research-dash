import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { ResearchTree } from "../components/ResearchTree";
import type { TreeNode } from "../types";

const STORAGE_KEY = "research-atlas:expanded-nodes";

function readExpanded(): Set<string> {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value ? new Set(JSON.parse(value) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function filterTree(nodes: TreeNode[], query: string): TreeNode[] {
  if (!query.trim()) return nodes;
  const needle = query.toLocaleLowerCase();
  return nodes.flatMap((node) => {
    const children = filterTree(node.children, query);
    const ownMatch = [node.title, node.summary, ...node.aliases].some((value) =>
      value.toLocaleLowerCase().includes(needle),
    );
    return ownMatch || children.length ? [{ ...node, children }] : [];
  });
}

export function HomePage() {
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(readExpanded);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .tree()
      .then((nodes) => {
        setTree(nodes);
        setExpanded((current) => {
          if (current.size > 0) return current;
          return new Set(nodes.map((node) => node.id));
        });
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load the map."))
      .finally(() => setLoading(false));
  }, []);

  const visibleTree = useMemo(() => filterTree(tree, query), [tree, query]);

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
      return next;
    });
  }

  return (
    <main className="home-page page-width">
      <section className="home-intro">
        <p className="eyebrow">Your research</p>
        <div className="home-title-row">
          <div>
            <h1>A map for thinking in directions.</h1>
            <p>
              Open an area, understand its shape, and let each question lead to one deliberate
              branch.
            </p>
          </div>
          <label className="tree-search">
            <span className="sr-only">Search research nodes</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a direction"
            />
          </label>
        </div>
      </section>

      <section className="map-surface" aria-labelledby="map-title">
        <div className="map-heading">
          <h2 id="map-title">Research map</h2>
          <p>Expand a branch, or select its title to enter.</p>
        </div>

        {loading ? <div className="loading-line">Opening the atlas…</div> : null}
        {error ? <div className="error-panel">{error}</div> : null}
        {!loading && !error && visibleTree.length > 0 ? (
          <ResearchTree
            nodes={visibleTree}
            expanded={expanded}
            forceExpanded={Boolean(query.trim())}
            onToggle={toggle}
          />
        ) : null}
        {!loading && !error && tree.length === 0 ? (
          <div className="empty-state">
            <h3>Your atlas is ready for its first direction.</h3>
            <p>Ask Codex: “Start a research direction on …”</p>
          </div>
        ) : null}
        {!loading && !error && tree.length > 0 && visibleTree.length === 0 ? (
          <div className="empty-state compact">
            <h3>No matching direction</h3>
            <p>Try a title or an alias used in the literature.</p>
          </div>
        ) : null}
      </section>

      <footer className="home-footer">
        <p>
          The map is maintained through Codex. This interface changes only your paper comments.
        </p>
      </footer>
    </main>
  );
}
