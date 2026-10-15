import type { ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <header className="site-header">
        <Link to="/" className="wordmark" aria-label="Research Atlas home">
          <span className="wordmark-mark" aria-hidden="true">
            <svg viewBox="0 0 32 28" role="presentation">
              <path d="M4 14h7.5M11.5 14c4 0 3.5-8 8-8H27M11.5 14H27M11.5 14c4 0 3.5 8 8 8H27" />
              <circle cx="4" cy="14" r="2" />
              <circle cx="27" cy="6" r="2" />
              <circle cx="27" cy="14" r="2" />
              <circle cx="27" cy="22" r="2" />
            </svg>
          </span>
          <span>Research Atlas</span>
        </Link>
        <div className="header-actions">
          <nav className="site-nav" aria-label="Primary navigation">
            <NavLink to="/" end>
              Index
            </NavLink>
            <NavLink to="/map">Atlas map</NavLink>
          </nav>
          <div className="local-status">
            <span className="status-dot" aria-hidden="true" />
            Local workspace
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
