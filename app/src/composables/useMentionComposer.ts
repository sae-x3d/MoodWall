import { computed, nextTick, ref, watch, type Ref } from 'vue';
import { activeMentions, EVERYONE_NAME, type Mention } from '../utils/mentions';
export type MentionSuggestion = Mention & { everyone?: boolean };
export function useMentionComposer(content: Ref<string>, mentions: Ref<Mention[]>, members: Ref<Mention[]>, input: () => Promise<HTMLTextAreaElement | undefined>) {
  const query = ref<{ start: number; end: number; text: string } | null>(null);
  const suggestions = computed<MentionSuggestion[]>(() => {
    if (!query.value) return [];
    const text = query.value.text.toLocaleLowerCase('fr');
    const everyone = EVERYONE_NAME.startsWith(text) ? [{ user_id: '*', name: EVERYONE_NAME, everyone: true }] : [];
    const people = mentions.value.length >= 5 ? [] : members.value.filter(person =>
      person.name.toLocaleLowerCase('fr') !== EVERYONE_NAME && person.name.toLocaleLowerCase('fr').startsWith(text)).slice(0, 5);
    return [...everyone, ...people];
  });
  async function findMention(event?: Event) {
    if (event instanceof KeyboardEvent && event.key === 'Escape') return;
    const element = await input();
    const caret = element?.selectionStart || 0;
    const match = content.value.slice(0, caret).match(/(?:^|\s)@([^@\n]{0,50})$/u);
    query.value = match ? { start: caret - match[1].length - 1, end: caret, text: match[1] } : null;
  }
  async function selectMention(person: MentionSuggestion) {
    const current = query.value;
    if (!current) return;
    const token = '@' + person.name + ' ';
    content.value = content.value.slice(0, current.start) + token + content.value.slice(current.end);
    if (!person.everyone) mentions.value = [...mentions.value.filter(item => item.user_id !== person.user_id), { user_id: person.user_id, name: person.name }];
    query.value = null;
    await nextTick(); const element = await input(); element?.focus();
    element?.setSelectionRange(current.start + token.length, current.start + token.length);
  }
  watch(content, value => { if (!value) query.value = null; mentions.value = activeMentions(value, mentions.value); });
  return { mentionQuery: query, suggestions, findMention, selectMention };
}
