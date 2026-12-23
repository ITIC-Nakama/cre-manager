import { Link } from 'react-router-dom';
import { ArrowRight, BadgeEuro, CalendarClock, GraduationCap, Handshake } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StarStrip } from '../../../components/company/EeStars';
import { STAR_WORDS } from '../../../components/company/starWords';
import { CountUp, DiagonalReveal, Reveal, WordReveal } from '../../../components/company/motionKit';
import { photo } from '../../../components/company/photos';
import { Photo } from '../../../components/company/Photo';
import { tapFeedback } from '../../../components/company/feedback';
import { useCompanyDirectory } from './useCompanyDirectory';

/**
 * /entreprise/pourquoi-itic : l'argumentaire — une école d'alternance depuis 1986, des candidats préparés,
 * un interlocuteur dédié, et aucun frais pour l'entreprise.
 */
export default function CompanyWhyPage() {
    const { t } = useTranslation();
    const { data } = useCompanyDirectory();
    const programs = data?.levels.flatMap((l) => l.domains.flatMap((d) => d.programs)) ?? [];
    const totalCv = programs.reduce((sum, p) => sum + p.cvCount, 0);
    return (
        <>
            <section className="ee-night relative overflow-hidden px-6 pb-12 pt-16 sm:pb-16 sm:pt-28">
                <div className="absolute inset-0" aria-hidden="true">
                    <Photo photo={photo('forum-echange')} eager sizes="100vw" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#05070d]/95 via-[#0b1b3a]/85 to-[#0b1b3a]/70" />
                </div>
                <div className="relative mx-auto max-w-5xl">
                    <Reveal><p className="ee-serif ee-star text-lg text-[#8fb0ff]">{t('company.nav.why', 'Pourquoi recruter à ITIC')}</p></Reveal>
                    <h1 className="ee-display ee-display-lg mt-3 text-white">
                        <WordReveal text={t('company.why.title', 'L’alternance, c’est notre métier depuis 1986.')} delay={0.15} />
                    </h1>
                    <Reveal index={2}>
                        <p className="ee-subtitle mt-6 max-w-2xl text-[#d6d6db]">
                            {t('company.why.intro', 'Du BTS au Mastère, l’école forme des candidats qui connaissent le rythme de l’entreprise — et une équipe dédiée vous accompagne jusqu’à la signature.')}
                        </p>
                    </Reveal>
                </div>
            </section>
            <StarStrip words={STAR_WORDS} />

            <section className="bg-white py-16 sm:py-24">
                <div className="mx-auto grid max-w-6xl gap-6 px-6 md:grid-cols-2">
                    {[
                        { icon: CalendarClock, title: t('company.why.a1', 'Des alternants déjà dans le rythme'), text: t('company.why.a1_text', 'Les étudiants alternent cours et entreprise toute l’année : ils arrivent chez vous en connaissant les codes, les délais et le travail en équipe.') },
                        { icon: GraduationCap, title: t('company.why.a2', 'Des CV relus par l’école'), text: t('company.why.a2_text', 'Chaque CV visible dans l’Espace entreprise a été vérifié par l’équipe pédagogique, et les profils affichés sont réellement disponibles.') },
                        { icon: BadgeEuro, title: t('company.why.a3', 'Aucun frais pour l’entreprise'), text: t('company.why.a3_text', 'L’accès aux profils, la diffusion de vos offres et l’accompagnement du Pôle Entreprises sont gratuits. Recruter un alternant ouvre en plus des aides à l’embauche.') },
                        { icon: Handshake, title: t('company.why.a4', 'Un interlocuteur, pas un portail'), text: t('company.why.a4_text', 'Le Pôle Entreprises répond au téléphone, cible les bonnes formations avec vous et suit chaque mise en relation jusqu’au contrat.') },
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

            <section className="bg-[#f5f5f7] py-16 sm:py-24">
                <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-2">
                    <div>
                        <Reveal><p className="ee-kicker">{t('company.why.numbers_kicker', 'Aujourd’hui, concrètement')}</p></Reveal>
                        <Reveal index={1}><h2 className="ee-title mt-3">{t('company.why.numbers_title', 'Des candidats disponibles, maintenant.')}</h2></Reveal>
                        <div className="mt-8 grid grid-cols-2 gap-8">
                            {[
                                { value: totalCv, label: t('company.home.stat_cv', 'CV disponibles aujourd’hui') },
                                { value: programs.length, label: t('company.home.stat_programs', 'formations ouvertes au recrutement') },
                            ].map((stat, i) => (
                                <Reveal key={stat.label} index={i + 2}>
                                    <p className="text-5xl font-bold tracking-tight text-[#1d1d1f]"><CountUp value={stat.value} /></p>
                                    <p className="ee-body mt-2 text-[#6e6e73]">{stat.label}</p>
                                </Reveal>
                            ))}
                        </div>
                    </div>
                    <DiagonalReveal panelClassName="bg-[#f5f5f7]" className="ee-slash-bottom aspect-[4/3] rounded-[2rem]">
                        <Photo photo={photo('rentree-mastere')} sizes="(min-width: 1024px) 50vw, 100vw" />
                    </DiagonalReveal>
                </div>
            </section>

            <section className="bg-white py-20 text-center sm:py-28">
                <div className="mx-auto max-w-3xl px-6">
                    <Reveal><h2 className="ee-title">{t('company.why.final_title', 'Voyez par vous-même.')}</h2></Reveal>
                    <Reveal index={1} className="mt-8">
                        <Link to="/entreprise/candidats" viewTransition onClick={tapFeedback} className="ee-btn ee-btn-primary">
                            {t('company.home.cta', 'Voir nos candidats')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </Reveal>
                </div>
            </section>
        </>
    );
}
