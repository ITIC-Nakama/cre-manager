import { useState } from 'react';
import { useFormDraft } from '../../hooks/useFormDraft';
import { useCloseGuard } from '../../hooks/useCloseGuard';
import DraftRestoreBanner from './DraftRestoreBanner';
import { Link } from 'react-router-dom';
import { X, FileText, MessageSquare, Send, Loader2, CheckCircle, Clock, AlertTriangle, ChevronDown, Eye, Download, ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useUpdateCVStatus, useSendCVFeedback } from '../../hooks/useCV';
import { getApiErrorMessage } from '../../utils/errorHelper';
import { CONVERSATION_MESSAGE_MAX, CONVERSATION_MESSAGE_MAX_BYTES, isMessageTooLong, messageSize } from '../../types/models/Conversation';
import { CV_FORM_SECTIONS, CV_FORM_SECTION_LABELS } from '../../types/models/CVBuilder';
import type { CVRow, CVStatut } from '../../types/models/CV';
import UserAvatar from './UserAvatar';
import PdfViewerModal from './PdfViewerModal';
import CVSourceBadge from './CVSourceBadge';
import { downloadFileSecurely } from '../../utils/fileUtils';
import { useModalLayer } from '../../hooks/useModalLayer';

/** Lien vers la fiche de l'étudiant (page Étudiants), à passer seulement si l'utilisateur y a accès. */
export interface StudentProfileLink {
    to: string;
    state?: unknown;
}

interface Props {
    cv: CVRow;
    statuts: CVStatut[];
    onClose: () => void;
    /** En-tête (photo, nom, e-mail) cliquable vers la fiche étudiant ; absent = en-tête non cliquable. */
    studentLink?: StudentProfileLink;
}

function formatDateTime(iso: string | null) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('fr-FR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
}

function statutIcon(nom: string) {
    if (nom.toLowerCase().includes('valid')) return <CheckCircle className="h-4 w-4 text-emerald-500" />;
    if (nom.toLowerCase().includes('corriger') || nom.toLowerCase().includes('à corriger')) return <AlertTriangle className="h-4 w-4 text-amber-500" />;
    return <Clock className="h-4 w-4 text-slate-400" />;
}

