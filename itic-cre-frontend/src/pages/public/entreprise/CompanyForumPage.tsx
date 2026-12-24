import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import { Building2, CalendarDays, Check, Handshake, Loader2, Mail, MapPin, Phone, User, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fieldClass } from '../../../components/basics/fieldStyles';
import { StarStrip } from '../../../components/company/EeStars';
import { STAR_WORDS } from '../../../components/company/starWords';
import { DiagonalReveal, Reveal, WordReveal } from '../../../components/company/motionKit';
import { photo } from '../../../components/company/photos';
import { Photo } from '../../../components/company/Photo';
import type { EePhoto } from '../../../components/company/photos';
import { ErrorSummary, FieldError, TrapField } from '../../../components/company/formErrors';
import {
    checkCompany, checkContactName, checkEmail, checkPhone, errorId, serverError, useFieldErrors, type FieldErrors,
} from '../../../components/company/fieldChecks';
import { errorFeedback, successFeedback, tapFeedback } from '../../../components/company/feedback';
import { fetchCompanyForum, registerCompanyForum } from '../../../api-s/requests/CompanySpaceRequest';
import { FORUM_QUERY_KEY } from '../../../components/company/EeForumAnnounce';
import { forumDateParts } from '../../../components/company/forumDate';
import { useCompanyAccess } from '../../../components/company/useCompanyAccess';
import forumLoop from '../../../assets/entreprise/video/forum-boucle-720.mp4';
import forumLoopPoster from '../../../assets/entreprise/video/forum-boucle-poster.webp';

/** « mercredi 21 avril 2027 » avec la majuscule initiale seule (pas la classe capitalize : elle majusculerait chaque mot). */
const FR_LONG_DATE = (iso: string) => {
    const texte = new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return texte.charAt(0).toUpperCase() + texte.slice(1);
};

/**
 * n° 12 : visuels choisis par Jules et Manu (24/12/2026) à la place des photos d'une seule édition.
 * La boucle muette de 8 s de l'en-tête reste celle des rushes du forum (voir CREDITS-PHOTOS.md).
 */
const FORUM_MEDIA: { photo: EePhoto; captionKey: string; caption: string; crop?: string }[] = [
    { photo: photo('forum-accueil-itic'), captionKey: 'company.forum.media_1', caption: 'À l’accueil, chaque entreprise reçoit son badge.', crop: 'object-left' },
    { photo: photo('forum-badge'), captionKey: 'company.forum.media_2', caption: 'Le badge du Forum de l’alternance ITIC Paris.' },
    { photo: photo('forum-participante'), captionKey: 'company.forum.media_3', caption: 'Une participante montre son badge du forum.' },
    { photo: photo('forum-arrivee'), captionKey: 'company.forum.media_4', caption: 'Une participante récupère son badge à son arrivée.', crop: 'object-left' },
];

/**
 * Vidéo de présentation du forum (3 min 46). Trop lourde pour être servie par le site : elle sera intégrée
 * depuis une plateforme vidéo dès que le Pôle Entreprises aura le lien (adresse « embed », YouTube ou Vimeo).
 * Tant que la valeur est vide, la section n'est pas affichée.
 */
const FORUM_VIDEO_EMBED_URL = '';

type Key = 'company' | 'contactName' | 'email' | 'phone' | 'attendees';
const ID: Record<Key, string> = {
    company: 'forum-company', contactName: 'forum-name', email: 'forum-email', phone: 'forum-phone', attendees: 'forum-attendees',
};

/**
 * Lot 15.7 : page publique du Forum alternance — date, lieu, intérêt pour l'entreprise, et formulaire
 * d'inscription (entrée gratuite). Le serveur répond 404 si le forum est coupé : la page explique alors
 * poliment qu'il n'y a pas d'édition annoncée.
 */
