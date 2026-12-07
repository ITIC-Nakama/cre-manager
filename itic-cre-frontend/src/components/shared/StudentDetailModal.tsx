import StudentPostalCodeField from './StudentPostalCodeField';
import StudentPortfolioField from './StudentPortfolioField';
import { useState, useMemo } from 'react';
import { X, Star, FileText, AlertCircle, Calendar, GraduationCap, ShieldAlert, Mail, Phone, UserX, UserCheck, Pencil, Check, Loader2, Handshake, Trash2, MessagesSquare, Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { StudentRow } from '../../types/models/Dashboard';
import { isAnonymizedStudent } from '../../utils/studentUtils';
import { usePromotions, useAssignStudentToPromotion, useRemoveStudentFromPromotion } from '../../hooks/usePromotions';
import StudentRatingSection, { RatingStars } from './StudentRatingSection';
import { formatPromotionLabel } from '../../utils/promotionUtils';
import CustomSelect from '../basics/CustomSelect';
import UserAvatar from './UserAvatar';
import StudentActivityBadge from './StudentActivityBadge';
import { useModalLayer } from '../../hooks/useModalLayer';

interface Props {
    student: StudentRow;
    onClose: () => void;
    onNotify?: (student: StudentRow) => void;
    onToggleActive?: (student: StudentRow) => void;
    onDeclareContract?: (student: StudentRow) => void;
    onAnonymize?: (student: StudentRow) => void;
    /** Admin : suppression définitive du compte (lot 9). */
    onDelete?: (student: StudentRow) => void;
    onViewCv?: (student: StudentRow) => void;
}

function formatDateTime(iso: string | null) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('fr-FR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
}

export default function StudentDetailModal({ student, onClose, onNotify, onToggleActive, onDeclareContract, onAnonymize, onDelete, onViewCv }: Props) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const covered = useModalLayer();
    const { data: promotions } = usePromotions();
    const assignMutation = useAssignStudentToPromotion();
    const removeMutation = useRemoveStudentFromPromotion();

    const [isEditingPromo, setIsEditingPromo] = useState(false);
    const [selectedPromoId, setSelectedPromoId] = useState(student.promotion?.id ?? '');
    const [selectedStudyYear, setSelectedStudyYear] = useState<number | null>(student.studyYear ?? null);
    const [savingPromo, setSavingPromo] = useState(false);

    const [localPromotion, setLocalPromotion] = useState<{ id: string; nom: string } | null | undefined>(student.promotion);
    const [localStudyYear, setLocalStudyYear] = useState<number | null | undefined>(student.studyYear);

    const selectedPromotion = useMemo(() => {
        return promotions?.find((p) => p.id === selectedPromoId);
    }, [promotions, selectedPromoId]);

    const promoOptions = useMemo(() => {
        return [
            { value: '', label: t('dashboard.etudiants.detail.no_promotion', '— Aucune promotion —') },
            ...(promotions ?? []).map((p) => ({
                value: p.id,
                label: formatPromotionLabel(p),
            })),
        ];
    }, [promotions, t]);

    const studyYearOptions = useMemo(() => {
        if (!selectedPromotion?.hasYears || !selectedPromotion.availableYears?.length) return [];
        return selectedPromotion.availableYears.map((yr) => ({
            value: String(yr),
            label: t(`study_years.year_${yr}`, `${yr}e année`),
        }));
    }, [selectedPromotion, t]);

    const handleSavePromotion = async () => {
        setSavingPromo(true);
        try {
            if (!selectedPromoId) {
                if (student.promotion?.id) {
                    await removeMutation.mutateAsync({ promotionId: student.promotion.id, studentId: student.id });
                }
                setLocalPromotion(null);
                setLocalStudyYear(null);
            } else {
                const effectiveYear = selectedPromotion?.hasYears ? (selectedStudyYear ?? undefined) : undefined;
                await assignMutation.mutateAsync({
                    promotionId: selectedPromoId,
                    studentId: student.id,
                    studyYear: effectiveYear,
                });
                setLocalPromotion({ id: selectedPromoId, nom: selectedPromotion?.name ?? '' });
                setLocalStudyYear(effectiveYear ?? null);
            }
            setIsEditingPromo(false);
            toast.success(t('dashboard.etudiants.detail.toast_promo_updated', 'Affectation mise à jour avec succès !'));
        } catch (err) {
            console.error(err);
            toast.error(t('dashboard.etudiants.detail.toast_promo_update_error', 'Erreur lors de la mise à jour de la promotion.'));
        } finally {
            setSavingPromo(false);
        }
    };

    return (
        <div
            className={`fixed inset-0 z-50 ${covered ? 'hidden' : 'flex'} items-center justify-center p-4 bg-black/60`}
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-800 animate-fadeIn max-h-[90vh] overflow-y-auto">

                {/* Header */}
                <div className="flex items-start justify-between p-5 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <UserAvatar
                            profilePicture={student.profilePicture}
                            firstName={student.firstName}
                            lastName={student.lastName}
                            className="h-12 w-12 shrink-0"
                            enlargeOnClick
                        />
                        <div>
                            <p className="text-base font-bold text-slate-900 dark:text-white">
                                {student.firstName} {student.lastName}
                            </p>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{student.email}</p>
                            {student.phoneNumber && (
                                <p className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                                    <Phone className="h-3.5 w-3.5" />
                                    {student.phoneNumber}
                                </p>
                            )}
                            {/* Adresse postale (lot 10) : lecture seule, saisie par l'étudiant. */}
                            <p className="flex items-start gap-1.5 text-sm text-slate-500 dark:text-slate-400 mt-0.5" data-testid="student-address">
                                <Home className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                                {student.addressLine1 ? (
                                    <span>
                                        {student.addressLine1}
                                        {', '}{[student.postalCode, student.city].filter(Boolean).join(' ')}
                                    </span>
                                ) : (
                                    <span className="italic">{t('address.staff_missing', 'Adresse non renseignée')}</span>
                                )}
                            </p>
                            {/* Code postal (carte des étudiants) : modifiable par l'équipe. */}
                            <StudentPostalCodeField studentId={student.id} postalCode={student.postalCode} department={student.department} />
                            {/* Portfolio (lot 14) : lien donné par l'étudiant, corrigeable par l'équipe (sauf compte anonymisé). */}
                            <StudentPortfolioField studentId={student.id} portfolioUrl={student.portfolioUrl}
                                readOnly={isAnonymizedStudent(student)} />
                            {/* Dernière note de l'équipe (1 à 5) — jamais visible côté étudiant ; détail et historique plus bas. */}
                            {student.latestRating ? (
                                <p className="flex items-center gap-1.5 mt-1 text-xs text-slate-500 dark:text-slate-400"
                                    title={t('dashboard.etudiants.rating.private', 'Jamais visible par l’étudiant')}>
                                    <RatingStars score={student.latestRating} />
                                    <span className="font-semibold">{student.latestRating}/5</span>
                                </p>
                            ) : null}
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 space-y-4">
                    <StudentRatingSection studentId={student.id} />
                    {/* Status badges row */}
                    <div className="flex flex-wrap gap-2">
                        <StudentActivityBadge
                            accountActive={student.accountActive}
                            isActive={student.isActive}
                            lastActivity={student.lastActivity}
                            size="md"
                        />

                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                            student.hasCv
                                ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 border border-teal-100 dark:border-teal-900/30'
                                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                        }`}>
                            <FileText className="h-3.5 w-3.5" />
                            {student.hasCv ? t('dashboard.etudiants.table.cv_deposited') : t('dashboard.etudiants.table.cv_none')}
                        </span>

                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                            student.underContract
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/30'
                                : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                        }`}>
                            <Handshake className="h-3.5 w-3.5" />
                            {student.underContract
                                ? t('dashboard.etudiants.table.under_contract_badge', 'Sous contrat')
                                : t('dashboard.etudiants.detail.not_under_contract', 'Pas sous contrat')}
                        </span>

                        {student.contractNeedsVerification && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-100 dark:border-amber-900/30">
                                <ShieldAlert className="h-3.5 w-3.5" />
                                {t('dashboard.etudiants.table.contract_unverified_badge', 'À vérifier')}
                            </span>
                        )}
                    </div>

                    {/* Basic Info Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Promotion & Year Card with Live Editor */}
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-3 flex flex-col justify-between">
                            <div className="flex items-center justify-between mb-1.5">
                                <p className="text-xs font-semibold text-slate-400 flex items-center gap-1">
                                    <GraduationCap className="h-3.5 w-3.5 text-indigo-500" />
                                    {t('dashboard.etudiants.table.promotion')}
                                </p>
                                {!isEditingPromo && !isAnonymizedStudent(student) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedPromoId(localPromotion?.id ?? '');
                                            setSelectedStudyYear(localStudyYear ?? null);
                                            setIsEditingPromo(true);
                                        }}
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                        title={t('dashboard.etudiants.detail.edit_promotion', 'Modifier')}
                                    >
                                        <Pencil className="h-3 w-3" />
                                        <span>{t('common.edit', 'Modifier')}</span>
                                    </button>
                                )}
                            </div>

                            {isEditingPromo ? (
                                <div className="space-y-2.5 pt-1 animate-fadeIn">
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                            {t('dashboard.promotions.label_name', 'Promotion')}
                                        </label>
                                        <CustomSelect
                                            value={selectedPromoId}
                                            options={promoOptions}
                                            disabled={savingPromo}
                                            searchable={promoOptions.length > 5}
                                            searchPlaceholder={t('dashboard.promotions.placeholder_add_student', 'Rechercher…')}
                                            onChange={(newId) => {
                                                setSelectedPromoId(newId);
                                                const p = promotions?.find((item) => item.id === newId);
                                                if (p?.hasYears && p.availableYears?.length) {
                                                    setSelectedStudyYear(p.availableYears[0]);
                                                } else {
                                                    setSelectedStudyYear(null);
                                                }
                                            }}
                                            className="w-full text-xs"
                                        />
                                    </div>

                                    {selectedPromotion?.hasYears && studyYearOptions.length > 0 ? (
                                        <div>
                                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                                {t('dashboard.promotions.available_years_label', 'Année d\'étude')}
                                            </label>
                                            <CustomSelect
                                                value={selectedStudyYear ? String(selectedStudyYear) : ''}
                                                options={studyYearOptions}
                                                disabled={savingPromo}
                                                onChange={(val) => setSelectedStudyYear(val ? Number(val) : null)}
                                                className="w-full text-xs"
                                            />
                                        </div>
                                    ) : null}

                                    <div className="flex items-center justify-end gap-1.5 pt-1">
                                        <button
                                            type="button"
                                            disabled={savingPromo}
                                            onClick={() => setIsEditingPromo(false)}
                                            className="px-2.5 py-1 rounded-lg text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                            {t('common.cancel', 'Annuler')}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={savingPromo}
                                            onClick={handleSavePromotion}
                                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                            {savingPromo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                                            {t('common.save', 'Enregistrer')}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5 flex-wrap">
                                    <span>{localPromotion?.nom || t('dashboard.etudiants.detail.no_promotion', 'Aucune')}</span>
                                    {localStudyYear && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/40">
                                            {t(`study_years.year_${localStudyYear}`, `${localStudyYear}e année`)}
                                        </span>
                                    )}
                                </p>
                            )}
                        </div>

                        {/* Grade & XP Card */}
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-3">
                            <p className="text-xs font-semibold text-slate-400 mb-1 flex items-center gap-1">
                                <Star className="h-3.5 w-3.5 text-violet-400" />
                                {t('dashboard.etudiants.table.grade_xp').split(' / ')[0]}
                            </p>
                            <p className="text-sm font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                <span>{student.grade?.nom || '—'}</span>
                                <span className="text-xs text-slate-400 font-normal">({student.xpTotal} XP)</span>
                            </p>
                        </div>
                    </div>

                    {/* Applications stats card */}
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-4 space-y-3">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                            {t('dashboard.etudiants.table.applications')}
                        </p>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-2xl font-bold text-slate-805 dark:text-white">
                                    {student.applicationCount}
                                </p>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    {t('dashboard.etudiants.detail.total_applications')}
                                </p>
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                                    {student.staleApplicationCount}
                                </p>
                                <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1">
                                    {student.staleApplicationCount > 0 && <AlertCircle className="h-3 w-3 text-amber-500" />}
                                    {t('dashboard.etudiants.detail.stale_applications')}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Activity tracking */}
                    <div className="flex items-center gap-2 text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <Calendar className="h-3.5 w-3.5 flex-shrink-0" />
                        <span>{t('dashboard.etudiants.detail.last_activity', { date: formatDateTime(student.lastActivity) })}</span>
                    </div>

                    {/* Actions Footer */}
                    {(() => {
                        const isAnonymized = isAnonymizedStudent(student);
                        if (isAnonymized) {
                            return (
                                <div className="flex items-center justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                        <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                                        <span>{t('dashboard.students.anonymized_account', 'Compte anonymisé RGPD (non réactivable)')}</span>
                                    </span>
                                </div>
                            );
                        }
                        if (!onNotify && !onToggleActive && !onDeclareContract && !onAnonymize && !onDelete && !onViewCv) return null;
                        return (
                            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                                {onViewCv && student.hasCv && (
                                    <button
                                        type="button"
                                        onClick={() => { onClose(); onViewCv(student); }}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors cursor-pointer"
                                    >
                                        <FileText className="h-3.5 w-3.5" />
                                        <span>{t('dashboard.etudiants.actions.view_cv', 'Voir CV')}</span>
                                    </button>
                                )}

                                {onDeclareContract && (
                                    <button
                                        type="button"
                                        onClick={() => { onClose(); onDeclareContract(student); }}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                                    >
                                        <Handshake className="h-3.5 w-3.5" />
                                        <span>{t('dashboard.etudiants.actions.declare_contract', 'Déclarer un contrat')}</span>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={() => { onClose(); navigate(`/supervisor/conversations/${student.id}`); }}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors cursor-pointer"
                                >
                                    <MessagesSquare className="h-3.5 w-3.5" />
                                    <span>{t('conversation.staff.open_conversation', 'Conversation')}</span>
                                </button>

                                {/* Compte désactivé : l'écriture est refusée (409), le bouton n'est pas proposé (lot 9). */}
                                {onNotify && student.accountActive !== false && (
                                    <button
                                        type="button"
                                        onClick={() => { onClose(); onNotify(student); }}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                                    >
                                        <Mail className="h-3.5 w-3.5" />
                                        <span>{t('dashboard.etudiants.actions.notify')}</span>
                                    </button>
                                )}

                                {onToggleActive && (
                                    student.accountActive ? (
                                        <button
                                            type="button"
                                            onClick={() => { onClose(); onToggleActive(student); }}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
                                        >
                                            <UserX className="h-3.5 w-3.5" />
                                            <span>{t('dashboard.etudiants.actions.deactivate')}</span>
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => { onClose(); onToggleActive(student); }}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                                        >
                                            <UserCheck className="h-3.5 w-3.5" />
                                            <span>{t('dashboard.etudiants.actions.reactivate_account')}</span>
                                        </button>
                                    )
                                )}

                                {onAnonymize && (
                                    <button
                                        type="button"
                                        onClick={() => { onClose(); onAnonymize(student); }}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        <span>{t('dashboard.etudiants.actions.anonymize')}</span>
                                    </button>
                                )}

                                {onDelete && (
                                    <button
                                        type="button"
                                        onClick={() => { onClose(); onDelete(student); }}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-colors cursor-pointer"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        <span>{t('accounts.delete_confirm', 'Supprimer définitivement')}</span>
                                    </button>
                                )}
                            </div>
                        );
                    })()}
                </div>
            </div>
        </div>
    );
}
