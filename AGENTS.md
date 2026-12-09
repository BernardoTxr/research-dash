# Research Atlas agent instructions

Read `README.md` before changing this repository. It is the product specification
and source of truth for scope and terminology.

## Product intent

Research Atlas helps a researcher orient themselves in an unfamiliar field and
then explore one direction at a time. The core objects are:

- **Primer**: a concise, cited, agent-generated view of one research node;
- **Map**: a tree-oriented view with optional cross-links;
- **Library**: papers associated with the node for an explicit intellectual
  reason; and
- **Comment**: researcher-authored Markdown, including LaTeX mathematics,
  attached to a whole paper.

Do not introduce standalone Synthesis or Watchlist modules unless the researcher
changes the scope. Paper search guidance belongs to each research node.

## Research operations

When asked to start a research direction:

1. inspect existing project data for overlapping nodes;
2. identify the field's terminology using surveys or authoritative entry points;
3. create a short Primer;
4. create only the immediate subdirections, normally three to seven;
5. add a small, representative initial Library; and
6. explain the proposed taxonomy and uncertainty.

When asked to explore a direction, expand only the selected node. Do not
recursively populate its descendants or modify sibling branches.

### Field-boundary requirement

Before mapping a new field—or substantially revising its root Primer—perform a
**boundary check**. This is required research work, not optional exposition:

- define the positive object of study, using a compact formal representation
  when that removes ambiguity;
- identify its two or three nearest neighboring fields, including overloaded
  acronyms, and state both the overlap and the decisive difference;
- ask why the intersection deserves separate treatment rather than assuming
  that it is merely either neighboring field with a new name;
- distinguish properties of the observed phenomenon from artifacts introduced
  by preprocessing (for example, asynchronous measurements versus missing cells
  created by discretization);
- record when terminology is not standardized across communities; and
- separate **modeling directions** (how the object is represented) from
  **inference tasks** (what is predicted or estimated).

The root Primer must make this boundary legible before listing methods. Give
every immediate modeling direction a short Primer and at least one defensible
entry point, with foundational and recent work where the literature permits.
This is breadth at one level only: do not recursively claim comprehensive
coverage of every descendant.

### Explanatory form

Prefer **direct comparison** over isolated descriptions. When several fields,
methods, papers, datasets, or assumptions share stable comparison dimensions,
use a compact Markdown table; useful columns include representation, time
handling, cross-variable mechanism, uncertainty, task, strength, and principal
tradeoff. Keep the prose that interprets the table—do not let a table become an
unexplained scorecard, and do not force tabular form when the dimensions do not
genuinely align.

Include the **main defining equations** when they clarify the object, model, or
contrast. Introduce every symbol, state the relevant assumptions, and explain in
plain language what the equation contributes. Prefer one or two discriminating
equations to decorative or exhaustive derivations. Primers and paper summaries
use Markdown with KaTeX-compatible LaTeX (`$...$` and `$$...$$`).

For every paper, record:

- a resolvable, verified source and valid BibTeX;
- its main research question;
- why it is important specifically to the selected node;
- its contribution, evidence, and limitations;
- whether the summary is based on metadata, abstract, or full text; and
- uncertainty in metadata or classification.

Use primary sources for claims about a paper. Search aliases and neighboring
terminology, use surveys to establish vocabulary, follow backward references for
foundational work, and use forward citations for later developments. Deduplicate
preprint and published versions. Neither citation count nor recency is sufficient
reason to include a paper.

Never present an inferred research question or result as an author's explicit
claim. Never infer empirical results from an abstract when the full paper has not
been inspected.

## Researcher-authored material

Researcher comments are durable, paper-level source material. Preserve their
Markdown and LaTeX source exactly unless explicitly asked to edit it. Do not
create phrase-level or passage-level anchors. Agent-generated prose must never
silently replace, merge with, or rewrite a researcher comment.

## Write behavior

Apply completed agent operations directly to the local SQLite database. Do not
create an approval queue or stop for confirmation of ordinary node, Primer, or
paper additions. Report the changes afterward. Primers are agent-generated views
and are not manually edited by the researcher.

Codex is the only agent and paper-search surface in the first version. Do not add
in-app LLM calls, agent chat, autonomous searches, or AI-provider credentials.
Provide Codex with a documented project interface for safe SQLite operations.

When the app is running, use the project interface instead of editing SQLite
directly:

```bash
./scripts/atlas tree
./scripts/atlas node <node-id>
./scripts/atlas export
./scripts/atlas bibtex [node-id]
./scripts/atlas apply < research-bundle.json
```

`atlas apply` accepts an idempotent JSON object with `nodes`, `papers`,
`nodePapers`, and `nodeLinks`. Use stable IDs and set node `position` explicitly
to control manual ordering. It does not accept comments. Inspect the current node
before applying changes, then inspect it again and report the result.

### LaTeX write safety

JavaScript string literals can silently corrupt LaTeX before a research bundle
reaches SQLite. In an ordinary JavaScript string or template literal, a single
backslash starts a JavaScript escape: for example, `\theta` is interpreted as a
tab followed by `heta`, `\right` starts with a carriage return, and unsupported
escapes such as `\mathcal` can lose the backslash. JSON serialization then
faithfully persists the already-corrupted text.

When generating an `atlas apply` bundle in JavaScript, construct every Markdown
field containing LaTeX with a tagged raw template, for example:

```js
const primerMd = String.raw`The posterior is $p(\theta \mid \mathcal O)$.`;
```

If a raw template cannot be used, double every LaTeX backslash in the actual
JavaScript source. After applying the bundle, read the node back through
`./scripts/atlas node <node-id>` and verify that commands such as `\theta`,
`\mathcal`, `\mid`, `\int`, and `\Delta` remain literal and that no tab,
carriage-return, backspace, or form-feed control characters occur in Markdown.

## Implementation constraints

- Keep the interface minimalist, academic, and reading-centered.
- Make the first page a clear expandable tree of the main research nodes. Do not
  turn it into a dashboard, feed, or force-directed graph.
- Treat the tree as primary navigation while permitting explicit cross-links.
- Use React for the web interface and SQLite as the canonical store.
- Keep the first version strictly local and single-user; do not add authentication
  or cloud synchronization.
- Permit browser writes only for independent, timestamped paper comments. Keep
  nodes, ordering, Primers, and paper metadata under Codex control.
- Keep PDFs external and expose their links as one-click actions; do not download
  or store PDF files.
- Keep data exportable; BibTeX export is a first-version requirement.
- The entire system must initialize and run from a fresh checkout with:

  ```bash
  docker compose up --build
  ```

- The host must require only Docker Compose. Do not require host-installed Node,
  Python, a database, or LaTeX tooling.
- Startup must apply required initialization or migrations automatically.
- Persist the SQLite database across ordinary container restarts in a documented
  host-visible directory that Codex can access.
- Document the local URL and all optional environment variables.
- Preserve this one-command path as features and services are added.

## Change discipline

Before implementing a product decision that is unresolved in `README.md`, prefer
a reversible default and document it. Do not silently expand the product scope.
After changes, verify the relevant behavior and, once runnable software exists,
verify the canonical Docker Compose command from a clean application state.