export default function CVDetailModal({ cv: initialCv, statuts, onClose, studentLink }: Props) {
    const { t } = useTranslation();
    const [cv, setCv] = useState<CVRow>(initialCv);
    const [newComment, setNewComment] = useState('');
    // Section visée par le retour ('' = tout le CV) ; seulement pour un CV de l'assistant (un PDF n'a pas de sections).
    const [section, setSection] = useState('');
    // Brouillon du retour (navigateur), confirmation avant de fermer la fiche si un retour est en cours.
    const commentDraft = useFormDraft(`cv-commentaire:${initialCv.id}`, newComment, '');
    const { requestClose, dialog: closeDialog } = useCloseGuard(commentDraft.dirty, onClose, 'staff');
    const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const covered = useModalLayer();

    // Nouvelle fiche reçue du parent : on l'affiche (ajustement pendant le rendu, sans effet).
    const [shownInitialCv, setShownInitialCv] = useState<CVRow>(initialCv);
    if (initialCv !== shownInitialCv) {
        setShownInitialCv(initialCv);
        setCv(initialCv);
    }

    const updateStatus = useUpdateCVStatus();
    const sendFeedback = useSendCVFeedback();
    const hasSections = cv.source === 'BUILDER';
    const inactive = cv.student?.accountActive === false;

    const handleStatusChange = async (statut: CVStatut) => {
        setStatusDropdownOpen(false);
        try {
            const updated = await updateStatus.mutateAsync({ cvId: cv.id, statutId: statut.id });
            setCv(updated);
            toast.success(t('dashboard.cv.toast.status_updated', 'Statut mis à jour.'));
        } catch {
            toast.error(t('dashboard.cv.toast.error', 'Une erreur est survenue.'));
        }
    };

    const feedbackTooLong = isMessageTooLong(newComment);

    /** Le retour part dans la messagerie de l'étudiant (message « Retour sur ton CV »), avec la section choisie. */
    const handleSendFeedback = async () => {
        const contenu = newComment.trim();
        if (!contenu || feedbackTooLong) return;
        try {
            await sendFeedback.mutateAsync({ cvId: cv.id, studentId: cv.studentId, contenu, section: hasSections && section ? section : null });
            commentDraft.clear();
            setNewComment('');
            setSection('');
            toast.success(t('dashboard.cv.toast.feedback_sent', 'Retour envoyé dans la messagerie de l’étudiant.'));
        } catch (error) {
            toast.error(getApiErrorMessage(error, t('dashboard.cv.toast.error', 'Une erreur est survenue.')));
        }
    };

    const currentStatut = cv.statut;

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${covered ? '' : 'bg-black/60'}`}
            onClick={(e) => e.target === e.currentTarget && requestClose()}
        >
            {/* Le visualiseur PDF est rendu dans ce conteneur : on masque seulement le panneau et son fond pendant l'apercu */}
            <div className={`bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 animate-fadeIn max-h-[92vh] ${covered ? 'hidden' : 'flex'} flex-col`}>

                {/* Header */}
                <div className="flex items-start justify-between p-5 border-b border-slate-100 dark:border-slate-800 flex-shrink-0">
                    {cv.student && studentLink ? (
                        // Vrai lien <a> : clic = fiche étudiant ; Ctrl/Cmd+clic ou clic molette = nouvel onglet.
                        <Link
                            to={studentLink.to}
                            state={studentLink.state}
                            className="group flex items-center gap-3 -m-1.5 p-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors"
                            title={t('dashboard.cv.detail.open_student', {
                                name: `${cv.student.firstName} ${cv.student.lastName}`,
                                defaultValue: 'Ouvrir la fiche de {{name}}',
                            })}
                        >
                            <UserAvatar
                                profilePicture={cv.student.profilePicture}
                                firstName={cv.student.firstName}
                                lastName={cv.student.lastName}
                                className="h-10 w-10"
                            />
                            <span className="block">
                                <span className="flex items-center gap-1 text-base font-bold text-slate-900 dark:text-white group-hover:underline group-focus-visible:underline underline-offset-2">
                                    {`${cv.student.firstName} ${cv.student.lastName}`}
                                    <ArrowUpRight className="h-4 w-4 text-indigo-500 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" aria-hidden="true" />
                                </span>
                                <span className="block text-xs text-slate-400">{cv.student.email}</span>
                            </span>
                        </Link>
                    ) : (
                    <div className="flex items-center gap-3">
                        {cv.student ? (
                            <UserAvatar
                                profilePicture={cv.student.profilePicture}
                                firstName={cv.student.firstName}
                                lastName={cv.student.lastName}
                                className="h-10 w-10"
                                enlargeOnClick
                            />
                        ) : (
                            <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 flex items-center justify-center">
                                <FileText className="h-5 w-5 text-indigo-500" />
                            </div>
                        )}
                        <div>
                            <p className="text-base font-bold text-slate-900 dark:text-white">
                                {cv.student
                                    ? `${cv.student.firstName} ${cv.student.lastName}`
                                    : t('dashboard.cv.detail.cv_title', 'CV Étudiant')}
                            </p>
                            {cv.student && (
                                <p className="text-xs text-slate-400">{cv.student.email}</p>
                            )}
                        </div>
                    </div>
                    )}
                    <button
                        onClick={requestClose}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Scrollable body */}
                <div className="overflow-y-auto flex-1 min-w-0 p-5 space-y-5">

                    {/* Status & Dates */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Current Status + Change */}
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-4">
                            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                                {t('dashboard.cv.detail.status_label', 'Statut actuel')}
                            </p>
                            <div className="flex items-center gap-2 mb-3">
                                {statutIcon(currentStatut.nom)}
                                <span
                                    className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold"
                                    style={{
                                        background: `${currentStatut.couleur}22`,
                                        color: currentStatut.couleur,
                                        border: `1px solid ${currentStatut.couleur}44`,
                                    }}
                                >
                                    {currentStatut.nom}
                                </span>
                            </div>

                            {/* Status Dropdown */}
                            <div className="relative">
                                <button
                                    onClick={() => setStatusDropdownOpen((o) => !o)}
                                    disabled={updateStatus.isPending}
                                    className="inline-flex items-center gap-2 w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                                >
                                    {updateStatus.isPending
                                        ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('dashboard.cv.detail.updating', 'Mise à jour…')}</>
                                        : <><ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${statusDropdownOpen ? 'rotate-180' : ''}`} /> {t('dashboard.cv.detail.change_status', 'Changer le statut')}</>
                                    }
                                </button>
                                {statusDropdownOpen && (
                                    <div className="absolute top-full mt-1 left-0 right-0 z-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-1.5 flex flex-col gap-1">
                                        {statuts.map((s) => (
                                            <button
                                                key={s.id}
                                                onClick={() => handleStatusChange(s)}
                                                className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                                                    s.id === currentStatut.id
                                                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                                }`}
                                            >
                                                {statutIcon(s.nom)}
                                                {s.nom}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Dates & Download */}
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-4 space-y-2">
                            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                                {t('dashboard.cv.detail.dates_label', 'Informations')}
                            </p>
                            {cv.student?.promotion && (
                                <div>
                                    <p className="text-xs text-slate-400">{t('dashboard.cv.detail.promotion', 'Promotion')}</p>
                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{cv.student.promotion.nom}</p>
                                </div>
                            )}
                            <div>
                                <p className="text-xs text-slate-400">{t('dashboard.cv.detail.uploaded_at', 'Déposé le')}</p>
                                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{formatDateTime(cv.uploadedAt)}</p>
                            </div>
                            {cv.source === 'BUILDER' && (
                                <div>
                                    <p className="text-xs text-slate-400">{t('dashboard.cv.detail.source', 'Origine')}</p>
                                    <div className="mt-0.5"><CVSourceBadge source={cv.source} templateCode={cv.templateCode} /></div>
                                </div>
                            )}
                            {cv.updatedAt && (
                                <div>
                                    <p className="text-xs text-slate-400">{t('dashboard.cv.detail.updated_at', 'Statut mis à jour')}</p>
                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{formatDateTime(cv.updatedAt)}</p>
                                </div>
                            )}
                            <div className="flex items-center gap-2 mt-1">
                                <button
                                    onClick={() => setPreviewOpen(true)}
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                                >
                                    <Eye className="h-3.5 w-3.5" />
                                    {t('dashboard.cv.detail.view_cv', 'Visualiser')}
                                </button>
                                <button
                                    onClick={() => downloadFileSecurely(cv.url, 'CV.pdf')}
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    {t('dashboard.cv.detail.download_cv', 'Télécharger')}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Retour sur le CV : il part dans la messagerie de l'étudiant (« Retour sur ton CV ») */}
                    <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                <MessageSquare className="h-3.5 w-3.5" />
                                {t('dashboard.cv.detail.feedback.label', 'Retour sur le CV')}
                            </p>
                            <Link
                                to={`/supervisor/conversations/${cv.studentId}`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
                            >
                                {t('dashboard.cv.detail.feedback.open_thread', 'Ouvrir le fil de l’étudiant')}
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                            {t('dashboard.cv.detail.feedback.hint', 'Votre retour est envoyé dans la messagerie de l’étudiant, avec l’étiquette « Retour sur ton CV ». Comme tout message, il ne se supprime pas.')}
                        </p>

                        {inactive ? (
                            <p className="text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl px-4 py-3">
                                {t('dashboard.cv.detail.feedback.inactive', 'Compte désactivé : l’étudiant ne peut plus recevoir de message.')}
                            </p>
                        ) : (
                        <div className="space-y-2">
                            {hasSections && (
                                <div>
                                    <label htmlFor={`cv-feedback-section-${cv.id}`} className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                        {t('dashboard.cv.detail.feedback.section', 'Section concernée (facultatif)')}
                                    </label>
                                    <select
                                        id={`cv-feedback-section-${cv.id}`}
                                        value={section}
                                        onChange={(e) => setSection(e.target.value)}
                                        className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="">{t('dashboard.cv.detail.feedback.whole_cv', 'Tout le CV')}</option>
                                        {CV_FORM_SECTIONS.map((key) => (
                                            <option key={key} value={key}>
                                                {t(`studentCvBuilder.sections.${key}.title`, CV_FORM_SECTION_LABELS[key])}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div className="flex items-center justify-between">
                                <label htmlFor={`cv-feedback-text-${cv.id}`} className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    {t('dashboard.cv.detail.feedback.text', 'Votre retour')}
                                </label>
                                {/* Compté comme le serveur : une lettre accentuée prend 2 places, un emoji 4. */}
                                <span data-testid="cv-feedback-size"
                                    className={`text-xs ${feedbackTooLong ? 'text-rose-600 font-semibold' : 'text-slate-400'}`} aria-live="polite">
                                    {messageSize(newComment)}/{CONVERSATION_MESSAGE_MAX_BYTES}
                                </span>
                            </div>
                            {commentDraft.pending && (
                                <DraftRestoreBanner savedAt={commentDraft.pending.savedAt} audience="staff"
                                    onRestore={() => { const v = commentDraft.restore(); if (v !== null) setNewComment(v); }} onDiscard={commentDraft.discard} />
                            )}
                            <textarea
                                id={`cv-feedback-text-${cv.id}`}
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                maxLength={CONVERSATION_MESSAGE_MAX}
                                rows={4}
                                placeholder={t('dashboard.cv.detail.feedback.placeholder', 'Un conseil ou une correction à apporter…')}
                                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 py-3 text-base text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                            />
                            <div className="flex justify-end">
                                <button
                                    onClick={handleSendFeedback}
                                    disabled={!newComment.trim() || feedbackTooLong || sendFeedback.isPending}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {sendFeedback.isPending
                                        ? <Loader2 className="h-4 w-4 animate-spin" />
                                        : <Send className="h-4 w-4" />
                                    }
                                    {t('dashboard.cv.detail.feedback.send', 'Envoyer dans la messagerie')}
                                </button>
                            </div>
                        </div>
                        )}
                    </div>
                </div>
            </div>

            <PdfViewerModal
                isOpen={previewOpen}
                url={cv.url}
                fileName="CV.pdf"
                onClose={() => setPreviewOpen(false)}
            />
            {closeDialog}
        </div>
    );
}
