import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, BadgeCheck, ChevronDown, FileCheck2, Inbox, MailCheck, ShieldCheck, Sparkles, UserRoundSearch } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LEVEL_LABEL, levelColor } from '../../../components/company/levelColors';
import { CountUp, DiagonalReveal, Reveal, WordReveal } from '../../../components/company/motionKit';
import { EASE } from '../../../components/company/motion';
import { photo } from '../../../components/company/photos';
import { Photo } from '../../../components/company/Photo';
import { tapFeedback } from '../../../components/company/feedback';
import { useCompanyDirectory } from './useCompanyDirectory';

/** Employeurs cités publiquement par ITIC Paris sur son site (iticparis.com, « Ils nous font confiance »). */
const EMPLOYERS = ['Air France', 'SNCF', 'Leroy Merlin', 'McDonald’s France', 'Schlumberger', 'Neopost', 'Abbott', 'Expectra', 'Aviva'];

/**
 * /entreprise — ouverture cinématique de la vitrine : grand titre mot par mot, photo du campus dévoilée en
 * diagonale, chiffres qui comptent, puis un défilement qui raconte une histoire (étudiants, fonctionnement,
 * ce que l'entreprise obtient, employeurs). Les textes du héros restent ceux des Réglages du back-office.
 */
export default function CompanyHomePage() {
    const { t } = useTranslation();
    const { data } = useCompanyDirectory();
    const heroRef = useRef<HTMLElement>(null);
    const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
    const parallaxY = useTransform(scrollYProgress, [0, 1], ['0%', '16%']);

    // Le héros (photo plein écran) se rend sans attendre l'annuaire : la photo — l'élément le plus grand de
    // l'écran (LCP) — part au réseau tout de suite au lieu d'attendre la réponse de l'API. Les textes et les
    // sections suivantes arrivent avec les données.
    const programs = data ? data.levels.flatMap((l) => l.domains.flatMap((d) => d.programs)) : [];
    const totalCv = programs.reduce((sum, p) => sum + p.cvCount, 0);
    const domainCount = data ? new Set(data.levels.flatMap((l) => l.domains.map((d) => d.domain))).size : 0;

    return (
        <>
            {/* ─── 1. Ouverture : photo du campus plein écran, titre mot par mot ─── */}
            <section ref={heroRef} aria-busy={data ? undefined : true}
                className="ee-night relative flex min-h-[100svh] items-end overflow-hidden sm:items-center">
                <motion.div className="absolute inset-0 will-change-transform" style={{ y: parallaxY }} aria-hidden="true">
                    <Photo photo={photo('campus-facade')} eager sizes="100vw" className="scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />
                </motion.div>
                {/* Pans sombres qui balaient la photo en diagonale à l'arrivée. */}
                <motion.span aria-hidden="true" className="absolute inset-y-[-25%] left-[-35%] w-[95%] bg-[#060608] will-change-transform"
                    style={{ rotate: -10 }} initial={{ x: '0%' }} animate={{ x: '-135%' }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 }} />
                <motion.span aria-hidden="true" className="absolute inset-y-[-25%] right-[-35%] w-[115%] bg-[#060608] will-change-transform"
                    style={{ rotate: -10 }} initial={{ x: '0%' }} animate={{ x: '145%' }} transition={{ duration: 0.95, ease: EASE, delay: 0.18 }} />

                <div className="relative mx-auto w-full max-w-6xl px-6 pb-28 pt-32 sm:py-40">
                    {data ? (
                        <>
                            <motion.p className="ee-kicker" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.5, ease: EASE, delay: 0.35 }}>
                                ITIC Paris · {t('company.title', 'Espace Entreprise')}
                            </motion.p>
                            <h1 className="ee-hero-title mt-4 max-w-4xl text-white">
                                <WordReveal text={data.texts.homeTitle} delay={0.45} />
                            </h1>
                            {data.texts.homeIntro && (
                                <motion.p className="ee-subtitle mt-6 max-w-2xl text-[#d6d6db]"
                                    initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.6, ease: EASE, delay: 0.9 }}>
                                    {data.texts.homeIntro}
                                </motion.p>
                            )}
                            <motion.div className="mt-9 flex flex-wrap items-center gap-3"
                                initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.6, ease: EASE, delay: 1.05 }}>
                                <Link to="/entreprise/candidats" viewTransition onClick={tapFeedback} className="ee-btn ee-btn-primary">
                                    {t('company.home.cta', 'Voir nos candidats')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                </Link>
                                <Link to="/entreprise/comment-ca-marche" viewTransition onClick={tapFeedback} className="ee-btn ee-btn-quiet">
                                    {t('company.nav.how', 'Comment ça marche')}
                                </Link>
                            </motion.div>
                        </>
                    ) : (
                        <div className="max-w-2xl space-y-5" aria-label={t('company.loading', 'Chargement de l’Espace entreprise')}>
                            <div className="ee-skeleton h-6 w-44 opacity-40" />
                            <div className="ee-skeleton h-20 w-full opacity-40" />
                            <div className="ee-skeleton h-6 w-80 max-w-full opacity-30" />
                        </div>
                    )}
                </div>
                <motion.div aria-hidden="true" className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 text-white/60 sm:block"
                    initial={{ opacity: 0 }} animate={{ opacity: 1, y: [0, 7, 0] }}
                    transition={{ opacity: { delay: 1.6, duration: 0.6 }, y: { delay: 1.6, duration: 1.8, repeat: Infinity, ease: 'easeInOut' } }}>
                    <ChevronDown className="h-6 w-6" />
                </motion.div>
            </section>

            {data && <>

            {/* ─── 2. Les chiffres, qui comptent jusqu'à leur valeur ─────────────── */}
            <section className="bg-white">
                <div className="mx-auto grid max-w-6xl grid-cols-2 gap-10 px-6 py-20 text-center sm:py-28 lg:grid-cols-4">
                    {[
                        { value: totalCv, label: t('company.home.stat_cv', 'CV disponibles aujourd’hui') },
                        { value: programs.length, label: t('company.home.stat_programs', 'formations ouvertes au recrutement') },
                        { value: domainCount, label: t('company.home.stat_domains', 'domaines, du BTS au Mastère') },
                        { value: 1986, label: t('company.home.stat_since', 'l’année où tout a commencé'), raw: true },
                    ].map((stat, i) => (
                        <Reveal key={stat.label} index={i}>
                            <p className="text-5xl font-bold tracking-tight text-[#1d1d1f] sm:text-6xl">
                                {stat.raw ? <span>{stat.value}</span> : <CountUp value={stat.value} />}
                            </p>
                            <p className="ee-body mt-2 text-[#6e6e73]">{stat.label}</p>
                        </Reveal>
                    ))}
                </div>
            </section>

            {/* ─── 3. Qui sont nos étudiants ─────────────────────────────────────── */}
            <section className="bg-[#f5f5f7] py-20 sm:py-28">
                <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-2">
                    <DiagonalReveal panelClassName="bg-[#f5f5f7]" className="ee-slash-bottom aspect-[4/3] rounded-[2rem]">
                        <Photo photo={photo('rentree-bachelor')} sizes="(min-width: 1024px) 50vw, 100vw" />
                    </DiagonalReveal>
                    <div>
                        <Reveal><p className="ee-kicker">{t('company.home.students_kicker', 'Qui sont nos étudiants')}</p></Reveal>
                        <Reveal index={1}><h2 className="ee-title mt-3">{t('company.home.students_title', 'Des candidats formés pour l’alternance, du BTS au Mastère.')}</h2></Reveal>
                        <Reveal index={2}>
                            <p className="ee-body mt-5 text-[#6e6e73]">
                                {t('company.home.students_text', 'Chaque profil publié ici a un CV relu et validé par l’école, et a choisi d’apparaître dans l’Espace entreprise. Trois niveaux, une couleur chacun :')}
                            </p>
                        </Reveal>
                        <ul className="mt-6 space-y-3">
                            {data.levels.map((level, i) => {
                                const count = level.domains.flatMap((d) => d.programs).reduce((s, p) => s + p.cvCount, 0);
                                const color = levelColor(data.levelColors, level.level);
                                return (
                                    <Reveal as="li" key={level.level} index={i + 2}>
                                        <Link to={`/entreprise/candidats#${level.level.toLowerCase()}`} viewTransition data-testid="level-card"
                                            className="group flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
                                            <span aria-hidden="true" className="h-10 w-1.5 rounded-full" style={{ backgroundColor: color }} data-testid="level-accent" />
                                            <span className="flex-1">
                                                <span className="block font-bold">{LEVEL_LABEL[level.level]}</span>
                                                <span className="text-sm text-[#6e6e73]">
                                                    {t('company.cv_count', '{{count}} CV', { count })} · {t('company.home.domains', '{{count}} domaine(s)', { count: level.domains.length })}
                                                </span>
                                            </span>
                                            <ArrowRight className="h-4 w-4 text-[#86868b] transition-transform group-hover:translate-x-1" aria-hidden="true" />
                                        </Link>
                                    </Reveal>
                                );
                            })}
                        </ul>
                    </div>
                </div>
            </section>

            {/* ─── 4. Comment ça marche, en 3 étapes ─────────────────────────────── */}
            <section className="bg-white py-20 sm:py-28">
                <div className="mx-auto max-w-6xl px-6">
                    <Reveal><p className="ee-kicker">{t('company.nav.how', 'Comment ça marche')}</p></Reveal>
                    <Reveal index={1}><h2 className="ee-title mt-3 max-w-3xl">{t('company.home.how_title', 'Trois étapes, sans compte ni mot de passe.')}</h2></Reveal>
                    <div className="mt-12 grid gap-6 md:grid-cols-3">
                        {[
                            { icon: UserRoundSearch, title: t('company.home.how_1', 'Parcourez des profils anonymes'), text: t('company.home.how_1_text', 'Formation, rythme, disponibilité, zone et compétences clés : de quoi vous faire une idée, sans aucune donnée nominative.') },
                            { icon: MailCheck, title: t('company.home.how_2', 'Recevez votre lien d’accès'), text: t('company.home.how_2_text', 'Un formulaire court, puis un lien envoyé par e-mail, valable 30 jours. Il ouvre les noms, les CV et les portfolios.') },
                            { icon: Inbox, title: t('company.home.how_3', 'Contactez, ou proposez une offre'), text: t('company.home.how_3_text', '« Ce profil m’intéresse » prévient le Pôle Entreprises. Vos offres sont relues par l’équipe avant d’être transmises aux étudiants.') },
                        ].map((step, i) => (
                            <Reveal key={step.title} index={i} className="rounded-[1.75rem] bg-[#f5f5f7] p-7">
                                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#3f74ff] text-white">
                                    <step.icon className="h-5 w-5" aria-hidden="true" />
                                </span>
                                <p className="mt-5 text-sm font-bold text-[#86868b]">{t('company.home.step', 'Étape {{n}}', { n: i + 1 })}</p>
                                <h3 className="mt-1 text-xl font-bold tracking-tight">{step.title}</h3>
                                <p className="ee-body mt-2 text-[#6e6e73]">{step.text}</p>
                            </Reveal>
                        ))}
                    </div>
                    <Reveal index={3} className="mt-10">
                        <Link to="/entreprise/comment-ca-marche" viewTransition className="ee-link ee-body inline-flex items-center gap-1.5">
                            {t('company.home.how_more', 'Le fonctionnement en détail')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </Reveal>
                </div>
            </section>

            {/* ─── 5. Ce que vous obtenez (moment fort, section noire) ───────────── */}
            <section className="ee-night ee-slash-both py-24 sm:py-32">
                <div className="mx-auto max-w-6xl px-6">
                    <Reveal><p className="ee-kicker">{t('company.home.get_kicker', 'Ce que vous obtenez')}</p></Reveal>
                    <Reveal index={1}><h2 className="ee-title mt-3 max-w-3xl text-white">{t('company.home.get_title', 'Des CV sérieux, un interlocuteur, zéro paperasse.')}</h2></Reveal>
                    <div className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2">
                        {[
                            { icon: FileCheck2, title: t('company.home.get_1', 'Des CV relus et validés'), text: t('company.home.get_1_text', 'Chaque CV visible ici a été vérifié par l’équipe pédagogique, et disparaît dès que l’étudiant n’est plus disponible.') },
                            { icon: ShieldCheck, title: t('company.home.get_2', 'Des données protégées'), text: t('company.home.get_2_text', 'Les étudiants choisissent d’apparaître. Les profils et CV que vous ouvrez sont enregistrés, et vos informations sont effacées après inactivité.') },
                            { icon: Sparkles, title: t('company.home.get_3', 'Des offres bien adressées'), text: t('company.home.get_3_text', 'Vos offres, relues par l’équipe, partent vers la formation visée — jusque dans la messagerie du candidat que vous avez repéré.') },
                            { icon: BadgeCheck, title: t('company.home.get_4', 'Le Pôle Entreprises avec vous'), text: t('company.home.get_4_text', 'Une équipe dédiée vous accompagne du premier contact à la signature du contrat avec l’école.') },
                        ].map((item, i) => (
                            <Reveal key={item.title} index={i} className="flex gap-4">
                                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#8fb0ff]">
                                    <item.icon className="h-5 w-5" aria-hidden="true" />
                                </span>
                                <span>
                                    <h3 className="text-lg font-bold text-white">{item.title}</h3>
                                    <p className="ee-body mt-1">{item.text}</p>
                                </span>
                            </Reveal>
                        ))}
                    </div>
                </div>
            </section>

            {/* ─── 6. Ils recrutent nos étudiants : bande d'images + noms ────────── */}
            <section className="overflow-hidden bg-white py-20 sm:py-28">
                <div className="mx-auto max-w-6xl px-6">
                    <Reveal><p className="ee-kicker">{t('company.home.employers_kicker', 'Ils recrutent nos étudiants')}</p></Reveal>
                    <Reveal index={1}><h2 className="ee-title mt-3 max-w-3xl">{t('company.home.employers_title', 'Des grands groupes aux PME, l’école place ses alternants depuis 1986.')}</h2></Reveal>
                </div>
                <Reveal index={2} className="mt-12">
                    <div className="ee-marquee" aria-hidden="true">
                        {[0, 1].map((copy) => (
                            <div key={copy} className="flex shrink-0 items-center gap-5">
                                {(['rentree-mastere', 'evenement-campus', 'campus-facade', 'dev-informatique', 'rentree-bachelor', 'vente-commerce'] as const).map((name) => (
                                    <div key={`${copy}-${name}`} className="h-44 w-64 shrink-0 overflow-hidden rounded-[1.4rem] sm:h-56 sm:w-80">
                                        <Photo photo={photo(name)} sizes="320px" />
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </Reveal>
                <div className="mx-auto max-w-6xl px-6">
                    <Reveal index={3}>
                        <p className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-lg font-bold text-[#86868b]">
                            {EMPLOYERS.map((name) => <span key={name}>{name}</span>)}
                        </p>
                        <p className="mt-3 text-[13px] text-[#a1a1a6]">
                            {t('company.home.employers_note', 'Employeurs cités par ITIC Paris sur son site, parmi les entreprises qui ont recruté ses étudiants.')}
                        </p>
                    </Reveal>
                </div>
            </section>

            {/* ─── 7. Appel à l'action ────────────────────────────────────────────── */}
            <section className="bg-[#f5f5f7] py-20 text-center sm:py-28">
                <div className="mx-auto max-w-3xl px-6">
                    <Reveal><h2 className="ee-title">{t('company.home.final_title', 'Votre prochain alternant est peut-être déjà là.')}</h2></Reveal>
                    <Reveal index={1}>
                        <p className="ee-body mt-4 text-[#6e6e73]">
                            {t('company.home.final_text', '{{count}} CV vous attendent, classés par formation. L’accès complet ne prend que deux minutes.', { count: totalCv })}
                        </p>
                    </Reveal>
                    <Reveal index={2} className="mt-8">
                        <Link to="/entreprise/candidats" viewTransition onClick={tapFeedback} className="ee-btn ee-btn-primary">
                            {t('company.home.cta', 'Voir nos candidats')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </Reveal>
                </div>
            </section>

            </>}
        </>
    );
}
