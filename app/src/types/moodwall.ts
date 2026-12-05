// Contrat TypeScript partagé entre les services et les écrans.
// Équivalent de types/gargote.ts dans l'application de référence.
import type { Mention } from '../utils/mentions';
import type { Timestamp } from 'firebase/firestore';

export interface Entree {
  id: string;
  user_id: string;
  mood?: string;
  hashtags?: string[];
  searchTokens?: string[];
  cover?: string;
  title?: string;
  content?: string;
  mentions?: Mention[];
  mentionEveryone?: boolean;
  everyoneAt?: Timestamp;
  taggedPeople?: Mention[];
  avatar?: string;
  auteur?: string;
  post_id?: string;
  parent_id?: string;
  comment_id?: string;
  comment_author_id?: string;
  taggedUserIds?: string[];
  taggedAt?: Record<string, Timestamp>;
  supprime?: boolean;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}
