import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, EyeOff, FileCheck2, MailCheck, ShieldCheck, UserRoundSearch } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DiagonalReveal, Reveal, WordReveal } from '../../../components/company/motionKit';
import { photo } from '../../../components/company/photos';
import { Photo } from '../../../components/company/Photo';
import { tapFeedback } from '../../../components/company/feedback';

/**
 * /entreprise/comment-ca-marche : le fonctionnement en détail, en trois actes illustrés,
 * puis les règles du jeu (lien 30 jours, données protégées, oubli sur l'appareil).
 */
export default function CompanyHowPage() {
    const { t } = useTranslation();
    const steps = [
        {
            icon: UserRoundSearch,
            photoName: 'vente-commerce' as const,
            title: t('company.how.s1_title', 'Parcourez des profils anonymes, classés par formation'),
            text: t('company.how.s1_text', 'Aucun compte à créer. Chaque formation présente ses candidats : rythme d’alternance, disponibilité, zone de mobilité et compétences clés. Les noms et les CV restent masqués à ce stade — vous vous faites une idée, librement.'),
        },
        {
            icon: MailCheck,
            photoName: 'assistanat' as const,
            title: t('company.how.s2_title', 'Demandez votre accès : un lien privé, par e-mail'),
            text: t('company.how.s2_text', 'Un formulaire en trois petites étapes : votre besoin, votre entreprise, vos coordonnées. Vous recevez alors un lien personnel valable 30 jours, qui ouvre les noms, les CV et les portfolios sur votre navigateur. Pas de mot de passe à retenir.'),
        },
        {
            icon: ShieldCheck,
            photoName: 'relation-client' as const,
            title: t('company.how.s3_title', 'Échangez avec le Pôle Entreprises'),
            text: t('company.how.s3_text', '« Ce profil m’intéresse » prévient l’équipe, qui revient vers vous. Vous pouvez aussi proposer une offre : elle est relue par l’école avant d’être transmise aux étudiants de la formation visée — jusque dans la messagerie du candidat repéré.'),
        },
        {
            icon: FileCheck2,
            photoName: 'dev-informatique' as const,
            title: t('company.how.s4_title', 'Déposez vos offres, suivez-les dans « Mes offres »'),
            text: t('company.how.s4_text', '« Déposer une offre » depuis n’importe quelle page : les formations visées vous sont suggérées — ou l’équipe choisit pour vous. Puis « Mes offres » suit tout : statut, modification tant que l’offre est en relecture, « Poste pourvu » quand c’est signé, duplication pour la suivante.'),
        },
    ];
    return (
        <>
            <section className="bg-[var(--ee-sand)] px-6 pb-16 pt-32 sm:pb-24 sm:pt-44">
                <div className="mx-auto max-w-5xl">
                    <Reveal><p className="ee-serif text-lg text-[var(--ee-blue-press)]">{t('company.nav.how', 'Comment ça marche')}</p></Reveal>
                    <h1 className="ee-display ee-display-lg mt-3 text-[var(--ee-navy)]">
                        <WordReveal text={t('company.how.title', 'Simple, du premier regard à la signature.')} delay={0.15} />
                    </h1>
                    <Reveal index={2}>
                        <p className="ee-subtitle mt-6 max-w-2xl text-[#6e6e73]">
                            {t('company.how.intro', 'Pas de compte, pas d’abonnement, pas de frais. Juste des candidats préparés, et une équipe pour vous répondre.')}
                        </p>
                    </Reveal>
                </div>
            </section>

            {steps.map((step, i) => (
                <section key={step.title} className={i % 2 === 0 ? 'bg-white py-16 sm:py-24' : 'bg-[#f5f5f7] py-16 sm:py-24'}>
                    <div className={`mx-auto grid max-w-6xl items-center gap-10 px-6 lg:grid-cols-2 ${i % 2 === 1 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
                        <DiagonalReveal panelClassName={i % 2 === 0 ? 'bg-white' : 'bg-[#f5f5f7]'}
                            className={`aspect-[4/3] rounded-[2rem] ${i % 2 === 0 ? 'ee-slash-bottom' : 'ee-slash-top'}`}>
                            <Photo photo={photo(step.photoName)} sizes="(min-width: 1024px) 50vw, 100vw" />
                        </DiagonalReveal>
                        <div>
                            <Reveal>
                                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#3f74ff] text-white">
                                    <step.icon className="h-5 w-5" aria-hidden="true" />
                                </span>
                            </Reveal>
                            <Reveal index={1}><p className="mt-5 text-sm font-bold text-[#86868b]">{t('company.home.step', 'Étape {{n}}', { n: i + 1 })}</p></Reveal>
                            <Reveal index={2}><h2 className="ee-title mt-1">{step.title}</h2></Reveal>
                            <Reveal index={3}><p className="ee-body mt-4 text-[#6e6e73]">{step.text}</p></Reveal>
                        </div>
                    </div>
                </section>
            ))}

            {/* Les règles du jeu */}
            <section className="ee-night ee-slash-top py-20 sm:py-28">
                <div className="mx-auto max-w-6xl px-6">
                    <Reveal><p className="ee-serif text-lg text-[#8fb0ff]">{t('company.how.rules_kicker', 'Bon à savoir')}</p></Reveal>
                    <Reveal index={1}><h2 className="ee-display ee-display-md mt-3 max-w-3xl text-white">{t('company.how.rules_title', 'Un accès maîtrisé, de bout en bout.')}</h2></Reveal>
                    <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-3">
                        {[
                            { icon: Clock3, title: t('company.how.rule_1', '30 jours, renouvelables'), text: t('company.how.rule_1_text', 'Votre lien d’accès vaut 30 jours. Expiré ? Redemandez-en un en deux minutes, avec la même adresse e-mail.') },
                            { icon: EyeOff, title: t('company.how.rule_2', 'Oubli sur cet appareil'), text: t('company.how.rule_2_text', 'Sur un poste partagé, « Oublier sur cet appareil » referme l’accès immédiatement. Votre lien e-mail reste utilisable ailleurs.') },
                            { icon: ShieldCheck, title: t('company.how.rule_3', 'Des données respectées'), text: t('company.how.rule_3_text', 'Les étudiants choisissent d’apparaître. Les consultations de profils sont tracées, et vos informations sont effacées après inactivité.') },
                        ].map((rule, i) => (
                            <Reveal key={rule.title} index={i}>
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#8fb0ff]">
                                    <rule.icon className="h-5 w-5" aria-hidden="true" />
                                </span>
                                <h3 className="mt-4 text-lg font-bold text-white">{rule.title}</h3>
                                <p className="ee-body mt-1">{rule.text}</p>
                            </Reveal>
                        ))}
                    </div>
                    <Reveal index={3} className="mt-10">
                        <Link to="/entreprise/questions-frequentes" viewTransition className="ee-link ee-body inline-flex items-center gap-1.5 text-[#8fb0ff]">
                            {t('company.how.faq_link', 'Toutes les questions fréquentes')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </Reveal>
                </div>
            </section>

            <section className="bg-white py-20 text-center sm:py-28">
                <div className="mx-auto max-w-3xl px-6">
                    <Reveal><h2 className="ee-title">{t('company.how.final_title', 'Prêt à regarder ?')}</h2></Reveal>
                    <Reveal index={1} className="mt-8 flex flex-wrap items-center justify-center gap-3">
                        <Link to="/entreprise/candidats" viewTransition onClick={tapFeedback} className="ee-btn ee-btn-primary">
                            {t('company.home.cta', 'Voir nos candidats')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <Link to="/entreprise/pourquoi-itic" viewTransition className="ee-btn ee-btn-quiet !text-[#1d1d1f] !ring-1 !ring-[#d2d2d7]">
                            {t('company.nav.why', 'Pourquoi recruter à ITIC')}
                        </Link>
                    </Reveal>
                </div>
            </section>
        </>
    );
}
