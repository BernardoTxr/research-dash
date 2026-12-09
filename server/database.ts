import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type {
  NodeDetail,
  NodeInput,
  NodeLinkInput,
  NodePaperInput,
  NodeType,
  Paper,
  PaperComment,
  PaperInput,
  PaperLookupEntry,
  ResearchBundle,
  ResearchNode,
  SourceDepth,
  TreeNode,
} from "./types.js";

type SqlValue = string | number | bigint | null | Uint8Array;
type Row = Record<string, SqlValue>;

const NODE_TYPES = new Set<NodeType>([
  "field",
  "problem",
  "method",
  "concept",
  "application",
  "evaluation",
]);
const SOURCE_DEPTHS = new Set<SourceDepth>(["metadata", "abstract", "full_text"]);

function isoNow(): string {
  return new Date().toISOString();
}

function parseJson<T>(value: SqlValue | undefined, fallback: T): T {
  if (typeof value !== "string" || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function asNullableString(value: SqlValue | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function mapNode(row: Row): ResearchNode {
  return {
    id: String(row.id),
    title: String(row.title),
    type: String(row.type) as NodeType,
    parentId: asNullableString(row.parent_id),
    summary: String(row.summary ?? ""),
    primerMd: String(row.primer_md ?? ""),
    primerGeneratedAt: asNullableString(row.primer_generated_at),
    aliases: parseJson<string[]>(row.aliases_json, []),
    searchProfile: parseJson<Record<string, unknown>>(row.search_profile_json, {}),
    position: Number(row.position ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapComment(row: Row): PaperComment {
  return {
    id: String(row.id),
    paperId: String(row.paper_id),
    bodyMd: String(row.body_md),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapPaperMetadata(row: Row): Omit<PaperLookupEntry, "directions"> {
  return {
    id: String(row.id),
    title: String(row.title),
    authors: parseJson<string[]>(row.authors_json, []),
    year: row.year === null ? null : Number(row.year),
    venue: String(row.venue ?? ""),
    canonicalUrl: asNullableString(row.canonical_url),
    pdfUrl: asNullableString(row.pdf_url),
  };
}

function mapPaper(row: Row, comments: PaperComment[]): Paper {
  return {
    ...mapPaperMetadata(row),
    doi: asNullableString(row.doi),
    arxivId: asNullableString(row.arxiv_id),
    codeUrl: asNullableString(row.code_url),
    bibtex: String(row.bibtex ?? ""),
    abstract: String(row.abstract ?? ""),
    researchQuestionMd: String(row.research_question_md ?? ""),
    contributionMd: String(row.contribution_md ?? ""),
    methodMd: String(row.method_md ?? ""),
    evidenceMd: String(row.evidence_md ?? ""),
    limitationsMd: String(row.limitations_md ?? ""),
    sourceDepth: String(row.source_depth ?? "metadata") as SourceDepth,
    importanceMd: String(row.importance_md ?? ""),
    role: String(row.role ?? "representative"),
    confidence: String(row.confidence ?? "medium"),
    position: Number(row.relation_position ?? 0),
    comments,
  };
}

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !/^[a-z0-9][a-z0-9._-]*$/i.test(value)) {
    throw new Error(`${field} must be a non-empty stable identifier`);
  }
}

function assertTitle(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} must be a non-empty string`);
  }
}

function validateNode(input: NodeInput): void {
  assertId(input.id, "node.id");
  assertTitle(input.title, "node.title");
  if (!NODE_TYPES.has(input.type)) throw new Error(`Invalid node type: ${input.type}`);
  if (input.parentId !== undefined && input.parentId !== null) {
    assertId(input.parentId, "node.parentId");
    if (input.parentId === input.id) throw new Error("A node cannot be its own parent");
  }
}

function validatePaper(input: PaperInput): void {
  assertId(input.id, "paper.id");
  assertTitle(input.title, "paper.title");
  if (input.sourceDepth && !SOURCE_DEPTHS.has(input.sourceDepth)) {
    throw new Error(`Invalid source depth: ${input.sourceDepth}`);
  }
}

export class ResearchRepository {
  readonly db: DatabaseSync;

  constructor(databasePath: string, seed = true) {
    const absolutePath = resolve(databasePath);
    mkdirSync(dirname(absolutePath), { recursive: true });
    this.db = new DatabaseSync(absolutePath);
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.migrate();
    if (seed) this.seed();
  }

  close(): void {
    this.db.close();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS nodes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('field','problem','method','concept','application','evaluation')),
        parent_id TEXT REFERENCES nodes(id) ON DELETE SET NULL,
        summary TEXT NOT NULL DEFAULT '',
        primer_md TEXT NOT NULL DEFAULT '',
        primer_generated_at TEXT,
        aliases_json TEXT NOT NULL DEFAULT '[]',
        search_profile_json TEXT NOT NULL DEFAULT '{}',
        position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_nodes_parent_position
        ON nodes(parent_id, position, title);

      CREATE TABLE IF NOT EXISTS node_links (
        source_node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
        target_node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
        reason TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (source_node_id, target_node_id),
        CHECK (source_node_id <> target_node_id)
      );

      CREATE TABLE IF NOT EXISTS papers (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        authors_json TEXT NOT NULL DEFAULT '[]',
        year INTEGER,
        venue TEXT NOT NULL DEFAULT '',
        doi TEXT UNIQUE,
        arxiv_id TEXT UNIQUE,
        canonical_url TEXT,
        pdf_url TEXT,
        code_url TEXT,
        bibtex TEXT NOT NULL DEFAULT '',
        abstract TEXT NOT NULL DEFAULT '',
        research_question_md TEXT NOT NULL DEFAULT '',
        contribution_md TEXT NOT NULL DEFAULT '',
        method_md TEXT NOT NULL DEFAULT '',
        evidence_md TEXT NOT NULL DEFAULT '',
        limitations_md TEXT NOT NULL DEFAULT '',
        source_depth TEXT NOT NULL DEFAULT 'metadata'
          CHECK (source_depth IN ('metadata','abstract','full_text')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS node_papers (
        node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
        paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
        importance_md TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'representative',
        confidence TEXT NOT NULL DEFAULT 'medium',
        position INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (node_id, paper_id)
      );

      CREATE INDEX IF NOT EXISTS idx_node_papers_position
        ON node_papers(node_id, position);

      CREATE TABLE IF NOT EXISTS comments (
        id TEXT PRIMARY KEY,
        paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
        body_md TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_comments_paper_created
        ON comments(paper_id, created_at);

      PRAGMA user_version = 1;
    `);
  }

  private seed(): void {
    const countRow = this.db.prepare("SELECT COUNT(*) AS count FROM nodes").get() as Row;
    if (Number(countRow.count) > 0) return;

    const generatedAt = "2026-10-15T00:00:00.000Z";
    const nodes: NodeInput[] = [
      {
        id: "irregular-multivariate-time-series",
        title: "Irregular Multivariate Time Series",
        type: "field",
        summary: "Learning from several variables observed at uneven and often asynchronous times.",
        primerMd: `Multivariate time series are **irregular** when observations do not lie on a shared, evenly spaced grid. Variables may be measured at different times, and the observation pattern may itself contain information.

The central research question is:

> How should a model represent temporal evolution and cross-variable dependence when both observation times and missingness are part of the data-generating process?

The first map separates continuous-time dynamics, state-space formulations, graph-based structure, and discrete-time adaptations. These directions overlap; they are starting points for progressive exploration rather than a canonical taxonomy.`,
        primerGeneratedAt: generatedAt,
        aliases: [
          "irregularly sampled multivariate time series",
          "asynchronous multivariate time series",
        ],
        searchProfile: {
          include: ["irregular sampling", "asynchronous observations", "multivariate time series"],
          exclude: ["regularly sampled univariate forecasting"],
          seedPaperIds: ["rubanova-2019-latent-ode", "kidger-2020-neural-cde", "che-2018-gru-d"],
          lastSearchedAt: generatedAt,
        },
        position: 0,
      },
      {
        id: "continuous-time-methods",
        title: "Continuous-time methods",
        type: "method",
        parentId: "irregular-multivariate-time-series",
        summary: "Represent hidden dynamics continuously and evaluate them at observation times.",
        primerMd: "Continuous-time methods parameterize dynamics between observations rather than forcing data onto a fixed grid. The principal branches here begin with neural ODEs and controlled differential equations.",
        primerGeneratedAt: generatedAt,
        position: 0,
      },
      {
        id: "state-space-methods",
        title: "State-space methods",
        type: "method",
        parentId: "irregular-multivariate-time-series",
        summary: "Describe observations through latent states and explicit transition dynamics.",
        primerMd: "State-space formulations separate latent temporal evolution from the observation process. Ask Codex to explore this direction before treating the current description as a survey.",
        primerGeneratedAt: generatedAt,
        position: 1,
      },
      {
        id: "graph-based-methods",
        title: "Graph-based methods",
        type: "method",
        parentId: "irregular-multivariate-time-series",
        summary: "Represent dependencies among variables, events, or observation times as a graph.",
        primerMd: "Graph-based approaches make relational structure explicit. Ask Codex to explore this direction before treating the current description as a survey.",
        primerGeneratedAt: generatedAt,
        position: 2,
      },
      {
        id: "discrete-time-methods",
        title: "Discrete-time and decay methods",
        type: "method",
        parentId: "irregular-multivariate-time-series",
        summary: "Adapt recurrent or grid-based models using elapsed time, masks, decay, or interpolation.",
        primerMd: "Discrete-time adaptations encode elapsed time and observation masks or construct a regular representation. GRU-D is an early representative entry point in the current Library.",
        primerGeneratedAt: generatedAt,
        position: 3,
      },
      {
        id: "neural-ode-methods",
        title: "Neural ODE methods",
        type: "method",
        parentId: "continuous-time-methods",
        summary: "Use learned ordinary differential equations for hidden dynamics between observations.",
        primerMd: "Neural ODE approaches model hidden trajectories through learned differential equations. Latent ODEs and ODE-RNNs are representative starting points for irregular observations.",
        primerGeneratedAt: generatedAt,
        position: 0,
      },
      {
        id: "neural-cde-methods",
        title: "Neural controlled differential equations",
        type: "method",
        parentId: "continuous-time-methods",
        summary: "Treat an interpolated observation path as the control of learned continuous dynamics.",
        primerMd: "Neural CDEs let later observations continuously influence a hidden trajectory through a control path, addressing a limitation of dynamics determined only by an initial state.",
        primerGeneratedAt: generatedAt,
        position: 1,
      },
    ];

    const papers: PaperInput[] = [
      {
        id: "rubanova-2019-latent-ode",
        title: "Latent ODEs for Irregularly-Sampled Time Series",
        authors: ["Yulia Rubanova", "Ricky T. Q. Chen", "David Duvenaud"],
        year: 2019,
        venue: "Advances in Neural Information Processing Systems",
        arxivId: "1907.03907",
        canonicalUrl: "https://arxiv.org/abs/1907.03907",
        pdfUrl: "https://arxiv.org/pdf/1907.03907",
        bibtex: `@inproceedings{rubanova2019latent,
  title={Latent ODEs for Irregularly-Sampled Time Series},
  author={Rubanova, Yulia and Chen, Ricky T. Q. and Duvenaud, David},
  booktitle={Advances in Neural Information Processing Systems},
  year={2019}
}`,
        abstract: "The paper extends recurrent and latent-variable models with continuous-time hidden dynamics for observations arriving at non-uniform intervals.",
        researchQuestionMd: "Can continuous-time latent dynamics model observations at arbitrary time gaps without first imposing a regular sampling grid?",
        contributionMd: "Introduces **ODE-RNNs** and applies them within a latent ODE framework for irregularly sampled sequences.",
        methodMd: "A neural ODE evolves hidden states between observations; recurrent updates incorporate observations when they occur.",
        evidenceMd: "The paper reports experiments on irregularly sampled data against recurrent counterparts.",
        limitationsMd: "This initial summary is based on the abstract; detailed empirical and computational limitations require full-text review.",
        sourceDepth: "abstract",
      },
      {
        id: "kidger-2020-neural-cde",
        title: "Neural Controlled Differential Equations for Irregular Time Series",
        authors: ["Patrick Kidger", "James Morrill", "James Foster", "Terry Lyons"],
        year: 2020,
        venue: "Advances in Neural Information Processing Systems",
        arxivId: "2005.08926",
        canonicalUrl: "https://arxiv.org/abs/2005.08926",
        pdfUrl: "https://arxiv.org/pdf/2005.08926",
        bibtex: `@inproceedings{kidger2020neural,
  title={Neural Controlled Differential Equations for Irregular Time Series},
  author={Kidger, Patrick and Morrill, James and Foster, James and Lyons, Terry},
  booktitle={Advances in Neural Information Processing Systems},
  year={2020}
}`,
        abstract: "The paper formulates irregular time-series modeling with neural controlled differential equations driven by an observation path.",
        researchQuestionMd: "How can continuous dynamics incorporate information from observations throughout a path rather than being fixed solely by an initial condition?",
        contributionMd: "Introduces a **neural controlled differential equation** model for partially observed, irregularly sampled multivariate time series.",
        methodMd: "An interpolation of the observations forms a control path that drives a learned hidden differential equation.",
        evidenceMd: "The abstract reports empirical comparisons and universal approximation results.",
        limitationsMd: "This initial summary is based on the abstract; interpolation choices and computational tradeoffs require full-text review.",
        sourceDepth: "abstract",
      },
      {
        id: "che-2018-gru-d",
        title: "Recurrent Neural Networks for Multivariate Time Series with Missing Values",
        authors: ["Zhengping Che", "Sanjay Purushotham", "Kyunghyun Cho", "David Sontag", "Yan Liu"],
        year: 2018,
        venue: "Scientific Reports",
        doi: "10.1038/s41598-018-24271-9",
        arxivId: "1606.01865",
        canonicalUrl: "https://arxiv.org/abs/1606.01865",
        pdfUrl: "https://arxiv.org/pdf/1606.01865",
        bibtex: `@article{che2018recurrent,
  title={Recurrent Neural Networks for Multivariate Time Series with Missing Values},
  author={Che, Zhengping and Purushotham, Sanjay and Cho, Kyunghyun and Sontag, David and Liu, Yan},
  journal={Scientific Reports},
  volume={8},
  year={2018},
  doi={10.1038/s41598-018-24271-9}
}`,
        abstract: "The paper introduces GRU-D, which incorporates masks and elapsed time into recurrent modeling of multivariate sequences with informative missingness.",
        researchQuestionMd: "Can missingness patterns and elapsed time be modeled directly rather than treating missing values only as a preprocessing problem?",
        contributionMd: "Introduces **GRU-D**, using trainable decay together with masks and time intervals inside a recurrent architecture.",
        methodMd: "Inputs and hidden states decay as a function of elapsed time, while observation masks expose missingness patterns to the model.",
        evidenceMd: "The paper reports classification experiments on clinical and synthetic datasets.",
        limitationsMd: "This initial summary is based on the abstract; comparative and domain-specific limitations require full-text review.",
        sourceDepth: "abstract",
      },
    ];

    const nodePapers: NodePaperInput[] = [
      {
        nodeId: "irregular-multivariate-time-series",
        paperId: "rubanova-2019-latent-ode",
        importanceMd: "A foundational continuous-time entry point that directly formulates models for arbitrary gaps between observations.",
        role: "foundational",
        confidence: "high",
        position: 0,
      },
      {
        nodeId: "irregular-multivariate-time-series",
        paperId: "kidger-2020-neural-cde",
        importanceMd: "A representative path-based formulation for partially observed irregular multivariate sequences.",
        role: "foundational",
        confidence: "high",
        position: 1,
      },
      {
        nodeId: "irregular-multivariate-time-series",
        paperId: "che-2018-gru-d",
        importanceMd: "An influential discrete-time approach that makes elapsed time and informative missingness explicit.",
        role: "foundational",
        confidence: "high",
        position: 2,
      },
      {
        nodeId: "neural-ode-methods",
        paperId: "rubanova-2019-latent-ode",
        importanceMd: "Defines the ODE-RNN and latent ODE constructions that anchor this branch.",
        role: "foundational",
        confidence: "high",
        position: 0,
      },
      {
        nodeId: "neural-cde-methods",
        paperId: "kidger-2020-neural-cde",
        importanceMd: "The central introductory paper for neural CDEs applied to irregular time series.",
        role: "foundational",
        confidence: "high",
        position: 0,
      },
      {
        nodeId: "discrete-time-methods",
        paperId: "che-2018-gru-d",
        importanceMd: "A canonical example of adapting recurrent dynamics with time-aware decay and observation masks.",
        role: "foundational",
        confidence: "high",
        position: 0,
      },
    ];

    this.applyBundle({ nodes, papers, nodePapers });

    // A tracked curation bundle can deepen the small fallback seed without
    // being re-applied to databases that the researcher has already changed.
    const curatedSeedPath = resolve(process.cwd(), "seed", "imts.json");
    if (existsSync(curatedSeedPath)) {
      const curatedSeed = JSON.parse(readFileSync(curatedSeedPath, "utf8")) as ResearchBundle;
      this.applyBundle(curatedSeed);
    }
  }

  getTree(): TreeNode[] {
    const rows = this.db
      .prepare("SELECT * FROM nodes ORDER BY position ASC, title COLLATE NOCASE ASC")
      .all() as Row[];
    const nodes = rows.map(mapNode);
    const byId = new Map<string, TreeNode>();
    for (const node of nodes) byId.set(node.id, { ...node, children: [] });

    const roots: TreeNode[] = [];
    for (const node of byId.values()) {
      if (node.parentId && byId.has(node.parentId)) {
        byId.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  getNode(id: string): NodeDetail | null {
    const row = this.db.prepare("SELECT * FROM nodes WHERE id = ?").get(id) as Row | undefined;
    if (!row) return null;
    const node = mapNode(row);
    const parentRow = node.parentId
      ? (this.db.prepare("SELECT * FROM nodes WHERE id = ?").get(node.parentId) as Row | undefined)
      : undefined;
    const childRows = this.db
      .prepare("SELECT * FROM nodes WHERE parent_id = ? ORDER BY position, title COLLATE NOCASE")
      .all(id) as Row[];
    const relatedRows = this.db
      .prepare(`
        SELECT n.*, l.reason
        FROM node_links l
        JOIN nodes n ON n.id = l.target_node_id
        WHERE l.source_node_id = ?
        ORDER BY n.title COLLATE NOCASE
      `)
      .all(id) as Row[];
    const paperRows = this.db
      .prepare(`
        SELECT p.*, np.importance_md, np.role, np.confidence,
               np.position AS relation_position
        FROM node_papers np
        JOIN papers p ON p.id = np.paper_id
        WHERE np.node_id = ?
        ORDER BY np.position, p.year DESC, p.title COLLATE NOCASE
      `)
      .all(id) as Row[];
    const commentStatement = this.db.prepare(
      "SELECT * FROM comments WHERE paper_id = ? ORDER BY created_at ASC",
    );
    const papers = paperRows.map((paperRow) => {
      const comments = (commentStatement.all(String(paperRow.id)) as Row[]).map(mapComment);
      return mapPaper(paperRow, comments);
    });

    return {
      ...node,
      parent: parentRow ? mapNode(parentRow) : null,
      children: childRows.map(mapNode),
      related: relatedRows.map((relatedRow) => ({
        ...mapNode(relatedRow),
        reason: String(relatedRow.reason ?? ""),
      })),
      papers,
    };
  }

  getPaperLookup(): PaperLookupEntry[] {
    const rows = this.db
      .prepare(`
        SELECT p.id, p.title, p.authors_json, p.year, p.venue, p.canonical_url, p.pdf_url,
               n.id AS direction_id, n.title AS direction_title
        FROM papers p
        LEFT JOIN node_papers np ON np.paper_id = p.id
        LEFT JOIN nodes n ON n.id = np.node_id
        ORDER BY p.title COLLATE NOCASE, p.id, n.title COLLATE NOCASE, n.id
      `)
      .all() as Row[];

    const papers = new Map<string, PaperLookupEntry>();
    for (const row of rows) {
      const id = String(row.id);
      let paper = papers.get(id);
      if (!paper) {
        paper = { ...mapPaperMetadata(row), directions: [] };
        papers.set(id, paper);
      }
      if (typeof row.direction_id === "string") {
        paper.directions.push({ id: row.direction_id, title: String(row.direction_title) });
      }
    }
    return [...papers.values()];
  }

  getPaperComments(paperId: string): PaperComment[] {
    return (
      this.db
        .prepare("SELECT * FROM comments WHERE paper_id = ? ORDER BY created_at ASC")
        .all(paperId) as Row[]
    ).map(mapComment);
  }

  getNodeBibtex(nodeId: string): string | null {
    const node = this.db.prepare("SELECT id FROM nodes WHERE id = ?").get(nodeId);
    if (!node) return null;
    const rows = this.db
      .prepare(`
        SELECT p.bibtex
        FROM node_papers np
        JOIN papers p ON p.id = np.paper_id
        WHERE np.node_id = ? AND p.bibtex <> ''
        ORDER BY np.position, p.year DESC, p.title COLLATE NOCASE
      `)
      .all(nodeId) as Row[];
    return rows.map((row) => String(row.bibtex)).join("\n\n");
  }

  exportBibtex(): string {
    const rows = this.db
      .prepare("SELECT bibtex FROM papers WHERE bibtex <> '' ORDER BY year DESC, title COLLATE NOCASE")
      .all() as Row[];
    return rows.map((row) => String(row.bibtex)).join("\n\n");
  }

  createComment(paperId: string, bodyMd: string): PaperComment {
    const normalized = bodyMd.trim();
    if (!normalized) throw new Error("Comment body cannot be empty");
    if (normalized.length > 100_000) throw new Error("Comment is too long");
    const paper = this.db.prepare("SELECT id FROM papers WHERE id = ?").get(paperId);
    if (!paper) throw new Error("Paper not found");
    const id = randomUUID();
    const now = isoNow();
    this.db
      .prepare(
        "INSERT INTO comments (id, paper_id, body_md, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(id, paperId, normalized, now, now);
    return this.getComment(id)!;
  }

  updateComment(id: string, bodyMd: string): PaperComment | null {
    const normalized = bodyMd.trim();
    if (!normalized) throw new Error("Comment body cannot be empty");
    if (normalized.length > 100_000) throw new Error("Comment is too long");
    const result = this.db
      .prepare("UPDATE comments SET body_md = ?, updated_at = ? WHERE id = ?")
      .run(normalized, isoNow(), id);
    if (Number(result.changes) === 0) return null;
    return this.getComment(id);
  }

  deleteComment(id: string): boolean {
    const result = this.db.prepare("DELETE FROM comments WHERE id = ?").run(id);
    return Number(result.changes) > 0;
  }

  private getComment(id: string): PaperComment | null {
    const row = this.db.prepare("SELECT * FROM comments WHERE id = ?").get(id) as
      | Row
      | undefined;
    return row ? mapComment(row) : null;
  }

  applyBundle(bundle: ResearchBundle): {
    nodes: number;
    papers: number;
    nodePapers: number;
    nodeLinks: number;
  } {
    const nodes = bundle.nodes ?? [];
    const papers = bundle.papers ?? [];
    const nodePapers = bundle.nodePapers ?? [];
    const nodeLinks = bundle.nodeLinks ?? [];
    nodes.forEach(validateNode);
    papers.forEach(validatePaper);
    nodePapers.forEach((relation) => {
      assertId(relation.nodeId, "nodePaper.nodeId");
      assertId(relation.paperId, "nodePaper.paperId");
      assertTitle(relation.importanceMd, "nodePaper.importanceMd");
    });
    nodeLinks.forEach((link) => {
      assertId(link.sourceNodeId, "nodeLink.sourceNodeId");
      assertId(link.targetNodeId, "nodeLink.targetNodeId");
    });

    const now = isoNow();
    this.db.exec("BEGIN IMMEDIATE;");
    try {
      const nodeStatement = this.db.prepare(`
        INSERT INTO nodes (
          id, title, type, parent_id, summary, primer_md, primer_generated_at,
          aliases_json, search_profile_json, position, created_at, updated_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          type = excluded.type,
          summary = excluded.summary,
          primer_md = excluded.primer_md,
          primer_generated_at = excluded.primer_generated_at,
          aliases_json = excluded.aliases_json,
          search_profile_json = excluded.search_profile_json,
          position = excluded.position,
          updated_at = excluded.updated_at
      `);
      for (const node of nodes) {
        const existing = this.db.prepare("SELECT * FROM nodes WHERE id = ?").get(node.id) as
          | Row
          | undefined;
        nodeStatement.run(
          node.id,
          node.title.trim(),
          node.type,
          node.summary ?? String(existing?.summary ?? ""),
          node.primerMd ?? String(existing?.primer_md ?? ""),
          node.primerGeneratedAt === undefined
            ? asNullableString(existing?.primer_generated_at)
            : node.primerGeneratedAt,
          JSON.stringify(node.aliases ?? parseJson<string[]>(existing?.aliases_json, [])),
          JSON.stringify(
            node.searchProfile ?? parseJson<Record<string, unknown>>(existing?.search_profile_json, {}),
          ),
          node.position ?? Number(existing?.position ?? 0),
          String(existing?.created_at ?? now),
          now,
        );
      }
      const parentStatement = this.db.prepare(
        "UPDATE nodes SET parent_id = ?, updated_at = ? WHERE id = ?",
      );
      for (const node of nodes) {
        if (node.parentId !== undefined) parentStatement.run(node.parentId, now, node.id);
      }

      const paperStatement = this.db.prepare(`
        INSERT INTO papers (
          id, title, authors_json, year, venue, doi, arxiv_id, canonical_url,
          pdf_url, code_url, bibtex, abstract, research_question_md,
          contribution_md, method_md, evidence_md, limitations_md, source_depth,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          authors_json = excluded.authors_json,
          year = excluded.year,
          venue = excluded.venue,
          doi = excluded.doi,
          arxiv_id = excluded.arxiv_id,
          canonical_url = excluded.canonical_url,
          pdf_url = excluded.pdf_url,
          code_url = excluded.code_url,
          bibtex = excluded.bibtex,
          abstract = excluded.abstract,
          research_question_md = excluded.research_question_md,
          contribution_md = excluded.contribution_md,
          method_md = excluded.method_md,
          evidence_md = excluded.evidence_md,
          limitations_md = excluded.limitations_md,
          source_depth = excluded.source_depth,
          updated_at = excluded.updated_at
      `);
      for (const paper of papers) {
        const existing = this.db.prepare("SELECT * FROM papers WHERE id = ?").get(paper.id) as
          | Row
          | undefined;
        paperStatement.run(
          paper.id,
          paper.title.trim(),
          JSON.stringify(paper.authors ?? parseJson<string[]>(existing?.authors_json, [])),
          paper.year === undefined ? (existing?.year ?? null) : paper.year,
          paper.venue ?? String(existing?.venue ?? ""),
          paper.doi === undefined ? asNullableString(existing?.doi) : paper.doi,
          paper.arxivId === undefined ? asNullableString(existing?.arxiv_id) : paper.arxivId,
          paper.canonicalUrl === undefined
            ? asNullableString(existing?.canonical_url)
            : paper.canonicalUrl,
          paper.pdfUrl === undefined ? asNullableString(existing?.pdf_url) : paper.pdfUrl,
          paper.codeUrl === undefined ? asNullableString(existing?.code_url) : paper.codeUrl,
          paper.bibtex ?? String(existing?.bibtex ?? ""),
          paper.abstract ?? String(existing?.abstract ?? ""),
          paper.researchQuestionMd ?? String(existing?.research_question_md ?? ""),
          paper.contributionMd ?? String(existing?.contribution_md ?? ""),
          paper.methodMd ?? String(existing?.method_md ?? ""),
          paper.evidenceMd ?? String(existing?.evidence_md ?? ""),
          paper.limitationsMd ?? String(existing?.limitations_md ?? ""),
          paper.sourceDepth ?? String(existing?.source_depth ?? "metadata"),
          String(existing?.created_at ?? now),
          now,
        );
      }

      const relationStatement = this.db.prepare(`
        INSERT INTO node_papers (
          node_id, paper_id, importance_md, role, confidence, position
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(node_id, paper_id) DO UPDATE SET
          importance_md = excluded.importance_md,
          role = excluded.role,
          confidence = excluded.confidence,
          position = excluded.position
      `);
      for (const relation of nodePapers) {
        relationStatement.run(
          relation.nodeId,
          relation.paperId,
          relation.importanceMd,
          relation.role ?? "representative",
          relation.confidence ?? "medium",
          relation.position ?? 0,
        );
      }

      const linkStatement = this.db.prepare(`
        INSERT INTO node_links (source_node_id, target_node_id, reason)
        VALUES (?, ?, ?)
        ON CONFLICT(source_node_id, target_node_id) DO UPDATE SET
          reason = excluded.reason
      `);
      for (const link of nodeLinks) {
        linkStatement.run(link.sourceNodeId, link.targetNodeId, link.reason ?? "");
      }
      this.db.exec("COMMIT;");
    } catch (error) {
      this.db.exec("ROLLBACK;");
      throw error;
    }

    return {
      nodes: nodes.length,
      papers: papers.length,
      nodePapers: nodePapers.length,
      nodeLinks: nodeLinks.length,
    };
  }

  exportData(): ResearchBundle & { comments: PaperComment[] } {
    const nodes = (this.db.prepare("SELECT * FROM nodes ORDER BY position, title").all() as Row[]).map(
      (row): NodeInput => {
        const node = mapNode(row);
        return {
          id: node.id,
          title: node.title,
          type: node.type,
          parentId: node.parentId,
          summary: node.summary,
          primerMd: node.primerMd,
          primerGeneratedAt: node.primerGeneratedAt,
          aliases: node.aliases,
          searchProfile: node.searchProfile,
          position: node.position,
        };
      },
    );
    const papers = (this.db.prepare("SELECT * FROM papers ORDER BY title").all() as Row[]).map(
      (row): PaperInput => ({
        id: String(row.id),
        title: String(row.title),
        authors: parseJson<string[]>(row.authors_json, []),
        year: row.year === null ? null : Number(row.year),
        venue: String(row.venue ?? ""),
        doi: asNullableString(row.doi),
        arxivId: asNullableString(row.arxiv_id),
        canonicalUrl: asNullableString(row.canonical_url),
        pdfUrl: asNullableString(row.pdf_url),
        codeUrl: asNullableString(row.code_url),
        bibtex: String(row.bibtex ?? ""),
        abstract: String(row.abstract ?? ""),
        researchQuestionMd: String(row.research_question_md ?? ""),
        contributionMd: String(row.contribution_md ?? ""),
        methodMd: String(row.method_md ?? ""),
        evidenceMd: String(row.evidence_md ?? ""),
        limitationsMd: String(row.limitations_md ?? ""),
        sourceDepth: String(row.source_depth) as SourceDepth,
      }),
    );
    const nodePapers = (
      this.db.prepare("SELECT * FROM node_papers ORDER BY node_id, position").all() as Row[]
    ).map(
      (row): NodePaperInput => ({
        nodeId: String(row.node_id),
        paperId: String(row.paper_id),
        importanceMd: String(row.importance_md),
        role: String(row.role),
        confidence: String(row.confidence),
        position: Number(row.position),
      }),
    );
    const nodeLinks = (this.db.prepare("SELECT * FROM node_links").all() as Row[]).map(
      (row): NodeLinkInput => ({
        sourceNodeId: String(row.source_node_id),
        targetNodeId: String(row.target_node_id),
        reason: String(row.reason),
      }),
    );
    const comments = (this.db.prepare("SELECT * FROM comments ORDER BY created_at").all() as Row[]).map(
      mapComment,
    );
    return { nodes, papers, nodePapers, nodeLinks, comments };
  }
}

export function databasePath(): string {
  return process.env.ATLAS_DB_PATH ?? "./data/research-atlas.sqlite";
}
