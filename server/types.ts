export type NodeType =
  | "field"
  | "problem"
  | "method"
  | "concept"
  | "application"
  | "evaluation";

export interface ResearchNode {
  id: string;
  title: string;
  type: NodeType;
  parentId: string | null;
  summary: string;
  primerMd: string;
  primerGeneratedAt: string | null;
  aliases: string[];
  searchProfile: Record<string, unknown>;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface TreeNode extends ResearchNode {
  children: TreeNode[];
}

export type SourceDepth = "metadata" | "abstract" | "full_text";

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string;
  doi: string | null;
  arxivId: string | null;
  canonicalUrl: string | null;
  pdfUrl: string | null;
  codeUrl: string | null;
  bibtex: string;
  abstract: string;
  researchQuestionMd: string;
  contributionMd: string;
  methodMd: string;
  evidenceMd: string;
  limitationsMd: string;
  sourceDepth: SourceDepth;
  importanceMd: string;
  role: string;
  confidence: string;
  position: number;
  comments: PaperComment[];
}

export type PaperLookupEntry = Pick<
  Paper,
  "id" | "title" | "authors" | "year" | "venue" | "canonicalUrl" | "pdfUrl"
> & {
  directions: Array<Pick<ResearchNode, "id" | "title">>;
};

export interface PaperComment {
  id: string;
  paperId: string;
  bodyMd: string;
  createdAt: string;
  updatedAt: string;
}

export interface NodeDetail extends ResearchNode {
  parent: ResearchNode | null;
  children: ResearchNode[];
  related: Array<ResearchNode & { reason: string }>;
  papers: Paper[];
}

export interface NodeInput {
  id: string;
  title: string;
  type: NodeType;
  parentId?: string | null;
  summary?: string;
  primerMd?: string;
  primerGeneratedAt?: string | null;
  aliases?: string[];
  searchProfile?: Record<string, unknown>;
  position?: number;
}

export interface PaperInput {
  id: string;
  title: string;
  authors?: string[];
  year?: number | null;
  venue?: string;
  doi?: string | null;
  arxivId?: string | null;
  canonicalUrl?: string | null;
  pdfUrl?: string | null;
  codeUrl?: string | null;
  bibtex?: string;
  abstract?: string;
  researchQuestionMd?: string;
  contributionMd?: string;
  methodMd?: string;
  evidenceMd?: string;
  limitationsMd?: string;
  sourceDepth?: SourceDepth;
}

export interface NodePaperInput {
  nodeId: string;
  paperId: string;
  importanceMd: string;
  role?: string;
  confidence?: string;
  position?: number;
}

export interface NodeLinkInput {
  sourceNodeId: string;
  targetNodeId: string;
  reason?: string;
}

export interface ResearchBundle {
  nodes?: NodeInput[];
  papers?: PaperInput[];
  nodePapers?: NodePaperInput[];
  nodeLinks?: NodeLinkInput[];
}
