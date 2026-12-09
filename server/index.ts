import express, { type NextFunction, type Request, type Response } from "express";
import { resolve } from "node:path";
import { ResearchRepository, databasePath } from "./database.js";

const app = express();
const repository = new ResearchRepository(databasePath());
const port = Number(process.env.PORT ?? 3000);

app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/tree", (_request, response) => {
  response.json(repository.getTree());
});

app.get("/api/export/bibtex", (_request, response) => {
  response
    .type("application/x-bibtex")
    .attachment("research-atlas.bib")
    .send(repository.exportBibtex());
});

app.get("/api/nodes/:id/bibtex", (request, response) => {
  const bibtex = repository.getNodeBibtex(request.params.id);
  if (bibtex === null) {
    response.status(404).json({ error: "Research node not found" });
    return;
  }
  response
    .type("application/x-bibtex")
    .attachment(`${request.params.id}.bib`)
    .send(bibtex);
});

app.get("/api/nodes/:id", (request, response) => {
  const node = repository.getNode(request.params.id);
  if (!node) {
    response.status(404).json({ error: "Research node not found" });
    return;
  }
  response.json(node);
});

app.get("/api/papers", (_request, response) => {
  response.json(repository.getPaperLookup());
});

app.post("/api/papers/:paperId/comments", (request, response) => {
  const bodyMd = request.body?.bodyMd;
  if (typeof bodyMd !== "string") {
    response.status(400).json({ error: "bodyMd must be a string" });
    return;
  }
  const comment = repository.createComment(request.params.paperId, bodyMd);
  response.status(201).json(comment);
});

app.put("/api/comments/:id", (request, response) => {
  const bodyMd = request.body?.bodyMd;
  if (typeof bodyMd !== "string") {
    response.status(400).json({ error: "bodyMd must be a string" });
    return;
  }
  const comment = repository.updateComment(request.params.id, bodyMd);
  if (!comment) {
    response.status(404).json({ error: "Comment not found" });
    return;
  }
  response.json(comment);
});

app.delete("/api/comments/:id", (request, response) => {
  if (!repository.deleteComment(request.params.id)) {
    response.status(404).json({ error: "Comment not found" });
    return;
  }
  response.status(204).end();
});

app.use("/api", (_request, response) => {
  response.status(404).json({ error: "API route not found" });
});

const clientDirectory = resolve(process.cwd(), "dist");
app.use(express.static(clientDirectory, { index: false }));
app.get("/{*path}", (_request, response) => {
  response.sendFile(resolve(clientDirectory, "index.html"));
});

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  const message = error instanceof Error ? error.message : "Unexpected error";
  const status = message === "Paper not found" ? 404 : 400;
  response.status(status).json({ error: message });
});

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`Research Atlas is available at http://localhost:${port}`);
});

function shutdown(): void {
  server.close(() => {
    repository.close();
    process.exit(0);
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
