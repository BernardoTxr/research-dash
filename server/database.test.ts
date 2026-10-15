import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ResearchRepository } from "./database.js";

function withRepository(run: (repository: ResearchRepository) => void): void {
  const directory = mkdtempSync(join(tmpdir(), "research-atlas-"));
  const repository = new ResearchRepository(join(directory, "test.sqlite"));
  try {
    run(repository);
  } finally {
    repository.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

test("seeds the requested research tree and representative library", () => {
  withRepository((repository) => {
    const tree = repository.getTree();
    assert.equal(tree.length, 1);
    assert.equal(tree[0]?.title, "Irregular Multivariate Time Series");
    assert.equal(tree[0]?.children.length, 4);

    const detail = repository.getNode("irregular-multivariate-time-series");
    assert.ok(detail);
    assert.equal(detail.papers.length, 3);
    assert.ok(detail.papers.every((paper) => paper.pdfUrl?.startsWith("https://")));
    assert.match(repository.getNodeBibtex(detail.id) ?? "", /rubanova2019latent/);
    assert.match(repository.exportBibtex(), /kidger2020neural/);
  });
});

test("creates, updates, and deletes independent paper comments", () => {
  withRepository((repository) => {
    const created = repository.createComment(
      "rubanova-2019-latent-ode",
      "A note with $z'(t)=f_\\theta(z(t),t)$.",
    );
    assert.match(created.bodyMd, /f_\\theta/);

    const second = repository.createComment(
      "rubanova-2019-latent-ode",
      "A second independent note.",
    );
    assert.equal(repository.getPaperComments(created.paperId).length, 2);

    const updated = repository.updateComment(created.id, "Updated note.");
    assert.equal(updated?.bodyMd, "Updated note.");
    assert.equal(repository.deleteComment(second.id), true);
    assert.equal(repository.getPaperComments(created.paperId).length, 1);
  });
});

test("applies an idempotent Codex research bundle", () => {
  withRepository((repository) => {
    const bundle = {
      nodes: [
        {
          id: "event-based-methods",
          title: "Event-based methods",
          type: "method" as const,
          parentId: "irregular-multivariate-time-series",
          summary: "Represent observations as events.",
          position: 4,
        },
      ],
    };
    repository.applyBundle(bundle);
    repository.applyBundle({
      nodes: [{ ...bundle.nodes[0], summary: "Updated event representation." }],
    });

    const detail = repository.getNode("event-based-methods");
    assert.equal(detail?.summary, "Updated event representation.");
    assert.equal(repository.getTree()[0]?.children.length, 5);
  });
});
