import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { Markdown } from "../components/Markdown";
import { PaperCard } from "../components/PaperCard";
import type { NodeDetail, PaperComment } from "../types";

type Tab = "primer" | "map" | "library";

export function NodePage() {
  const { nodeId } = useParams<{ nodeId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get("view");
  const tab: Tab = view === "map" || view === "library" ? view : "primer";
  const selectedPaperId = tab === "library" ? searchParams.get("paper") : null;
  const [node, setNode] = useState<NodeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!nodeId) return;
    let active = true;
    setNode(null);
    setLoading(true);
    setError(null);
    api
      .node(nodeId)
      .then((loadedNode) => {
        if (active) setNode(loadedNode);
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load the node.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [nodeId]);

  function changeTab(nextTab: Tab) {
    if (nextTab === tab) return;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("paper");
    if (nextTab === "primer") {
      nextParams.delete("view");
    } else {
      nextParams.set("view", nextTab);
    }
    setSearchParams(nextParams);
  }

  function clearPaperSelection() {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("paper");
    setSearchParams(nextParams, { replace: true });
  }

  function updateComments(paperId: string, comments: PaperComment[]) {
    setNode((current) =>
      current
        ? {
            ...current,
            papers: current.papers.map((paper) =>
              paper.id === paperId ? { ...paper, comments } : paper,
            ),
          }
        : current,
    );
  }

  if (loading || (node && node.id !== nodeId)) {
    return (
      <main className="node-page page-width">
        <div className="loading-line">Opening this direction…</div>
      </main>
    );
  }

  if (error || !node) {
    return (
      <main className="node-page page-width">
        <div className="error-panel">{error ?? "Research node not found."}</div>
        <Link to="/" className="back-link">
          Return to the research map
        </Link>
      </main>
    );
  }

  return (
    <main className="node-page page-width">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Research map</Link>
        {node.parent ? (
          <>
            <span aria-hidden="true">/</span>
            <Link to={`/nodes/${node.parent.id}`}>{node.parent.title}</Link>
          </>
        ) : null}
        <span aria-hidden="true">/</span>
        <span aria-current="page">{node.title}</span>
      </nav>

      <header className="node-header">
        <div>
          <p className="eyebrow">{node.type}</p>
          <h1>{node.title}</h1>
          <p>{node.summary}</p>
        </div>
        <div className="node-meta">
          <span>{node.children.length} directions</span>
          <span>{node.papers.length} papers</span>
        </div>
      </header>

      <nav className="node-tabs" aria-label="Research node views">
        {(["primer", "map", "library"] as Tab[]).map((item) => (
          <button
            type="button"
            key={item}
            className={tab === item ? "active" : ""}
            aria-current={tab === item ? "page" : undefined}
            onClick={() => changeTab(item)}
          >
            {item[0]?.toUpperCase() + item.slice(1)}
            {item === "library" && node.papers.length > 0 ? (
              <span className="tab-count">{node.papers.length}</span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="node-content">
        {tab === "primer" ? (
          <article className="primer-view">
            {node.primerMd ? (
              <Markdown>{node.primerMd}</Markdown>
            ) : (
              <div className="empty-state compact">
                <h3>This direction has no Primer yet.</h3>
                <p>Ask Codex to orient you within this node.</p>
              </div>
            )}
            {node.primerGeneratedAt ? (
              <p className="generated-note">
                Agent-generated view · {new Date(node.primerGeneratedAt).toLocaleDateString()}
              </p>
            ) : null}
          </article>
        ) : null}

        {tab === "map" ? (
          <section className="local-map">
            {node.parent ? (
              <div className="map-parent">
                <p className="section-label">Part of</p>
                <Link to={`/nodes/${node.parent.id}`}>{node.parent.title}</Link>
              </div>
            ) : null}
            <div className="current-node-card">
              <span>{node.type}</span>
              <h2>{node.title}</h2>
              <p>{node.summary}</p>
            </div>
            <div className="map-children">
              <p className="section-label">Immediate directions</p>
              {node.children.length > 0 ? (
                <div className="direction-list">
                  {node.children.map((child, index) => (
                    <Link to={`/nodes/${child.id}`} className="direction-card" key={child.id}>
                      <span className="direction-number">{String(index + 1).padStart(2, "0")}</span>
                      <div>
                        <h3>{child.title}</h3>
                        <p>{child.summary}</p>
                      </div>
                      <span className="direction-arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="empty-state compact">
                  <h3>No deeper directions yet.</h3>
                  <p>Ask Codex to explore this node one level further.</p>
                </div>
              )}
            </div>
            {node.related.length > 0 ? (
              <div className="related-nodes">
                <p className="section-label">Related directions</p>
                {node.related.map((related) => (
                  <Link to={`/nodes/${related.id}`} key={related.id}>
                    <strong>{related.title}</strong>
                    <span>{related.reason}</span>
                  </Link>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {tab === "library" ? (
          <section className="library-view">
            <div className="library-intro">
              <div>
                <p className="eyebrow">Contextual library</p>
                <h2>Papers that orient this direction</h2>
              </div>
              <div className="library-actions">
                <p>Each paper is included for a stated role, not only a keyword match.</p>
                {node.papers.length > 0 ? (
                  <a href={`/api/nodes/${encodeURIComponent(node.id)}/bibtex`} download>
                    Export BibTeX <span aria-hidden="true">↓</span>
                  </a>
                ) : null}
              </div>
            </div>
            {selectedPaperId && !node.papers.some((paper) => paper.id === selectedPaperId) ? (
              <p className="error-panel" role="status">This paper is no longer in this Library.</p>
            ) : null}
            {node.papers.length > 0 ? (
              <div className="paper-list">
                {node.papers.map((paper) => (
                  <PaperCard
                    paper={paper}
                    key={paper.id}
                    selected={paper.id === selectedPaperId}
                    onClearSelection={clearPaperSelection}
                    onCommentsChange={(comments) => updateComments(paper.id, comments)}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <h3>No papers have been placed here yet.</h3>
                <p>Ask Codex to build a small, representative Library for this direction.</p>
              </div>
            )}
          </section>
        ) : null}
      </div>
    </main>
  );
}
