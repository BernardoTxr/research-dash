# Research Atlas

Research Atlas is a quiet, structured workspace for entering unfamiliar research
areas and exploring them one direction at a time.

## Run the application

Docker Compose is the only host requirement. From this directory, run:

```bash
docker compose up --build
```

Then open [http://localhost:3000](http://localhost:3000). Research data is stored
in `data/research-atlas.sqlite` and survives ordinary container restarts. Stop the
application with `docker compose down`; this does not delete the database.

The index provides the expandable reading tree. The dedicated **Atlas map** at
`/map` lays out every node and parent-child connection at once; every node is a
direct link to its Primer, local Map, and Library.

Choose **Find a paper** from the index or the Atlas map to look up papers already
in the workspace. The name field matches titles, authors, and stable paper IDs,
which often include model names. The venue filter accepts stored venue names
and common abbreviations such as ICML, ICLR, NeurIPS, and AAAI. Combine these
with a publication year. Each paper appears once and links to its entry in every
associated Library. The lookup filters and selected Library entry can be
bookmarked.

On its first run, the application creates the root node **Irregular Multivariate
Time Series**, its first methodological directions, and a small verified starter
Library. Seeding occurs only when the database contains no nodes.

### What the browser can change

The web interface can create, edit, and delete independent comments attached to
whole papers. Comments support Markdown, inline LaTeX, and display LaTeX. All
research structure, Primers, paper records, and manual node ordering are managed
through Codex.

Paper PDFs are not downloaded or stored. An `Open PDF` action opens each external
PDF in one click. A node's Library can be exported as a `.bib` file.

### Codex data interface

With the application running, Codex can inspect the shared database through:

```bash
./scripts/atlas tree
./scripts/atlas node irregular-multivariate-time-series
./scripts/atlas export
./scripts/atlas bibtex
./scripts/atlas bibtex irregular-multivariate-time-series
```

Codex applies an idempotent research bundle by passing JSON on standard input:

```bash
./scripts/atlas apply < research-bundle.json
```

A bundle may contain `nodes`, `papers`, `nodePapers`, and `nodeLinks`. Stable IDs
turn repeated imports into updates rather than duplicates. The `position` field
controls manual ordering. For example:

```json
{
  "nodes": [
    {
      "id": "event-based-methods",
      "title": "Event-based methods",
      "type": "method",
      "parentId": "irregular-multivariate-time-series",
      "summary": "Represent asynchronous observations as events.",
      "primerMd": "An agent-generated, cited introduction.",
      "primerGeneratedAt": "2026-10-15T12:00:00.000Z",
      "position": 4
    }
  ]
}
```

The import intentionally does not accept comments. Researcher comments are
written only in the browser and remain separate from agent-generated material.

## Implementation

- React and TypeScript web interface
- Local Node HTTP API
- SQLite canonical store using Node's built-in SQLite module
- Markdown rendering with KaTeX mathematics
- Multi-stage, single-service Docker image
- Automatic database initialization on startup

The codebase contains no in-app agent, LLM call, authentication, cloud sync, PDF
storage, or scheduled search process.

It is not intended to answer a broad query with a long, undifferentiated list of
papers. Instead, it helps a researcher:

1. understand a field through a short **Primer**;
2. see its immediate intellectual structure in a **Map**;
3. inspect and organize its papers in a **Library**;
4. ask an agent to deepen one selected direction without expanding everything
   else; and
5. add personal comments and mathematical notes using Markdown and LaTeX.

The map is persistent. A new Codex conversation should be able to read the
workspace, understand its structure, and add a new research direction or paper
without requiring the researcher to explain the project again.

### Development checks

The Docker Compose command above remains the normal installation path. For
contributors working directly on the code, use Node.js 24 and run:

```bash
npm ci
npm test
npm run build
npm start
```

The tests create temporary SQLite databases. They check the curated starter map,
paper comments, idempotent research imports, and preservation of existing data
when the database is reopened. `npm run build` compiles both the API and web
interface; `npm start` serves the result at `http://localhost:3000`.

Optional environment variables:

| Variable | Default | Applies to |
| --- | --- | --- |
| `ATLAS_UID`, `ATLAS_GID` | `1000`, `1000` | Compose container user and ownership of files written to `data/` |
| `PORT` | `3000` | Native Node server; Compose sets the container port to `3000` |
| `ATLAS_DB_PATH` | `./data/research-atlas.sqlite` | Native Node server and CLI; Compose sets `/data/research-atlas.sqlite` |

For a separate local development database, start with
`ATLAS_DB_PATH=/path/to/development.sqlite npm start`. This does not change the
Compose volume or the canonical one-command setup.

## Product principles

### Progressive exploration

The unit of exploration is one research node. When asked to explore a field, the
agent creates only its immediate subdirections. It does not recursively populate
the complete literature.

For example:

```text
Irregularly sampled multivariate time series
├── Continuous-time methods
│   ├── Neural ODE methods
│   └── Controlled differential equations
├── State-space methods
├── Graph-based methods
└── Interpolation and discretization methods
```

If the researcher next asks to explore `Neural ODE methods`, only that node is
expanded.

### Orientation before collection

The application first explains an area and its internal divisions. A bibliography
without conceptual orientation is not enough.

### Evidence and provenance

Every paper must link to a resolvable source. Agent-written statements should
make their evidence visible, and uncertain classifications should be marked as
such. Author claims, agent summaries, and researcher comments must remain
distinguishable.

### Researcher control

The agent creates a useful initial taxonomy directly in the research map; it does
not declare that taxonomy canonical. Directions can be renamed, moved, linked,
merged, or removed by the researcher.

### Calm presentation

The interface should feel closer to an academic notebook than an analytics
dashboard: restrained typography, generous space, few colors, and no decorative
metrics or permanently animated graph.

## The three central views

Each research node has three primary views: Primer, Map, and Library.

### Primer

The Primer introduces the selected area. It answers:

- What is the central research question?
- Why does the problem matter?
- What assumptions define the area?
- What terminology and aliases are used in the literature?
- What are the major families of approaches?
- What should a researcher understand before going deeper?
- Which survey, tutorial, or foundational source is the best entry point?

The Primer is a concise, agent-generated view of the area, not a manually edited
document or a generated textbook chapter. It is generated from the node's scope,
map position, and Library, and its claims cite papers from that Library. When the
area changes, the agent regenerates the Primer as a whole while preserving
researcher comments on papers.

Recommended sections:

```text
Definition
Main research question
Motivation
Core concepts and notation
Immediate methodological directions
Suggested entry points
Important qualifications
```

### Map

The Map shows the selected node, its parent, its immediate children, and a small
number of relevant cross-links.

The main navigation behaves like a tree because a tree makes progressive
exploration legible. The underlying model permits cross-links because research
areas overlap.

Every node has a type:

- `field` — a broad area of study;
- `problem` — a research question or task;
- `method` — a family of approaches;
- `concept` — an idea needed to understand other nodes;
- `application` — a domain in which methods are used; or
- `evaluation` — datasets, protocols, or criteria used to compare work.

A node displays a short rationale for each child. This prevents the map from
becoming a set of unexplained labels.

### Library

The Library contains the papers associated with the selected node. It is not a
global list filtered only by keywords: inclusion in a node must have an
intellectual reason.

Each paper record contains:

- title, authors, year, and venue;
- DOI, arXiv, OpenReview, or publisher URL;
- valid BibTeX;
- abstract when legally and technically available;
- associated research nodes;
- the paper's main research question;
- why the paper is important to the selected node;
- its principal contribution;
- assumptions or setting;
- evidence used by the paper;
- important limitations;
- code, data, and project links when available;
- agent confidence in the metadata and classification; and
- personal comments.

A paper may belong to more than one node. Its explanation of importance can be
different in each node because relevance is contextual.

## Paper summaries

Paper summaries are layered so the researcher can choose how much to read.

### Glance

One or two sentences answering:

> Why is this paper important here?

This is specific to the selected research direction, not a paraphrase of the
abstract.

### Research question

A short statement of the question the paper tries to answer. When the paper does
not state one directly, the interface labels this as the agent's interpretation.

### Structured summary

An expandable summary with:

```text
Problem
Method
Data or theoretical setting
Evidence
Main result
Limitations
Connection to this direction
```

The agent must not infer empirical findings from the abstract when the full
paper has not been inspected. The summary records whether it was derived from
metadata, abstract, or full text.

## Paper comments and mathematical notes

The researcher can write comments on a paper. A comment is associated with the
paper as a whole, not with a selected phrase, page, or passage.

Comments use Markdown with LaTeX mathematics. Both inline and display forms are
supported:

```markdown
This assumes the latent dynamics are smooth: $z'(t) = f_\theta(z(t), t)$.

The likelihood I want to compare against is

$$
p(x_{1:n} \mid t_{1:n})
= \int p(z_0) \prod_{i=1}^{n} p(x_i \mid z(t_i))\,dz_0.
$$
```

The editor provides a write/preview mode. All paper comments use the same
Markdown and LaTeX rendering rules.

Comments are first-class research material, not transient UI messages. Each
comment records its creation/update time. Comments are private and flat rather
than threaded because the application is single-user.

Agent-written text must never silently overwrite a researcher's comment. The
agent may quote or reference a comment when responding, but edits require an
explicit request.

## Agent contract

The agent operates on one explicitly selected node at a time. It writes completed
research operations directly to the local database; there is no proposal or
approval queue. Afterward, it reports what it created or changed. It preserves
the researcher's taxonomy and paper comments unless asked to modify them.

Codex is the only agent and literature-search surface in the first version. The
React application does not call an LLM, run autonomous searches, or require an
AI-provider API key. Codex uses a documented project interface to update the same
SQLite database read by the application.

### Start a new direction

Example request:

> Start a research direction on irregularly sampled multivariate time series.

The agent should:

1. inspect the existing map for an equivalent or overlapping node;
2. clarify the intended meaning through literature terminology;
3. find one or more recent surveys or authoritative entry points;
4. identify a small set of immediate directions;
5. create a concise Primer;
6. add a representative initial Library; and
7. explain its proposed taxonomy and any ambiguity.

The first pass should normally contain three to seven immediate directions and a
deliberately small bibliography. These are defaults, not hard limits.

### Explore a direction

Example request:

> Explore neural ODE methods more deeply.

The agent should:

1. resolve the intended node;
2. inspect its current Primer, Map, Library, and researcher comments;
3. search specifically within that node's scope;
4. create immediate subdivisions only;
5. add papers that clarify those subdivisions;
6. update the Primer without surveying sibling nodes; and
7. report exactly what it added or changed.

### Add a paper

When given a title, DOI, URL, or PDF, the agent should:

1. resolve and verify the paper's identity;
2. deduplicate preprint and published versions;
3. produce valid BibTeX;
4. suggest relevant nodes and explain each suggestion;
5. extract or write the layered summaries;
6. distinguish verified facts from interpretation; and
7. preserve existing researcher metadata.

## How the agent searches for papers

Search is guided by the selected node, not by a universal paper feed. Each node
stores a small search profile:

- canonical name;
- aliases and related terminology;
- inclusion and exclusion criteria;
- important authors, venues, or benchmark names when relevant;
- seed surveys and papers;
- last search date; and
- optional time range.

The search process follows this order:

1. Begin with surveys, tutorials, and authoritative seed papers to learn the
   vocabulary and competing taxonomies.
2. Use backward references to identify foundational work.
3. Use forward citations and targeted queries to identify later developments.
4. Search aliases and neighboring terminology, not only the node title.
5. Prefer primary sources for claims about contributions or results.
6. Verify metadata against DOI, publisher, arXiv, OpenReview, or another
   authoritative record.
7. Detect duplicate versions before adding a record.
8. Evaluate relevance to the selected node explicitly.

A good candidate does at least one of the following:

- defines or reframes the node's research question;
- introduces a foundational method;
- represents an important methodological branch;
- provides a strong survey or tutorial;
- challenges a common assumption;
- establishes a widely used evaluation setting; or
- materially changes the recent state of the area.

Citation count alone is not an inclusion criterion. Recency alone is not an
inclusion criterion. The agent prefers a small, legible set whose members have
stated roles.

After committing search results, the agent provides a compact import report:

```text
Added paper
Associated node(s)
Why it matters here
Source inspected
Confidence
```

Automated scheduled searching is outside the first version. The stored search
profile allows scheduled searches to be added later without creating a separate
Watchlist feature.

## Main interaction model

### First page: the research map

The first page is the product's most important screen. It shows the researcher's
main nodes as a clear, expandable tree rather than a dashboard, feed, or graph.

```text
Research Atlas                                      Start a direction

Your research

⌄ Irregularly sampled multivariate time series
    › Continuous-time methods
    › State-space methods
    › Graph-based methods

› Causal representation learning

› Probabilistic forecasting
```

Top-level nodes receive strong typographic emphasis and ample vertical space.
Each row has one disclosure control and one title. Expanding a row reveals only
its immediate children, indented beneath it. Expansion does not navigate away;
selecting the title opens the node.

The page remembers expanded branches locally. It contains no paper cards,
activity feed, statistics, graph canvas, or secondary sidebars. A direction
search filters the tree. **Find a paper** opens a separate lookup in the Atlas
map for papers already in the workspace.

### Node page

Opening a node leads to a focused reading page:

```text
Research Atlas / Continuous-time methods / Neural ODE methods

Neural ODE methods
Primer   Map   Library

[focused reading surface]
```

The Primer is the default tab. The Map shows the node's local neighborhood, and
the Library shows papers for that node. Paper details and comments open only
after selecting a paper, keeping the initial view uncluttered.

Research operations use research language, whether requested through Codex or
performed in the interface:

- Start a direction
- Explore this direction
- Add a paper
- Add a paper comment
- Regenerate the Primer
- Reorganize the Map
- Export BibTeX

The first version avoids scores, streaks, unread counters, recommendation feeds,
and other attention-oriented interface elements.

## Proposed information model

SQLite is the canonical store for the first version. The database is local,
single-user, and kept in a documented host-visible data directory so both the
application and Codex can access it. The conceptual records below become SQLite
tables and relations; migrations are applied automatically at startup.

### Research node

```yaml
id: stable-identifier
title: Neural ODE methods
type: method
parent_id: continuous-time-methods
primer: markdown-with-latex
primer_generated_at: timestamp
aliases:
  - ODE-based time-series models
search_profile:
  include: []
  exclude: []
  seed_paper_ids: []
  last_searched_at: null
child_ids: []
related_node_ids: []
created_at: timestamp
updated_at: timestamp
```

### Paper

```yaml
id: doi-or-stable-local-identifier
title: Paper title
authors: []
year: 2026
venue: Venue
identifiers:
  doi: null
  arxiv: null
urls:
  canonical: null
  pdf: null
  code: null
bibtex: "..."
summary:
  research_question: markdown-with-latex
  contribution: markdown-with-latex
  method: markdown-with-latex
  evidence: markdown-with-latex
  limitations: markdown-with-latex
  source_depth: metadata | abstract | full_text
node_relations:
  - node_id: neural-ode-methods
    importance: markdown-with-latex
    role: foundational
    confidence: high
created_at: timestamp
updated_at: timestamp
```

### Comment

```yaml
id: stable-identifier
paper_id: stable-paper-identifier
body: markdown-with-latex
created_at: timestamp
updated_at: timestamp
```

Comments do not store passage anchors or node targets.

## One-command execution

The complete application must run from a fresh checkout with one command:

```bash
docker compose up --build
```

This command starts every required component, applies database migrations or
initialization automatically, and exposes the web application on a documented
localhost port. The host must not require Node.js, Python, a database, or LaTeX
software; only Docker with Compose support is required.

Development and production-like local execution may use different Compose
profiles later, but the command above remains the canonical working path. Any
external credentials are optional for browsing existing local data and are
supplied through a documented `.env` file when agent-backed search is enabled.

The SQLite database lives in a documented, host-visible data directory and
persists across container restarts. This lets Codex operate on the same data as
the React application. The application must provide an explicit export path
before any operation that could remove or recreate the database.

The one-command requirement is tested as an acceptance condition, not merely
documented as a convenience.

## First-version scope

The initial product is strictly local and single-user. It supports:

1. creating, editing, moving, and linking research nodes;
2. seeing main nodes immediately and progressively expanding their tree;
3. opening a node and reading its agent-generated Primer;
4. viewing its immediate Map;
5. adding, editing, deduplicating, and associating papers;
6. displaying layered paper summaries;
7. importing and exporting BibTeX;
8. creating paper-level Markdown and LaTeX comments with live preview;
9. storing per-node search guidance;
10. giving Codex a stable, documented way to perform these operations; and
11. running and initializing the complete system with one Docker Compose command.

Explicitly postponed:

- automatic scheduled searches;
- a standalone Watchlist;
- a standalone Synthesis module;
- social or multi-user features;
- cloud synchronization and user accounts;
- recommendation feeds;
- elaborate force-directed graph visualization;
- automatic ingestion of an entire field; and
- automatic modification of researcher comments; and
- passage-level or phrase-level comment anchors.

## Acceptance scenarios

### Entering a new field

The researcher asks Codex to start a direction. On the next visit, the app shows
a new root or child node with a Primer, three to seven explained directions, and
a small verified Library. The researcher can see why every paper was included.

### Going deeper

The researcher selects one child and asks Codex to explore it. Only that branch
is expanded. Sibling branches remain unchanged, and the agent reports the map
and library changes it made.

### Taking mathematical notes

The researcher opens a paper, writes a paper-level comment containing inline and
display mathematics, previews the rendering, and saves it. The original source
remains editable and the agent cannot overwrite it implicitly.

### Returning in a new conversation

Codex reads the project instructions and current research data. It recognizes
previously explored branches and continues the map without requiring a full
project explanation.

### Starting from a fresh checkout

The researcher runs `docker compose up --build` on a machine with Docker Compose.
All services initialize, persisted data is mounted, and the application becomes
available at the documented local URL without another setup command.

## Settled first-version decisions

- Agent operations write directly to the research database and report afterward.
- Primers are agent-generated views of an area rather than manually edited text.
- Comments belong to whole papers, are independently timestamped, and support
  Markdown with LaTeX. They are the only records editable in the browser.
- SQLite is the canonical application store.
- The application is local and single-user.
- The first page prioritizes a minimalist, progressively expandable node tree.
- React is used for the web interface.
- Agent research and search run only through Codex; the web application contains
  no embedded AI client.
- Codex controls explicit node ordering through each node's `position`.
- PDFs remain external and open from the Library in one click.
- A new database begins with Irregular Multivariate Time Series as its first root
  node.
