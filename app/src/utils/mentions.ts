export interface Mention { user_id: string; name: string }
export function mentionParts(content: string, mentions: Mention[] = [], mentionEveryone = true) {
  const names = [...mentions].sort((a, b) => b.name.length - a.name.length);
  const parts: { text: string; user_id?: string; everyone?: boolean }[] = [];
  let plain = '';
  for (let i = 0; i < content.length;) {
    const everyone = content[i] === '@' ? /^@tout le monde(?![\p{L}\p{N}_])/iu.exec(content.slice(i)) : null;
    if (everyone && (i === 0 || !/[\p{L}\p{N}_]/u.test(content[i - 1]!))) {
      if (plain) parts.push({ text: plain });
      parts.push({ text: everyone[0], ...(mentionEveryone ? { everyone: true } : {}) }); plain = ''; i += everyone[0].length; continue;
    }
    const match = content[i] === '@' && (i === 0 || !/[\p{L}\p{N}_]/u.test(content[i - 1]!))
      ? names.find(item => content.startsWith('@' + item.name, i)
        && !/[\p{L}\p{N}_]/u.test(content[i + item.name.length + 1] || '')) : undefined;
    if (match) {
      if (plain) parts.push({ text: plain });
      parts.push({ text: '@' + match.name, user_id: match.user_id });
      plain = '';
      i += match.name.length + 1;
    } else { plain += content[i++]; }
  }
  if (plain) parts.push({ text: plain });
  return parts;
}
export function activeMentions(content: string, mentions: Mention[]) {
  const ids = new Set(mentionParts(content, mentions).map(part => part.user_id).filter(Boolean));
  return [...new Map(mentions.filter(item => ids.has(item.user_id)).map(item => [item.user_id, item])).values()];
}

export const EVERYONE_NAME = 'tout le monde';
export function hasEveryoneMention(content: string) {
  return /(?:^|[^\p{L}\p{N}_])@tout le monde(?![\p{L}\p{N}_])/iu.test(content);
}
export function broadcastDay(milliseconds: number) {
  // Journée civile commune à l’application : Madagascar (UTC+3).
  return Math.floor((milliseconds + 3 * 60 * 60 * 1000) / 86400000);
}

export function preservesPlainEveryone(previous: { content?: string; mentionEveryone?: boolean } | undefined, content: string) {
  return !!previous && !previous.mentionEveryone && hasEveryoneMention(previous.content || '') && hasEveryoneMention(content);
}
