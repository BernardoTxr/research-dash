import { useEffect, useRef, useState } from "react";
import type { Paper, PaperComment } from "../types";
import { api } from "../api";
import { CommentEditor } from "./CommentEditor";
import { Markdown } from "./Markdown";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

interface PaperCardProps {
  paper: Paper;
  selected: boolean;
  onClearSelection: () => void;
  onCommentsChange: (comments: PaperComment[]) => void;
}

export function PaperCard({ paper, selected, onClearSelection, onCommentsChange }: PaperCardProps) {
  const [manuallyExpanded, setManuallyExpanded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const expanded = selected || manuallyExpanded;

  useEffect(() => {
    if (selected) {
      cardRef.current?.scrollIntoView({ block: "start" });
      titleRef.current?.focus({ preventScroll: true });
    }
  }, [selected]);

  function toggleDetails() {
    setManuallyExpanded(!expanded);
    if (selected) onClearSelection();
  }

  async function addComment(bodyMd: string) {
    const comment = await api.createComment(paper.id, bodyMd);
    onCommentsChange([...paper.comments, comment]);
    setAdding(false);
  }

  async function updateComment(commentId: string, bodyMd: string) {
    const updated = await api.updateComment(commentId, bodyMd);
    onCommentsChange(
      paper.comments.map((comment) => (comment.id === commentId ? updated : comment)),
    );
    setEditingId(null);
  }

  async function deleteComment(commentId: string) {
    if (!window.confirm("Delete this paper comment? This cannot be undone.")) return;
    setError(null);
    try {
      await api.deleteComment(commentId);
      onCommentsChange(paper.comments.filter((comment) => comment.id !== commentId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the comment.");
    }
  }

  return (
    <article className="paper-card" ref={cardRef}>
      <div className="paper-heading">
        <div>
          <div className="paper-kicker">
            <span>{paper.role}</span>
            {paper.year ? <span>{paper.year}</span> : null}
            {paper.venue ? <span>{paper.venue}</span> : null}
          </div>
          <h3 ref={titleRef} tabIndex={selected ? -1 : undefined}>{paper.title}</h3>
          <p className="paper-authors">{paper.authors.join(", ")}</p>
        </div>
        {paper.pdfUrl ? (
          <a className="pdf-link" href={paper.pdfUrl} target="_blank" rel="noreferrer">
            Open PDF <span aria-hidden="true">↗</span>
          </a>
        ) : paper.canonicalUrl ? (
          <a className="pdf-link" href={paper.canonicalUrl} target="_blank" rel="noreferrer">
            Open paper <span aria-hidden="true">↗</span>
          </a>
        ) : null}
      </div>

      <div className="paper-glance">
        <p className="section-label">Why it matters here</p>
        <Markdown compact>{paper.importanceMd}</Markdown>
        <p className="section-label">Research question</p>
        <Markdown compact>{paper.researchQuestionMd}</Markdown>
      </div>

      <button
        type="button"
        className="details-toggle"
        aria-expanded={expanded}
        onClick={toggleDetails}
      >
        {expanded ? "Hide paper details" : "Read paper details"}
        <span aria-hidden="true">{expanded ? "↑" : "↓"}</span>
      </button>

      {expanded ? (
        <div className="paper-details">
          <div className="summary-grid">
            <section>
              <h4>Contribution</h4>
              <Markdown compact>{paper.contributionMd}</Markdown>
            </section>
            <section>
              <h4>Method</h4>
              <Markdown compact>{paper.methodMd}</Markdown>
            </section>
            <section>
              <h4>Evidence</h4>
              <Markdown compact>{paper.evidenceMd}</Markdown>
            </section>
            <section>
              <h4>Limitations</h4>
              <Markdown compact>{paper.limitationsMd}</Markdown>
            </section>
          </div>

          <details className="bibtex-block">
            <summary>BibTeX</summary>
            <pre>{paper.bibtex}</pre>
          </details>

          <section className="comments-section">
            <div className="comments-heading">
              <div>
                <p className="section-label">Your comments</p>
                <h4>
                  {paper.comments.length === 0
                    ? "No notes yet"
                    : `${paper.comments.length} ${paper.comments.length === 1 ? "note" : "notes"}`}
                </h4>
              </div>
              {!adding ? (
                <button type="button" className="button button-outline" onClick={() => setAdding(true)}>
                  Add comment
                </button>
              ) : null}
            </div>

            <div className="comment-list">
              {paper.comments.map((comment) =>
                editingId === comment.id ? (
                  <CommentEditor
                    key={comment.id}
                    initialValue={comment.bodyMd}
                    submitLabel="Save changes"
                    onCancel={() => setEditingId(null)}
                    onSubmit={(bodyMd) => updateComment(comment.id, bodyMd)}
                  />
                ) : (
                  <article className="comment" key={comment.id}>
                    <Markdown>{comment.bodyMd}</Markdown>
                    <footer>
                      <time dateTime={comment.updatedAt}>{formatDate(comment.updatedAt)}</time>
                      <div>
                        <button type="button" onClick={() => setEditingId(comment.id)}>
                          Edit
                        </button>
                        <button type="button" onClick={() => deleteComment(comment.id)}>
                          Delete
                        </button>
                      </div>
                    </footer>
                  </article>
                ),
              )}
            </div>

            {adding ? (
              <CommentEditor
                submitLabel="Save comment"
                onCancel={() => setAdding(false)}
                onSubmit={addComment}
              />
            ) : null}
            {error ? <p className="form-error">{error}</p> : null}
          </section>
        </div>
      ) : null}
    </article>
  );
}
