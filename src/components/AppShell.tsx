import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <header className="site-header">
        <Link to="/" className="wordmark" aria-label="Research Atlas home">
          <span className="wordmark-mark" aria-hidden="true">
            R
          </span>
          <span>Research Atlas</span>
        </Link>
        <div className="local-status">
          <span className="status-dot" aria-hidden="true" />
          Local workspace
        </div>
      </header>
      {children}
    </div>
  );
}
