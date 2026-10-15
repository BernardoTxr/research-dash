import { ResearchRepository, databasePath } from "./database.js";
import type { ResearchBundle } from "./types.js";

async function readStandardInput(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function usage(): never {
  console.error(`Usage:
  atlas tree
  atlas node <node-id>
  atlas export
  atlas bibtex [node-id]
  atlas apply    # reads one ResearchBundle JSON object from stdin`);
  process.exit(2);
}

const [command, argument] = process.argv.slice(2);
if (!command) usage();

const repository = new ResearchRepository(databasePath());
try {
  if (command === "tree") {
    console.log(JSON.stringify(repository.getTree(), null, 2));
  } else if (command === "node") {
    if (!argument) usage();
    const node = repository.getNode(argument);
    if (!node) throw new Error(`Research node not found: ${argument}`);
    console.log(JSON.stringify(node, null, 2));
  } else if (command === "export") {
    console.log(JSON.stringify(repository.exportData(), null, 2));
  } else if (command === "bibtex") {
    if (argument) {
      const bibtex = repository.getNodeBibtex(argument);
      if (bibtex === null) throw new Error(`Research node not found: ${argument}`);
      console.log(bibtex);
    } else {
      console.log(repository.exportBibtex());
    }
  } else if (command === "apply") {
    const source = await readStandardInput();
    if (!source.trim()) throw new Error("atlas apply expects ResearchBundle JSON on stdin");
    const bundle = JSON.parse(source) as ResearchBundle;
    const applied = repository.applyBundle(bundle);
    console.log(JSON.stringify({ status: "applied", ...applied }, null, 2));
  } else {
    usage();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  repository.close();
}
