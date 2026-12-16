import { useEffect, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CheckCheck, Loader2 } from 'lucide-react';
import type { ConversationMessage } from '../../types/models/Conversation';

interface Props {
  messages: ConversationMessage[];
  /** Qui regarde : l'équipe (vouvoiement, ses messages à droite) ou l'étudiant (tutoiement, les siens à droite). */
  audience: 'staff' | 'student';
  /** Premier message non lu à l'ouverture : la ligne « Nouveaux messages » le précède. */
  firstUnreadId: number | null;
  /** Vue équipe : dernier message lu par l'étudiant (« Lu » sous le dernier message de l'équipe qu'il a vu). */
  studentLastReadMessageId?: number | null;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  /** Contenu quand le fil est vide. */
  empty: React.ReactNode;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Lot 15.3 : le message d'une offre d'entreprise se termine par « Voir l'offre et postuler : <adresse> ». */
const OFFER_LINE = /\n\nVoir l'offre et postuler : (https?:\/\/\S+)$/;

/**
 * Fil de messages, du plus ancien au plus récent ; c'est lui qui défile. Au premier affichage et à l'arrivée d'un
 * message, il descend en bas (sauf si l'on est remonté lire l'historique et que le message n'est pas le sien).
 */
export default function MessageList({
  messages, audience, firstUnreadId, studentLastReadMessageId, hasMore, loadingMore, onLoadMore, empty,
}: Props) {
  const { t, i18n } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id ?? null;
  const shownLastId = useRef<number | null>(null);
  const firstId = messages[0]?.id ?? null;
  const shownFirstId = useRef<number | null>(null);
  const heightBefore = useRef(0);

  // Messages plus anciens ajoutés en haut : on garde la position de lecture.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (shownFirstId.current !== null && firstId !== null && firstId < shownFirstId.current) {
      el.scrollTop += el.scrollHeight - heightBefore.current;
    }
    shownFirstId.current = firstId;
    heightBefore.current = el.scrollHeight;
  }, [firstId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || lastId === null || lastId === shownLastId.current) return;
    const first = shownLastId.current === null;
    const mine = messages.at(-1)?.mine ?? false;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    shownLastId.current = lastId;
    heightBefore.current = el.scrollHeight;
    if (first || mine || nearBottom) el.scrollTop = el.scrollHeight;
  }, [lastId, messages]);

  const formatDay = (date: Date) => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (sameDay(date, today)) return t('conversation.common.today', 'Aujourd’hui');
    if (sameDay(date, yesterday)) return t('conversation.common.yesterday', 'Hier');
    return date.toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };
  const formatTime = (date: Date) => date.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' });

  // « Lu » : sous le dernier message de l'équipe que l'étudiant a lu (vue équipe seulement).
  const readMarkId = audience === 'staff' && studentLastReadMessageId
    ? [...messages].reverse().find((m) => !m.fromStudent && m.id <= studentLastReadMessageId)?.id ?? null
    : null;

  /**
   * Corps d'un message d'entreprise. Corrections du 12/12 : si la fiche de l'entreprise a été effacée, le lien
   * « Voir l'offre et postuler » est désactivé avec la mention « Offre retirée » (l'offre liée à son adresse est
   * retirée avec la fiche). Sinon, pour l'étudiant, la ligne devient un vrai lien.
   */
  const companyBody = (m: ConversationMessage) => {
    const match = m.body.match(OFFER_LINE);
    if (!match) return m.body;
    const text = m.body.slice(0, match.index);
    if (m.companyDeleted) {
      return (
        <>
          {text}
          {'\n\n'}
          <span data-testid="offer-withdrawn" className="inline-flex flex-wrap items-center gap-1.5 text-slate-400 dark:text-slate-500">
            <span className="line-through">{t('conversation.common.offer_link', 'Voir l’offre et postuler')}</span>
            <span className="font-semibold">{t('conversation.common.offer_withdrawn', 'Offre retirée')}</span>
          </span>
        </>
      );
    }
    if (audience !== 'student') return m.body;
    return (
      <>
        {text}
        {'\n\n'}
        <a href={match[1]} data-testid="offer-link"
          className="font-semibold underline text-[#2f5fe0] dark:text-[#8fb0ff] hover:no-underline">
          {t('conversation.common.offer_link', 'Voir l’offre et postuler')}
        </a>
      </>
    );
  };

  const authorLabel = (m: ConversationMessage) => {
    if (m.companyName || m.companyDeleted) {
      // Lot 15.4 : offre d'une entreprise, relue et transmise par l'équipe ; fiche effacée depuis : « Entreprise supprimée ».
      const company = m.companyName
        ? t('conversation.common.company_author', { name: m.companyName, defaultValue: 'Entreprise · {{name}}' })
        : t('conversation.common.company_deleted', 'Entreprise supprimée');
      const by = [m.authorFirstName, m.authorLastName].filter(Boolean).join(' ');
      return audience === 'staff' && by
        ? t('conversation.staff.company_validated_by', { company, name: by, defaultValue: '{{company}} · validée par {{name}}' })
        : company;
    }
    if (m.formerStaff) return t('conversation.common.former_staff', 'Compte supprimé');
    const name = [m.authorFirstName, m.authorLastName].filter(Boolean).join(' ');
    if (audience === 'student' && !m.fromStudent) {
      return t('conversation.student.staff_author', { name, defaultValue: '{{name}} · équipe CRE' });
    }
    return name;
  };

  return (
    <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4" data-testid="message-list">
      {messages.length === 0 ? (
        <div className="h-full flex items-center justify-center">{empty}</div>
      ) : (
        <ol className="flex flex-col gap-1.5" aria-label={t('conversation.common.messages', 'Messages')}>
          {hasMore && (
            <li className="flex justify-center pb-2">
              <button type="button" onClick={onLoadMore} disabled={loadingMore}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer disabled:opacity-60">
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {t('conversation.common.load_more', 'Afficher les messages précédents')}
              </button>
            </li>
          )}
          {messages.map((m, index) => {
            const date = new Date(m.createdAt);
            const previous = messages[index - 1];
            const newDay = !previous || !sameDay(new Date(previous.createdAt), date);
            const ours = audience === 'staff' ? !m.fromStudent : m.fromStudent;
            const fromCompany = !!m.companyName || !!m.companyDeleted;
            const showAuthor = fromCompany || (!m.mine && (!previous || previous.authorId !== m.authorId
              || previous.fromStudent !== m.fromStudent || !!previous.companyName || !!previous.companyDeleted || newDay));
            // Lot 15.4 : une couleur par expéditeur (étudiant, équipe ITIC, entreprise) ; ses propres messages restent bleus.
            const sender = fromCompany ? 'company' : m.fromStudent ? 'student' : 'team';
            return (
              <li key={m.id} className="flex flex-col">
                {newDay && (
                  <div className="flex justify-center my-3">
                    <span className="px-3 py-1 rounded-full text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/70 first-letter:uppercase">
                      {formatDay(date)}
                    </span>
                  </div>
                )}
                {m.id === firstUnreadId && (
                  <div className="flex items-center gap-3 my-2" role="separator">
                    <span className="h-px flex-1 bg-[#E2762F]/40" />
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#E2762F]">
                      {t('conversation.common.new_messages', 'Nouveaux messages')}
                    </span>
                    <span className="h-px flex-1 bg-[#E2762F]/40" />
                  </div>
                )}
                <div className={`flex flex-col max-w-[85%] sm:max-w-[75%] ${ours ? 'self-end items-end' : 'self-start items-start'}`}>
                  {showAuthor && (sender === 'company' ? (
                    <span className="mb-1 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                      data-testid="company-label">
                      {authorLabel(m)}
                    </span>
                  ) : sender === 'team' && audience === 'student' ? (
                    // Corrections du 16/12 : le message de l'équipe a aussi son code couleur (comme celui d'une entreprise).
                    <span className="mb-1 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200"
                      data-testid="team-label">
                      {authorLabel(m)}
                    </span>
                  ) : (
                    <span className="px-1 mb-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{authorLabel(m)}</span>
                  ))}
                  {m.cvCorrection && (
                    <span className="mb-1 inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-[#e17100]/15 text-[#c96400] dark:text-[#ffb366]"
                      data-testid="cv-correction-label">
                      {t('conversation.common.cv_correction', 'Correction CV')}
                    </span>
                  )}
                  <div data-sender={sender} className={`px-3.5 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${
                    sender === 'company'
                      ? `bg-amber-50 dark:bg-amber-950/40 text-slate-800 dark:text-slate-100 border border-amber-200 dark:border-amber-900/60 ${ours ? 'rounded-br-md' : 'rounded-bl-md'}`
                      : m.mine
                        ? 'bg-[#3f74ff] text-white rounded-br-md'
                        : sender === 'team'
                          ? `bg-indigo-50 dark:bg-indigo-950/50 text-slate-800 dark:text-slate-100 border border-indigo-100 dark:border-indigo-900/50 ${ours ? 'rounded-br-md' : 'rounded-bl-md'}`
                          : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-md'
                  }`}>
                    {fromCompany ? companyBody(m) : m.body}
                    {m.cvCorrection && audience === 'student' && !m.fromStudent && (
                      <Link to="/student/cv/corrections" data-testid="open-cv-correction"
                        className="mt-2 block font-semibold text-[#2f5fe0] dark:text-[#8fb0ff] underline hover:no-underline">
                        {t('conversation.common.open_cv_correction', 'Ouvrir dans Correction CV ›')}
                      </Link>
                    )}
                  </div>
                  <span className="px-1 mt-0.5 inline-flex items-center gap-1 text-[10px] text-slate-400">
                    <time dateTime={m.createdAt}>{formatTime(date)}</time>
                    {m.id === readMarkId && (
                      <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCheck className="h-3 w-3" />
                        {t('conversation.staff.read_by_student', 'Lu')}
                      </span>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
