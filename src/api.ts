import type { NodeDetail, PaperComment, PaperLookupEntry, TreeNode } from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? `Request failed with status ${response.status}`);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  tree: () => request<TreeNode[]>("/api/tree"),
  node: (id: string) => request<NodeDetail>(`/api/nodes/${encodeURIComponent(id)}`),
  papers: () => request<PaperLookupEntry[]>("/api/papers"),
  createComment: (paperId: string, bodyMd: string) =>
    request<PaperComment>(`/api/papers/${encodeURIComponent(paperId)}/comments`, {
      method: "POST",
      body: JSON.stringify({ bodyMd }),
    }),
  updateComment: (commentId: string, bodyMd: string) =>
    request<PaperComment>(`/api/comments/${encodeURIComponent(commentId)}`, {
      method: "PUT",
      body: JSON.stringify({ bodyMd }),
    }),
  deleteComment: (commentId: string) =>
    request<void>(`/api/comments/${encodeURIComponent(commentId)}`, {
      method: "DELETE",
    }),
};
