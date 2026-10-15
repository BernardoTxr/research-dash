import { useState } from "react";
import { Markdown } from "./Markdown";

interface CommentEditorProps {
  initialValue?: string;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (bodyMd: string) => Promise<void>;
}

export function CommentEditor({
  initialValue = "",
  submitLabel,
  onCancel,
  onSubmit,
}: CommentEditorProps) {
  const [body, setBody] = useState(initialValue);
  const [mode, setMode] = useState<"write" | "preview">("write");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!body.trim()) {
      setError("Write a comment before saving.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(body);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the comment.");
      setSaving(false);
    }
  }

  return (
    <div className="comment-editor">
      <div className="editor-tabs" role="tablist" aria-label="Comment editor mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "write"}
          className={mode === "write" ? "active" : ""}
          onClick={() => setMode("write")}
        >
          Write
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "preview"}
          className={mode === "preview" ? "active" : ""}
          onClick={() => setMode("preview")}
        >
          Preview
        </button>
        <span>Markdown + LaTeX</span>
      </div>
      {mode === "write" ? (
        <textarea
          autoFocus
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={"Write a research note…\n\nInline math: $z(t)$\nDisplay math: $$z'(t)=f_\\theta(z(t),t)$$"}
          aria-label="Paper comment"
        />
      ) : (
        <div className="comment-preview">
          {body.trim() ? (
            <Markdown>{body}</Markdown>
          ) : (
            <p className="muted">Nothing to preview yet.</p>
          )}
        </div>
      )}
      {error ? <p className="form-error">{error}</p> : null}
      <div className="editor-actions">
        <button type="button" className="button button-quiet" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="button button-primary" onClick={submit} disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>
    </div>
  );
}
