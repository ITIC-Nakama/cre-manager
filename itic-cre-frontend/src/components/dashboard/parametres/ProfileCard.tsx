import { useState, useRef, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MyFormationStat } from '../../student/MyFormationButton';
import { Loader2, Camera, Star, Zap, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useUserStore } from '../../../store/UserStore';
import { Role } from '../../../types/models/Auth';
import {
  useMyProfile,
  useUpdateProfile,
  useUploadProfilePicture,
  useConfirmEmailChange,
  useCancelEmailChange,
  useResendEmailChangeOtp,
} from '../../../hooks/useAuth';
import { useMyDashboardSummary } from '../../../hooks/useStudentDashboard';
import { usePromotions } from '../../../hooks/usePromotions';
import { formatPromotionLabel } from '../../../utils/promotionUtils';
import UserAvatar from '../../shared/UserAvatar';
import CustomSelect, { type SelectOption } from '../../basics/CustomSelect';
import EmailChangeOtpModal from './EmailChangeOtpModal';

export default function ProfileCard() {
  const { t } = useTranslation();
  const user = useUserStore((state) => state.user);
  const setUser = useUserStore((state) => state.setUser);
  const updateProfileMutation = useUpdateProfile();
  const uploadPictureMutation = useUploadProfilePicture();
  const confirmEmailChangeMutation = useConfirmEmailChange();
  const cancelEmailChangeMutation = useCancelEmailChange();
  const resendOtpMutation = useResendEmailChangeOtp();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const isStudent = user?.role === Role.STUDENT;
  const isAdvisor = user?.role === Role.ADVISOR;
  const { data: dashboardSummary } = useMyDashboardSummary(isStudent);
  const { data: promotions } = usePromotions();
  // Le numero de telephone peut avoir ete renseigne ailleurs (ex : par l'equipe)
  // sans passer par ce composant — le store Zustand ne le saurait pas, d'ou cette lecture fraiche.
  const { data: myProfile } = useMyProfile();

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle ?? '');
  const [promotionId, setPromotionId] = useState(user?.promotion?.id ?? '');
  const [studyYear, setStudyYear] = useState<number | null>(user?.studyYear ?? null);
  const [uploadingPicture, setUploadingPicture] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);

  useEffect(() => {
    setFirstName(user?.firstName ?? '');
    setLastName(user?.lastName ?? '');
    setEmail(user?.email ?? '');
    setJobTitle(user?.jobTitle ?? '');
    setPromotionId(user?.promotion?.id ?? '');
    setStudyYear(user?.studyYear ?? null);
  }, [user]);

  useEffect(() => {
    setPhoneNumber(myProfile?.phoneNumber ?? '');
  }, [myProfile]);

  const selectedPromotion = useMemo(() => {
    return promotions?.find((p) => p.id === promotionId);
  }, [promotions, promotionId]);

  const promoOptions: SelectOption[] = useMemo(() => {
    return [
      { value: '', label: t('dashboard.etudiants.detail.no_promotion', '— Aucune promotion —') },
      ...(promotions ?? []).map((p) => ({
        value: p.id,
        label: formatPromotionLabel(p),
      })),
    ];
  }, [promotions, t]);

  const studyYearOptions: SelectOption[] = useMemo(() => {
    if (!selectedPromotion?.hasYears || !selectedPromotion.availableYears?.length) return [];
    return selectedPromotion.availableYears.map((yr) => ({
      value: String(yr),
      label: t(`study_years.year_${yr}`, `${yr}e année`),
    }));
  }, [selectedPromotion, t]);

  if (!user) return null;

  const hasChanges =
    firstName !== user.firstName ||
    lastName !== user.lastName ||
    email !== user.email ||
    phoneNumber !== (myProfile?.phoneNumber ?? '') ||
    (isAdvisor && jobTitle !== (user.jobTitle ?? '')) ||
    (isStudent &&
      (promotionId !== (user.promotion?.id ?? '') || studyYear !== (user.studyYear ?? null)));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await updateProfileMutation.mutateAsync({
        firstName,
        lastName,
        email,
        phoneNumber,
        jobTitle: isAdvisor ? jobTitle : undefined,
        promotionId: isStudent ? (promotionId || undefined) : undefined,
        studyYear: isStudent && selectedPromotion?.hasYears && studyYear ? studyYear : undefined,
      });

      const selectedPromo = promotions?.find((p) => p.id === promotionId);

      setPhoneNumber(updated.phoneNumber ?? phoneNumber);
      setUser({
        ...user,
        firstName: updated.firstName ?? firstName,
        lastName: updated.lastName ?? lastName,
        email: updated.email ?? email,
        phoneNumber: updated.phoneNumber ?? phoneNumber,
        profilePicture: updated.profilePicture ?? user.profilePicture,
        jobTitle: updated.jobTitle ?? user.jobTitle,
        pendingEmail: updated.pendingEmail ?? null,
        promotion: isStudent
          ? selectedPromo
            ? {
                id: selectedPromo.id,
                name: selectedPromo.name,
                year: selectedPromo.year ?? undefined,
                hasYears: selectedPromo.hasYears,
                availableYears: selectedPromo.availableYears,
              }
            : null
          : user.promotion,
        studyYear: isStudent && selectedPromo?.hasYears ? studyYear : null,
      });

      if (updated.pendingEmail) {
        setShowOtpModal(true);
        toast.info(t('dashboard.parametres.profile.toast_otp_sent', `Un code OTP a été envoyé à ${updated.pendingEmail}.`));
      } else {
        toast.success(t('dashboard.parametres.profile.toast_updated', 'Profil mis à jour avec succès !'));
      }
    } catch (err: any) {
      console.error(err);
      if (err.response?.data?.messageKey === 'email-already-in-use') {
        toast.error(t('auth.register.email_exists', 'Cet e-mail est déjà utilisé.'));
      } else {
        toast.error(t('dashboard.parametres.profile.toast_update_error', 'Erreur lors de la mise à jour du profil.'));
      }
    }
  };

  const handleConfirmOtp = async (code: string) => {
    try {
      const updated = await confirmEmailChangeMutation.mutateAsync(code);
      setUser({ ...user, email: updated.email, pendingEmail: null });
      setEmail(updated.email);
      setShowOtpModal(false);
      toast.success(t('dashboard.parametres.profile.toast_email_confirmed', 'Adresse e-mail mise à jour avec succès !'));
    } catch (err) {
      console.error(err);
      toast.error(t('auth.otp.invalid', 'Code OTP invalide ou expiré.'));
    }
  };

  const handleCancelPending = async () => {
    try {
      await cancelEmailChangeMutation.mutateAsync();
      setUser({ ...user, pendingEmail: null });
      setEmail(user.email);
      setShowOtpModal(false);
      toast.info(t('dashboard.parametres.profile.toast_email_change_cancelled', 'Demande de modification annulée.'));
    } catch (err) {
      console.error(err);
    }
  };

  const handleResendOtp = async () => {
    try {
      await resendOtpMutation.mutateAsync();
      toast.success(t('auth.otp.resent', 'Un nouveau code OTP a été envoyé.'));
    } catch (err) {
      console.error(err);
      toast.error(t('auth.otp.resend_failed', "Échec de l'envoi du code."));
    }
  };

  const handlePictureChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPicture(true);
    try {
      const { profilePictureUrl } = await uploadPictureMutation.mutateAsync(file);
      setUser({ ...user, profilePicture: profilePictureUrl });
      toast.success(t('dashboard.parametres.profile.toast_picture_updated', 'Photo de profil mise à jour avec succès !'));
    } catch (err) {
      console.error(err);
      toast.error(t('dashboard.parametres.profile.toast_picture_error', 'Erreur lors de la mise à jour de la photo de profil.'));
    } finally {
      setUploadingPicture(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('dashboard.parametres.profile.title')}</h2>

      <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-5 flex flex-col gap-5">
        {user.pendingEmail && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fadeIn">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  {t('dashboard.parametres.profile.pending_email_title', "Changement d'adresse e-mail en attente")}
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                  {t('dashboard.parametres.profile.pending_email_desc', 'Un code OTP a été envoyé à')} <span className="font-bold underline">{user.pendingEmail}</span>.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setShowOtpModal(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {t('dashboard.parametres.profile.btn_enter_otp', 'Saisir le code')}
              </button>
              <button
                type="button"
                onClick={handleCancelPending}
                disabled={cancelEmailChangeMutation.isPending}
                className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30 text-xs font-medium transition-colors cursor-pointer"
              >
                {t('dashboard.parametres.profile.btn_cancel', 'Annuler')}
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-4">
          <div className="relative">
            <UserAvatar onClick={() => fileInputRef.current?.click()} profilePicture={user.profilePicture} firstName={user.firstName} lastName={user.lastName} className="h-16 w-16" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingPicture}
              className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              title={t('dashboard.parametres.profile.change_picture')}
            >
              {uploadingPicture ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePictureChange} className="hidden" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{user.firstName} {user.lastName}</p>
            <p className="text-xs text-slate-400">{user.email}</p>
          </div>
        </div>

        {/* Bloc de texte a deux lignes a droite de l'icone — sa hauteur n'est jamais bridee
          * par une seule ligne de texte a cote. Chips a largeur de contenu, pas etirees. */}
        {isStudent && dashboardSummary && (
          <div className="flex flex-wrap gap-2.5">
            <div className="inline-flex items-center gap-2.5 h-16 pl-2.5 pr-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/40">
              <span className="flex items-center justify-center h-11 w-11 text-4xl leading-none shrink-0">
                {dashboardSummary.gamification.grade.icone}
              </span>
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-500/70 dark:text-amber-500/60">
                  {t('dashboard.parametres.profile.stat_grade_label', 'Grade')}
                </span>
                <span className="text-sm font-bold text-amber-700 dark:text-amber-400">
                  {dashboardSummary.gamification.grade.nom}
                </span>
              </div>
            </div>
            {/* Lot 15.9 : « Ma fiche formation », juste après le grade. */}
            <MyFormationStat />
            <div className="inline-flex items-center gap-2.5 h-16 pl-2.5 pr-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40">
              <Zap className="h-8 w-8 text-indigo-600 dark:text-indigo-400 shrink-0" strokeWidth={2} />
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-500/70 dark:text-indigo-500/60">
                  {t('dashboard.parametres.profile.stat_xp_label', 'Expérience')}
                </span>
                <span className="text-sm font-bold text-indigo-700 dark:text-indigo-400">
                  {dashboardSummary.gamification.xpTotal} XP
                </span>
              </div>
            </div>
            <div className="inline-flex items-center gap-2.5 h-16 pl-2.5 pr-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40">
              <Star className="h-8 w-8 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={2} />
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-500/70 dark:text-emerald-500/60">
                  {t('dashboard.parametres.profile.stat_rank_label', 'Classement')}
                </span>
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  #{dashboardSummary.ranking.rank} / {dashboardSummary.ranking.totalStudents}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              {t('dashboard.parametres.profile.label_first_name')} <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={50}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              {t('dashboard.parametres.profile.label_last_name')} <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={50}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            {t('dashboard.parametres.profile.label_email', 'Adresse email')} <span className="text-rose-500">*</span>
          </label>
          <input
            type="email"
            required
            maxLength={100}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            {t('dashboard.parametres.profile.label_phone', 'Numéro de téléphone')}
          </label>
          <input
            type="tel"
            pattern="^$|\+?[0-9]{7,15}"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="06 12 34 56 78"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-white"
          />
          <p className="text-xs text-slate-400 mt-1">
            {t('dashboard.parametres.profile.phone_hint', 'Utilisé par votre conseiller pour vous recontacter si vous nous contactez.')}
          </p>
        </div>

        {/* Student: Promotion & Study Year Selector */}
        {isStudent && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                {t('dashboard.promotions.label_name', 'Promotion')}
              </label>
              <CustomSelect
                value={promotionId}
                options={promoOptions}
                searchable={promoOptions.length > 5}
                searchPlaceholder={t('dashboard.etudiants.promotion_search_placeholder', 'Rechercher une promotion…')}
                onChange={(val) => {
                  setPromotionId(val);
                  const p = promotions?.find((item) => item.id === val);
                  if (p?.hasYears && p.availableYears?.length) {
                    setStudyYear(p.availableYears[0]);
                  } else {
                    setStudyYear(null);
                  }
                }}
                className="w-full text-xs"
              />
            </div>

            {selectedPromotion?.hasYears && studyYearOptions.length > 0 && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  {t('dashboard.promotions.available_years_label', "Niveau d'année d'étude")}
                </label>
                <CustomSelect
                  value={studyYear ? String(studyYear) : ''}
                  options={studyYearOptions}
                  onChange={(val) => setStudyYear(val ? Number(val) : null)}
                  className="w-full text-xs"
                />
              </div>
            )}
          </div>
        )}

        {isAdvisor && (
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              {t('dashboard.parametres.profile.label_job_title')}
            </label>
            <input
              type="text"
              maxLength={120}
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder={t('dashboard.parametres.profile.placeholder_job_title')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-white"
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!hasChanges || updateProfileMutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-sm font-semibold transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {updateProfileMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('dashboard.parametres.profile.btn_save')}
          </button>
        </div>
      </form>

      {/* OTP Verification Modal */}
      <EmailChangeOtpModal
        isOpen={showOtpModal}
        pendingEmail={user.pendingEmail ?? ''}
        isConfirming={confirmEmailChangeMutation.isPending}
        isResending={resendOtpMutation.isPending}
        onClose={() => setShowOtpModal(false)}
        onConfirm={handleConfirmOtp}
        onResend={handleResendOtp}
      />
    </div>
  );
}