export default function CompanyForumPage() {
    const { t } = useTranslation();
    const { data, isError, isPending } = useQuery({
        queryKey: FORUM_QUERY_KEY, queryFn: fetchCompanyForum, staleTime: 60_000, retry: false,
    });

    if (isPending) return <div className="min-h-[60vh]" aria-hidden="true" />;
    if (isError || !data) {
        return (
            <div className="mx-auto max-w-lg px-6 pb-24 pt-28 text-center sm:pt-40">
                <p className="ee-display ee-display-md">{t('company.forum.off_title', 'Pas d’édition annoncée')}</p>
                <p className="ee-body mt-4 text-[#6e6e73]">
                    {t('company.forum.off_text', 'Le Forum alternance n’a pas de date annoncée pour le moment. Revenez bientôt, ou contactez le Pôle Entreprises.')}
                </p>
                <Link to="/entreprise" viewTransition className="ee-btn ee-btn-primary mt-8">
                    {t('company.forum.back_home', 'Retour à l’accueil')}
                </Link>
            </div>
        );
    }

    return (
        <>
            {/* ─── En-tête : date, lieu, promesse ─────────────────────────────────── */}
            <section className="ee-night relative overflow-hidden px-6 pb-12 pt-14 sm:pb-16 sm:pt-28">
                <div className="absolute inset-0" aria-hidden="true">
                    <Photo photo={photo('forum-affluence')} eager sizes="100vw" />
                    <ForumLoop />
                    {/* n° 10 : la vidéo reste, mais assombrie — la date et le bouton passent d'abord. */}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#05070d]/95 via-[#0b1b3a]/85 to-[#0b1b3a]/75" />
                </div>
                <div className="relative mx-auto max-w-5xl">
                    <Reveal><p className="ee-serif ee-star text-lg text-[#8fb0ff]">{t('company.forum.kicker', 'Événement')}</p></Reveal>
                    {/* La date d'abord, en très grand (demande de Jules) : c'est ce que l'entreprise doit retenir. */}
                    <Reveal index={1}>
                        <ForumBigDate iso={data.date} />
                    </Reveal>
                    <h1 className="ee-display ee-display-md mt-5 text-white">
                        <WordReveal text={data.title} delay={0.15} />
                    </h1>
                    <Reveal index={2}>
                        <p className="mt-4 flex items-center gap-2 text-lg font-semibold text-white">
                            <MapPin className="h-5 w-5 text-[#8fb0ff]" aria-hidden="true" />{data.place}
                        </p>
                    </Reveal>
                    {/* n° 8 et 9 : plus de texte de présentation, un gros bouton et la gratuité. */}
                    {data.registrationOpen && (
                        <Reveal index={3} className="mt-7">
                            <a href="#inscription" onClick={tapFeedback} className="ee-btn ee-btn-primary ee-btn-glow" data-testid="forum-cta">
                                {t('company.forum.register_cta_full', 'S’inscrire au forum de l’alternance')}
                            </a>
                            <p className="mt-4 text-lg font-semibold text-white">
                                {t('company.forum.free', 'Inscription gratuite pour les entreprises')}
                            </p>
                        </Reveal>
                    )}
                </div>
            </section>
            <StarStrip words={STAR_WORDS} />

            {/* ─── Pourquoi venir ─────────────────────────────────────────────────── */}
            <section className="bg-white py-16 sm:py-24">
                <div className="mx-auto grid max-w-6xl gap-6 px-6 md:grid-cols-3">
                    {[
                        { icon: Users, title: t('company.forum.b1', 'Tous les candidats, le même jour'), text: t('company.forum.b1_text', 'Les étudiants du BTS au Mastère viennent avec leur CV : vous rencontrez en quelques heures des profils que vous mettriez des semaines à voir en entretien.') },
                        { icon: Handshake, title: t('company.forum.b2', 'Un stand à votre nom'), text: t('company.forum.b2_text', 'Vous présentez vos postes, l’équipe du Pôle Entreprises oriente vers votre stand les candidats des formations qui vous intéressent.') },
                        { icon: CalendarDays, title: t('company.forum.b3', 'Gratuit, sur inscription'), text: t('company.forum.b3_text', 'L’entrée est gratuite pour les entreprises : il suffit de vous inscrire pour qu’un stand vous attende le jour J.') },
                    ].map((item, i) => (
                        <Reveal key={item.title} index={i} className="rounded-[1.75rem] bg-[#f5f5f7] p-8">
                            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#3f74ff] text-white">
                                <item.icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <h2 className="mt-5 text-xl font-bold tracking-tight">{item.title}</h2>
                            <p className="ee-body mt-2 text-[#6e6e73]">{item.text}</p>
                        </Reveal>
                    ))}
                </div>
            </section>

            {/* ─── Visuels (photos / vidéos fournies par l'école ; rien si vide) ──── */}
            {FORUM_MEDIA.length > 0 && (
                <section className="bg-[#f5f5f7] py-12 sm:py-16" data-testid="forum-media">
                    <div className="mx-auto max-w-6xl px-6">
                        <Reveal><p className="ee-kicker">{t('company.forum.media_kicker', 'Sur place')}</p></Reveal>
                        <Reveal index={1}><h2 className="ee-title mt-3">{t('company.forum.media_title', 'Le forum, en images.')}</h2></Reveal>
                        {/* n° 11 : quatre petites photos sur une seule ligne (sur téléphone, la ligne se fait glisser). */}
                        <ul className="mt-8 flex snap-x gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0">
                            {FORUM_MEDIA.map((m) => (
                                <li key={m.photo.name} className="w-[62%] shrink-0 snap-start sm:w-auto">
                                    <DiagonalReveal panelClassName="bg-[#f5f5f7]" className="aspect-[4/3] rounded-2xl">
                                        <Photo photo={m.photo} alt={t(m.captionKey, m.caption)} sizes="(min-width: 640px) 25vw, 62vw" className={m.crop} />
                                    </DiagonalReveal>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>
            )}

            {/* ─── Vidéo de présentation (affichée seulement quand le lien est connu) ─ */}
            {FORUM_VIDEO_EMBED_URL && (
                <section className="bg-white py-16 sm:py-24" data-testid="forum-video">
                    <div className="mx-auto max-w-5xl px-6">
                        <Reveal><p className="ee-kicker">{t('company.forum.video_kicker', 'En vidéo')}</p></Reveal>
                        <Reveal index={1}><h2 className="ee-title mt-3">{t('company.forum.video_title', 'Le forum raconté par ceux qui le font.')}</h2></Reveal>
                        <div className="mt-10 aspect-video overflow-hidden rounded-[2rem] bg-black">
                            <iframe src={FORUM_VIDEO_EMBED_URL} title={t('company.forum.video_title', 'Le forum raconté par ceux qui le font.')}
                                className="h-full w-full" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen"
                                referrerPolicy="strict-origin-when-cross-origin" />
                        </div>
                    </div>
                </section>
            )}

            {/* ─── Inscription ────────────────────────────────────────────────────── */}
            <section id="inscription" className="scroll-mt-24 bg-white py-16 sm:py-24">
                <div className="mx-auto max-w-2xl px-6">
                    {data.registrationOpen ? (
                        <ForumForm forumDate={data.date} place={data.place} />
                    ) : (
                        <div className="rounded-[1.75rem] bg-[#f5f5f7] p-8 text-center" data-testid="forum-closed">
                            <h2 className="ee-title">{t('company.forum.closed_title', 'Les inscriptions sont closes')}</h2>
                            <p className="ee-body mt-3 text-[#6e6e73]">
                                {t('company.forum.closed_text', 'Cette édition du forum est passée. La prochaine sera annoncée ici — en attendant, nos candidats restent consultables en ligne.')}
                            </p>
                            <Link to="/entreprise/candidats" viewTransition onClick={tapFeedback} className="ee-btn ee-btn-primary mt-6">
                                {t('company.home.cta', 'Voir nos candidats')}
                            </Link>
                        </div>
                    )}
                </div>
            </section>
        </>
    );
}

/** Formulaire d'inscription (vouvoiement, champ piège, messages d'erreur par champ comme partout). */
function ForumForm({ forumDate, place }: { forumDate: string; place: string }) {
    const { t } = useTranslation();
    const { data: access } = useCompanyAccess();
    const known = access?.active ? access : null;
    const [company, setCompany] = useState(known?.companyName ?? '');
    const [contactName, setContactName] = useState(known?.contactName ?? '');
    const [jobTitle, setJobTitle] = useState('');
    const [email, setEmail] = useState(known?.email ?? '');
    const [phone, setPhone] = useState(known?.phone ?? '');
    const [attendees, setAttendees] = useState('1');
    const [sectors, setSectors] = useState('');
    const [message, setMessage] = useState('');
    const [prefilled, setPrefilled] = useState(!!known);
    // L'accès peut arriver après l'affichage : préremplissage une seule fois, sans écraser la saisie.
    if (known && !prefilled) {
        setPrefilled(true);
        if (!company) setCompany(known.companyName ?? '');
        if (!contactName) setContactName(known.contactName ?? '');
        if (!email) setEmail(known.email ?? '');
        if (!phone) setPhone(known.phone ?? '');
    }
    const [trap, setTrap] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [generalError, setGeneralError] = useState<string | null>(null);
    const openedAt = useRef(0);
    useEffect(() => {
        if (!openedAt.current) openedAt.current = Date.now();
    }, []);
    const { errors, summaryCount, touch, submitCheck } = useFieldErrors<Key>();

    const checkAttendees = (value: string) => {
        const n = Number(value);
        return Number.isInteger(n) && n >= 1 && n <= 20
            ? null
            : t('company.forum.err_attendees', 'Indiquez combien de personnes viendront (entre 1 et 20)');
    };

    const allErrors = (): FieldErrors<Key> => ({
        company: checkCompany(company) ?? undefined,
        contactName: checkContactName(contactName) ?? undefined,
        email: checkEmail(email) ?? undefined,
        phone: checkPhone(phone) ?? undefined,
        attendees: checkAttendees(attendees) ?? undefined,
    });

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (sending) return;
        tapFeedback();
        if (!submitCheck(allErrors(), ['company', 'contactName', 'email', 'phone', 'attendees'], (f) => ID[f])) {
            errorFeedback();
            return;
        }
        setSending(true);
        setGeneralError(null);
        try {
            await registerCompanyForum({
                company, contactName, jobTitle: jobTitle || undefined, email, phone: phone || undefined,
                attendees: Number(attendees), sectors: sectors || undefined, message: message || undefined,
                website: trap, formElapsedMs: Date.now() - openedAt.current,
            });
            successFeedback(t('company.forum.sent_title', 'Votre inscription est enregistrée'));
            setSent(true);
        } catch (err) {
            // 409 : déjà inscrit avec cet e-mail, ou inscriptions closes — message clair, pas de 2e ligne côté serveur.
            const key = (err as { response?: { data?: { messageKey?: string } } })?.response?.data?.messageKey;
            const mapped = key === 'company-forum-already-registered'
                ? { message: t('company.forum.err_duplicate', 'Cette adresse e-mail est déjà inscrite au forum : vous recevrez toutes les informations par e-mail.') }
                : key === 'company-forum-closed'
                    ? { message: t('company.forum.err_closed', 'Les inscriptions à cette édition du forum sont closes.') }
                    : serverError(err, t('company.forum.error', 'Votre inscription n’a pas pu être envoyée. Merci de réessayer.'));
            setGeneralError(mapped.message);
            errorFeedback(mapped.message);
        } finally {
            setSending(false);
        }
    };

    if (sent) {
        return (
            <div className="flex flex-col items-center gap-3 rounded-[1.75rem] bg-[#f5f5f7] p-8 text-center" data-testid="forum-sent">
                <motion.span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#3f74ff] text-white"
                    initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
                    <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />
                </motion.span>
                <p className="text-lg font-bold tracking-tight">{t('company.forum.sent_title', 'Votre inscription est enregistrée')}</p>
                <p className="text-sm text-[#6e6e73]">
                    {t('company.forum.sent_text', 'Un e-mail de confirmation part à l’adresse indiquée, avec la date, le lieu et le récapitulatif. À bientôt au forum !')}
                </p>
                <p className="flex items-center gap-2 text-sm font-semibold text-[#1d1d1f]">
                    <CalendarDays className="h-4 w-4 text-[#3f74ff]" aria-hidden="true" />
                    <span>{FR_LONG_DATE(forumDate)}</span>
                    <span aria-hidden="true">·</span>
                    <MapPin className="h-4 w-4 text-[#3f74ff]" aria-hidden="true" />{place}
                </p>
            </div>
        );
    }

    return (
        <>
            <Reveal><p className="ee-kicker">{t('company.forum.register_cta_full', 'S’inscrire au forum de l’alternance')}</p></Reveal>
            <Reveal index={1}><h2 className="ee-title mt-3">{t('company.forum.form_title', 'Réservez votre stand.')}</h2></Reveal>
            <Reveal index={2}>
                <p className="ee-body mt-3 text-[#6e6e73]">
                    {t('company.forum.form_text', 'L’entrée est gratuite. L’équipe du Pôle Entreprises vous confirme votre stand par e-mail.')}
                </p>
            </Reveal>
            <form onSubmit={submit} className="mt-8 space-y-4" noValidate data-testid="forum-form">
                <ErrorSummary count={summaryCount} />
                {generalError && <p className="text-sm font-semibold text-rose-600" role="alert">{generalError}</p>}
                <Field id={ID.company} label={t('company.request.company', 'Entreprise')} required error={errors.company}>
                    <IconField icon={<Building2 className="h-4 w-4" />}>
                        <input id={ID.company} className={fieldClass(!!errors.company)} value={company} maxLength={150} autoComplete="organization"
                            aria-invalid={!!errors.company} aria-describedby={errors.company ? errorId(ID.company) : undefined}
                            onChange={(e) => setCompany(e.target.value)} onBlur={() => touch('company', checkCompany(company))} />
                    </IconField>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id={ID.contactName} label={t('company.request.name', 'Nom')} required error={errors.contactName}>
                        <IconField icon={<User className="h-4 w-4" />}>
                            <input id={ID.contactName} className={fieldClass(!!errors.contactName)} value={contactName} maxLength={150} autoComplete="name"
                                aria-invalid={!!errors.contactName} aria-describedby={errors.contactName ? errorId(ID.contactName) : undefined}
                                onChange={(e) => setContactName(e.target.value)} onBlur={() => touch('contactName', checkContactName(contactName))} />
                        </IconField>
                    </Field>
                    <Field id="forum-job" label={t('company.forum.job_title', 'Fonction (facultatif)')}>
                        <input id="forum-job" className={fieldClass(false)} value={jobTitle} maxLength={150} autoComplete="organization-title"
                            onChange={(e) => setJobTitle(e.target.value)} />
                    </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id={ID.email} label={t('company.request.email', 'E-mail')} required error={errors.email}>
                        <IconField icon={<Mail className="h-4 w-4" />}>
                            <input id={ID.email} type="email" className={fieldClass(!!errors.email)} value={email} maxLength={254} autoComplete="email"
                                aria-invalid={!!errors.email} aria-describedby={errors.email ? errorId(ID.email) : undefined}
                                onChange={(e) => setEmail(e.target.value)} onBlur={() => touch('email', checkEmail(email))} />
                        </IconField>
                    </Field>
                    <Field id={ID.phone} label={t('company.request.phone', 'Téléphone (facultatif)')} error={errors.phone}>
                        <IconField icon={<Phone className="h-4 w-4" />}>
                            <input id={ID.phone} type="tel" className={fieldClass(!!errors.phone)} value={phone} maxLength={30} autoComplete="tel"
                                aria-invalid={!!errors.phone} aria-describedby={errors.phone ? errorId(ID.phone) : undefined}
                                onChange={(e) => setPhone(e.target.value)} onBlur={() => touch('phone', checkPhone(phone))} />
                        </IconField>
                    </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id={ID.attendees} label={t('company.forum.attendees', 'Personnes présentes')} required error={errors.attendees}>
                        <IconField icon={<Users className="h-4 w-4" />}>
                            <input id={ID.attendees} type="number" min={1} max={20} className={fieldClass(!!errors.attendees)} value={attendees}
                                aria-invalid={!!errors.attendees} aria-describedby={errors.attendees ? errorId(ID.attendees) : undefined}
                                onChange={(e) => setAttendees(e.target.value)} onBlur={() => touch('attendees', checkAttendees(attendees))} />
                        </IconField>
                    </Field>
                    <Field id="forum-sectors" label={t('company.forum.sectors', 'Profils recherchés (facultatif)')}>
                        <input id="forum-sectors" className={fieldClass(false)} value={sectors} maxLength={500}
                            placeholder={t('company.forum.sectors_hint', 'Ex. : développement, comptabilité…')}
                            onChange={(e) => setSectors(e.target.value)} />
                    </Field>
                </div>
                <Field id="forum-message" label={t('company.forum.message', 'Message (facultatif)')}>
                    <textarea id="forum-message" className={`${fieldClass(false, false)} min-h-24 resize-y`} value={message} maxLength={2000}
                        onChange={(e) => setMessage(e.target.value)} />
                </Field>
                <TrapField value={trap} onChange={setTrap} />
                <p className="text-xs text-[#86868b]">
                    {t('company.forum.privacy', 'Vos coordonnées servent uniquement à organiser votre venue au forum. Elles sont supprimées un an après l’événement.')}
                </p>
                <button type="submit" disabled={sending}
                    className="ee-btn ee-btn-primary w-full !text-[15px] disabled:opacity-60">
                    {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {t('company.forum.submit', 'Réserver mon stand')}
                </button>
            </form>
        </>
    );
}

function Field({ id, label, required = false, error, children }: {
    id: string; label: string; required?: boolean; error?: string | null; children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="block text-sm font-medium text-[#1d1d1f]">
                {label} {required && <span className="text-rose-500">*</span>}
            </label>
            {children}
            <FieldError id={errorId(id)} message={error} />
        </div>
    );
}

function IconField({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <div className="group relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#3f74ff]">{icon}</span>
            {children}
        </div>
    );
}

const prefersReducedMotion = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Boucle muette de 8 s (rushes du forum) derrière l'en-tête. Décorative : aucun son, aucune commande.
 * Coupée si l'utilisateur demande moins d'animations ; la photo reste alors seule (même cadrage).
 */
function ForumLoop() {
    const [reduced, setReduced] = useState(() => prefersReducedMotion());
    useEffect(() => {
        if (typeof window.matchMedia !== 'function') return;
        const query = window.matchMedia('(prefers-reduced-motion: reduce)');
        const onChange = () => setReduced(query.matches);
        query.addEventListener?.('change', onChange);
        return () => query.removeEventListener?.('change', onChange);
    }, []);
    if (reduced) return null;
    return (
        <video className="ee-photo absolute inset-0 h-full w-full object-cover" src={forumLoop} poster={forumLoopPoster}
            autoPlay muted loop playsInline preload="metadata" data-testid="forum-loop" tabIndex={-1} />
    );
}

/**
 * Date du forum en format « affiche » : jour géant, mois en capitales, jour de la semaine et année.
 * Le texte complet (« Mercredi 21 avril 2027 ») reste lisible tel quel par les lecteurs d'écran.
 */
function ForumBigDate({ iso }: { iso: string }) {
    const p = forumDateParts(iso);
    return (
        <p className="m-0 mt-4 flex flex-wrap items-end gap-x-5 gap-y-2 text-white" data-testid="forum-date">
            <span className="flex items-end gap-4">
                <span className="ee-display text-[clamp(6rem,19vw,11.5rem)] leading-[0.78] tracking-tight">{p.day}</span>
                <span className="pb-2">
                    <span className="ee-display block text-[clamp(2.6rem,7.5vw,5rem)] uppercase leading-[0.85]">{p.month}</span>
                    <span className="mt-2 flex items-center gap-2 text-lg font-semibold text-[#8fb0ff] sm:text-xl">
                        <CalendarDays className="h-5 w-5" aria-hidden="true" />
                        {p.weekday} · {p.year}
                    </span>
                </span>
            </span>
            <span className="sr-only">{FR_LONG_DATE(iso)}</span>
        </p>
    );
}
