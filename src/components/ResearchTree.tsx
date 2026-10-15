import { Link } from "react-router-dom";
import type { TreeNode } from "../types";

interface ResearchTreeProps {
  nodes: TreeNode[];
  expanded: Set<string>;
  forceExpanded?: boolean;
  onToggle: (id: string) => void;
  level?: number;
}

export function ResearchTree({
  nodes,
  expanded,
  forceExpanded = false,
  onToggle,
  level = 0,
}: ResearchTreeProps) {
  return (
    <ul className={`research-tree ${level === 0 ? "research-tree-root" : ""}`}>
      {nodes.map((node) => {
        const hasChildren = node.children.length > 0;
        const isExpanded = forceExpanded || expanded.has(node.id);
        return (
          <li key={node.id} className="tree-item">
            <div className="tree-row" style={{ "--tree-level": level } as React.CSSProperties}>
              {hasChildren ? (
                <button
                  type="button"
                  className="disclosure"
                  aria-label={`${isExpanded ? "Collapse" : "Expand"} ${node.title}`}
                  aria-expanded={isExpanded}
                  onClick={() => onToggle(node.id)}
                >
                  <span aria-hidden="true">{isExpanded ? "⌄" : "›"}</span>
                </button>
              ) : (
                <span className="disclosure-spacer" aria-hidden="true" />
              )}
              <div className="tree-label">
                <Link to={`/nodes/${node.id}`} className="tree-title">
                  {node.title}
                </Link>
                {level === 0 && node.summary ? <p>{node.summary}</p> : null}
              </div>
              <span className="node-kind">{node.type}</span>
            </div>
            {hasChildren && isExpanded ? (
              <ResearchTree
                nodes={node.children}
                expanded={expanded}
                forceExpanded={forceExpanded}
                onToggle={onToggle}
                level={level + 1}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
