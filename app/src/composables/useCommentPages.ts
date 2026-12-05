import { computed, ref, type Ref } from 'vue';
import { COMMENT_PAGE_SIZE, INITIAL_REPLY_COUNT, indexCommentTree, pagedCommentBranches, previousCommentPage, revealCommentPath, type ThreadComment } from '../utils/commentTree';

export function useCommentPages(thread: Ref<ThreadComment[]>) {
  const rootLimit = ref(COMMENT_PAGE_SIZE), replyLimits = ref<Record<string, number>>({});
  const index = computed(() => indexCommentTree(thread.value));
  const rootCount = computed(() => index.value.roots.length);
  const rootShown = computed(() => Math.min(rootCount.value, rootLimit.value));
  const branches = computed(() => pagedCommentBranches(index.value, rootLimit.value, replyLimits.value));
  function forgetBranches(ids: string[], next: Record<string, number>) {
    const stack = ids.slice();
    while (stack.length) {
      const id = stack.pop()!; delete next[id];
      for (const child of index.value.children.get(id) || []) stack.push(child);
    }
  }
  function showReplies(id: string) {
    const current = replyLimits.value[id] ?? INITIAL_REPLY_COUNT, total = index.value.children.get(id)?.length || 0;
    if (current < total) replyLimits.value = { ...replyLimits.value, [id]: current + COMMENT_PAGE_SIZE };
  }
  function reduceReplies(id: string) {
    const total = index.value.children.get(id)?.length || 0;
    const limit = previousCommentPage(replyLimits.value[id] ?? INITIAL_REPLY_COUNT, total, INITIAL_REPLY_COUNT);
    const next = { ...replyLimits.value, [id]: limit };
    forgetBranches((index.value.children.get(id) || []).slice(limit), next);
    replyLimits.value = next;
  }
  function showRoots() { if (rootLimit.value < rootCount.value) rootLimit.value += COMMENT_PAGE_SIZE; }
  function reduceRoots() {
    rootLimit.value = previousCommentPage(rootLimit.value, rootCount.value, COMMENT_PAGE_SIZE);
    const next = { ...replyLimits.value }; forgetBranches(index.value.roots.slice(rootLimit.value), next); replyLimits.value = next;
  }
  function reveal(id: string) {
    const next = revealCommentPath(index.value, id, rootLimit.value, replyLimits.value);
    rootLimit.value = next.rootLimit; replyLimits.value = next.replyLimits;
  }
  function reset() { rootLimit.value = COMMENT_PAGE_SIZE; replyLimits.value = {}; }
  return { branches, rootCount, rootShown,
    moreRoots: computed(() => Math.min(COMMENT_PAGE_SIZE, rootCount.value - rootShown.value)),
    lessRoots: computed(() => rootShown.value - Math.min(rootCount.value, previousCommentPage(rootLimit.value, rootCount.value, COMMENT_PAGE_SIZE))),
    showRoots, reduceRoots, showReplies, reduceReplies, reveal, reset,
  };
}
