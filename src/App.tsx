import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { HomePage } from "./pages/HomePage";

const NodePage = lazy(() =>
  import("./pages/NodePage").then((module) => ({ default: module.NodePage })),
);
const AtlasPage = lazy(() =>
  import("./pages/AtlasPage").then((module) => ({ default: module.AtlasPage })),
);

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Suspense fallback={<main className="node-page page-width"><div className="loading-line">Opening the atlas…</div></main>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/map" element={<AtlasPage />} />
            <Route path="/nodes/:nodeId" element={<NodePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell>
    </BrowserRouter>
  );
}
