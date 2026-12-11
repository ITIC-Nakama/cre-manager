/** Messagerie conseiller ↔ étudiant : un fil unique par étudiant, partagé par toute l'équipe CRE. */

export const CONVERSATION_MESSAGE_MAX = 4000;
/**
 * Place maximale d'un message, en octets UTF-8 : la base de production compte des octets (une lettre accentuée en
 * prend 2, un emoji 4). Le serveur refuse au-delà (400) ; l'écran compte de la même façon.
 */
export const CONVERSATION_MESSAGE_MAX_BYTES = 4000;

/** Place prise par un message, comptée comme le serveur (octets UTF-8, fins de ligne unifiées, espaces des bords retirés). */
export function messageSize(text: string): number {
  return new TextEncoder().encode(text.replace(/\r\n?/g, '\n').trim()).length;
}

/** Message trop long pour le serveur (caractères ou place). */
export function isMessageTooLong(text: string): boolean {
  return [...text.trim()].length > CONVERSATION_MESSAGE_MAX || messageSize(text) > CONVERSATION_MESSAGE_MAX_BYTES;
}
/** Messages chargés par défaut ; « Afficher les messages précédents » en ajoute autant. */
export const CONVERSATION_PAGE = 50;

export interface ConversationMessage {
  id: number;
  body: string;
  createdAt: string;
  /** Écrit par l'étudiant (sinon par l'équipe). */
  fromStudent: boolean;
  /** Écrit par la personne connectée. */
  mine: boolean;
  authorId: string | null;
  authorFirstName: string | null;
  authorLastName: string | null;
  authorRole: 'STUDENT' | 'ADVISOR' | 'ADMIN' | null;
  /** Compte de l'équipe supprimé : « Compte supprimé » (« Équipe ITIC » pour un retour sur le CV). */
  formerStaff: boolean;
  /** MESSAGE (ordinaire) ou CV_FEEDBACK (« Retour sur ton CV ») ; absent sur une ancienne API = MESSAGE. */
  kind?: ConversationMessageKind;
  /** Retour sur le CV : section visée (clé de l'assistant de CV) ; null = le CV entier. */
  cvSection?: string | null;
  /**
   * Retour sur le CV supprimé (texte effacé, le message reste à sa place) : AUTHOR (« Retour supprimé par le
   * conseiller ») ou TEAM (« … par l'équipe ITIC ») ; null ou absent : pas supprimé.
   */
  deletion?: ConversationMessageDeletion | null;
}

export type ConversationMessageKind = 'MESSAGE' | 'CV_FEEDBACK';
export type ConversationMessageDeletion = 'AUTHOR' | 'TEAM';

export interface ConversationThread {
  /** null tant qu'aucun message n'a été écrit. */
  conversationId: string | null;
  messages: ConversationMessage[];
  hasMore: boolean;
  unreadCount: number;
  lastReadMessageId: number;
  /** Vue équipe : jusqu'où l'étudiant a lu. */
  studentLastReadMessageId: number | null;
  student: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    promotionName: string | null;
    active: boolean;
    anonymized: boolean;
  } | null;
  referent: { id: string; firstName: string; lastName: string; jobTitle: string | null } | null;
}

export interface ConversationSummary {
  conversationId: string;
  studentId: string;
  studentFirstName: string;
  studentLastName: string;
  studentEmail: string;
  promotionName: string | null;
  studentActive: boolean;
  referentId: string | null;
  referentName: string | null;
  mine: boolean;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  lastMessageFromStudent: boolean;
  lastMessageAuthorName: string | null;
  unreadCount: number;
  /** Dernier message : retour sur le CV supprimé (aperçu null) ; null ou absent sinon. */
  lastMessageDeletion?: ConversationMessageDeletion | null;
  /** Dernier message : un retour sur le CV (non supprimé) : badge « Retour CV » devant l'aperçu. */
  lastMessageCvFeedback?: boolean;
}

export interface ConversationSummaryPage {
  content: ConversationSummary[];
  totalElements: number;
  totalPages: number;
  number: number;
}

export interface ConversationUnreadCounts {
  /** Badge du menu : mes étudiants et les étudiants sans référent. */
  badge: number;
  mine: number;
  all: number;
}

export type ConversationScope = 'MINE' | 'ALL';

export interface FetchConversationsParams {
  page?: number;
  size?: number;
  scope: ConversationScope;
  unread: boolean;
  q?: string;
}
