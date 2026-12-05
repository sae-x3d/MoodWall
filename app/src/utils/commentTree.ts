import type { Entree } from '../types/moodwall';

export type ThreadComment = Entree & { depth: number; parentName?: string };
export function commentTree(comments: Entree[]): ThreadComment[] {
  const parentsWithReplies = new Set(comments.flatMap(comment => comment.parent_id ? [comment.parent_id] : []));
  const visibleComments = comments.filter(comment => !comment.supprime || parentsWithReplies.has(comment.id));
  const byId = new Map(visibleComments.map(comment => [comment.id, comment]));
  const children = new Map<string, Entree[]>();
  for (const comment of visibleComments) {
    const parent = comment.parent_id && comment.parent_id !== comment.id && byId.has(comment.parent_id) ? comment.parent_id : '';
    const siblings = children.get(parent) || [];
    siblings.push(comment); children.set(parent, siblings);
  }
  for (const siblings of children.values()) siblings.sort((a, b) =>
    (a.created_at?.toMillis() || 0) - (b.created_at?.toMillis() || 0) || a.id.localeCompare(b.id));
  const result: ThreadComment[] = [], visited = new Set<string>();
  function visit(roots: Entree[]) {
    const stack = roots.slice().reverse().map(comment => ({ comment, depth: 0 }));
    while (stack.length) {
      const { comment, depth } = stack.pop()!;
      if (visited.has(comment.id)) continue;
      visited.add(comment.id);
      result.push({ ...comment, depth, parentName: byId.get(comment.parent_id || '')?.auteur });
      const replies = children.get(comment.id) || [];
      for (let index = replies.length - 1; index >= 0; index--) stack.push({ comment: replies[index], depth: depth + 1 });
    }
  }
  visit(children.get('') || []);
  // Garder accessibles les anciens commentaires orphelins ou mal formés.
  visit(visibleComments.filter(comment => !visited.has(comment.id)));
  return result;
}

export function commentBranches(thread: ThreadComment[]) {
  const branches: { id: string; comments: ThreadComment[] }[] = [];
  for (const comment of thread) {
    if (comment.depth === 0 || !branches.length) branches.push({ id: comment.id, comments: [] });
    branches[branches.length - 1].comments.push(comment);
  }
  return branches;
}

export const COMMENT_PAGE_SIZE = 5;
export const INITIAL_REPLY_COUNT = 1;
export function previousCommentPage(limit: number, total: number, minimum = 0) {
  const available = Math.ceil(Math.max(0, total - minimum) / COMMENT_PAGE_SIZE) * COMMENT_PAGE_SIZE;
  return minimum + Math.max(0, Math.min(Math.max(0, limit - minimum), available) - COMMENT_PAGE_SIZE);
}
export type CommentIndex = {
  roots: string[]; byId: Map<string, ThreadComment>; children: Map<string, string[]>; parents: Map<string, string>;
};
export function indexCommentTree(thread: ThreadComment[]): CommentIndex {
  const index: CommentIndex = { roots: [], byId: new Map(), children: new Map(), parents: new Map() };
  const ancestors: string[] = [];
  for (const comment of thread) {
    index.byId.set(comment.id, comment);
    const parent = comment.depth ? ancestors[comment.depth - 1] : undefined;
    if (parent) {
      index.parents.set(comment.id, parent);
      const children = index.children.get(parent) || []; children.push(comment.id); index.children.set(parent, children);
    } else index.roots.push(comment.id);
    ancestors[comment.depth] = comment.id; ancestors.length = comment.depth + 1;
  }
  return index;
}
export type ReplyControl = { id: string; name: string; depth: number; total: number; shown: number; more: number; less: number };
export type PagedComment = ThreadComment & { replyControls: ReplyControl[] };
export function pagedCommentBranches(index: CommentIndex, rootLimit: number, replyLimits: Record<string, number>) {
  return index.roots.slice(0, rootLimit).map(root => {
    const comments: PagedComment[] = [];
    const stack: { id: string; footer?: boolean }[] = [{ id: root }];
    while (stack.length) {
      const task = stack.pop()!, comment = index.byId.get(task.id)!;
      const children = index.children.get(task.id) || [];
      const limit = replyLimits[task.id] ?? INITIAL_REPLY_COUNT, shown = Math.min(children.length, limit);
      if (task.footer) {
        comments[comments.length - 1].replyControls.push({ id: task.id, name: comment.auteur || 'Membre', depth: comment.depth,
          total: children.length, shown, more: Math.min(COMMENT_PAGE_SIZE, children.length - shown),
          less: shown - Math.min(children.length, previousCommentPage(limit, children.length, INITIAL_REPLY_COUNT)),
        });
        continue;
      }
      comments.push({ ...comment, replyControls: [] });
      if (children.length > INITIAL_REPLY_COUNT) stack.push({ id: task.id, footer: true });
      for (let n = shown - 1; n >= 0; n--) stack.push({ id: children[n] });
    }
    return { id: root, comments };
  });
}
export function revealCommentPath(index: CommentIndex, id: string, rootLimit: number, replyLimits: Record<string, number>) {
  if (!index.byId.has(id)) return { rootLimit, replyLimits };
  const next = { ...replyLimits };
  let child = id, parent = index.parents.get(child);
  while (parent) {
    const position = index.children.get(parent)!.indexOf(child);
    next[parent] = Math.max(next[parent] ?? INITIAL_REPLY_COUNT,
      INITIAL_REPLY_COUNT + Math.ceil(Math.max(0, position + 1 - INITIAL_REPLY_COUNT) / COMMENT_PAGE_SIZE) * COMMENT_PAGE_SIZE);
    child = parent; parent = index.parents.get(child);
  }
  const rootPosition = index.roots.indexOf(child);
  return { rootLimit: Math.max(rootLimit, Math.ceil((rootPosition + 1) / COMMENT_PAGE_SIZE) * COMMENT_PAGE_SIZE), replyLimits: next };
}
