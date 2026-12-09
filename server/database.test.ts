import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ResearchRepository } from "./database.js";

function withRepository(run: (repository: ResearchRepository) => void, seed = true): void {
  const directory = mkdtempSync(join(tmpdir(), "research-atlas-"));
  const repository = new ResearchRepository(join(directory, "test.sqlite"), seed);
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
    assert.deepEqual(
      tree[0]?.children.map((node) => node.id),
      [
        "discrete-time-methods",
        "interpolation-reconstruction-methods",
        "attention-set-event-methods",
        "continuous-time-methods",
        "state-space-methods",
        "graph-based-methods",
      ],
    );

    const detail = repository.getNode("irregular-multivariate-time-series");
    assert.ok(detail);
    const paperIds = new Set(detail.papers.map((paper) => paper.id));
    for (const id of [
      "shukla-2020-survey-irregular",
      "rubanova-2019-latent-ode",
      "kidger-2020-neural-cde",
      "che-2018-gru-d",
      "yalavarthi-2024-grafiti",
    ]) {
      assert.ok(paperIds.has(id), `Missing representative seed paper: ${id}`);
    }
    assert.equal(paperIds.size, detail.papers.length);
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
    const originalChildren = repository.getTree()[0]!.children.map((node) => node.id);
    const comment = repository.createComment(
      "rubanova-2019-latent-ode",
      "Keep this researcher-authored note: $z'(t)=f_\\theta(z(t),t)$.",
    );
    const bundle = {
      nodes: [
        {
          id: "event-based-methods",
          title: "Event-based methods",
          type: "method" as const,
          parentId: "irregular-multivariate-time-series",
          summary: "Represent observations as events.",
          position: originalChildren.length,
        },
      ],
    };
    repository.applyBundle(bundle);
    const firstImport = repository.exportData();
    repository.applyBundle(bundle);
    assert.deepEqual(repository.exportData(), firstImport);
    repository.applyBundle({
      nodes: [{ ...bundle.nodes[0], summary: "Updated event representation." }],
    });

    const detail = repository.getNode("event-based-methods");
    assert.equal(detail?.summary, "Updated event representation.");
    assert.equal(detail?.title, "Event-based methods");
    assert.equal(detail?.parentId, "irregular-multivariate-time-series");
    assert.deepEqual(
      repository.getTree()[0]?.children.map((node) => node.id),
      [...originalChildren, "event-based-methods"],
    );
    assert.deepEqual(repository.getPaperComments(comment.paperId), [comment]);
  });
});

test("does not reseed an existing researcher's database", () => {
  const directory = mkdtempSync(join(tmpdir(), "research-atlas-restart-"));
  const path = join(directory, "test.sqlite");
  const repository = new ResearchRepository(path);
  try {
    repository.applyBundle({
      nodes: [{
        id: "irregular-multivariate-time-series",
        title: "My irregular time-series research",
        type: "field",
        summary: "A researcher-customized scope.",
      }],
    });
    const comment = repository.createComment(
      "rubanova-2019-latent-ode",
      "This note must survive initialization.",
    );
    const beforeRestart = repository.exportData();
    repository.close();

    const reopened = new ResearchRepository(path);
    try {
      assert.deepEqual(reopened.exportData(), beforeRestart);
      assert.deepEqual(reopened.getPaperComments(comment.paperId), [comment]);
    } finally {
      reopened.close();
    }
  } finally {
    // close() is safe to repeat after the restart check.
    if (repository.db.isOpen) repository.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("lists each paper once with every linked direction and no notes or summaries", () => {
  withRepository((repository) => {
    repository.applyBundle({
      nodes: [
        { id: "zeta", title: "Zeta methods", type: "method" },
        { id: "alpha", title: "Alpha methods", type: "method" },
      ],
      papers: [
        { id: "unassociated", title: "Zeta study" },
        {
          id: "shared",
          title: "Alpha study",
          authors: ["Researcher One", "Researcher Two"],
          year: 2020,
          venue: "Journal",
          canonicalUrl: "https://example.com/paper",
          pdfUrl: "https://example.com/paper.pdf",
          abstract: "An abstract for the detailed Library entry.",
        },
      ],
      nodePapers: [
        { nodeId: "zeta", paperId: "shared", importanceMd: "A comparison." },
        { nodeId: "alpha", paperId: "shared", importanceMd: "An entry point." },
      ],
    });
    repository.createComment("shared", "A note for the detailed Library entry.");

    assert.deepEqual(repository.getPaperLookup(), [
      {
        id: "shared",
        title: "Alpha study",
        authors: ["Researcher One", "Researcher Two"],
        year: 2020,
        venue: "Journal",
        canonicalUrl: "https://example.com/paper",
        pdfUrl: "https://example.com/paper.pdf",
        directions: [
          { id: "alpha", title: "Alpha methods" },
          { id: "zeta", title: "Zeta methods" },
        ],
      },
      {
        id: "unassociated",
        title: "Zeta study",
        authors: [],
        year: null,
        venue: "",
        canonicalUrl: null,
        pdfUrl: null,
        directions: [],
      },
    ]);
  }, false);
});
