import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Reveal, WordReveal } from '../../../components/company/motionKit';
import { tapFeedback } from '../../../components/company/feedback';

/**
 * /entreprise/questions-frequentes : les questions que posent les recruteurs, en accordéon natif
 * (details/summary : clavier et lecteurs d'écran sans JavaScript).
 */
export default function CompanyFaqPage() {
    const { t } = useTranslation();
    const faqs = [
        { q: t('company.faq.q1', 'Combien ça coûte ?'), a: t('company.faq.a1', 'Rien. L’accès aux profils, la diffusion de vos offres et l’accompagnement du Pôle Entreprises sont gratuits pour l’entreprise.') },
        { q: t('company.faq.q2', 'Dois-je créer un compte ?'), a: t('company.faq.a2', 'Non. Vous demandez un accès avec votre adresse e-mail professionnelle, et vous recevez un lien personnel qui ouvre les profils complets sur votre navigateur. Pas de mot de passe.') },
        { q: t('company.faq.q3', 'Combien de temps mon accès dure-t-il ?'), a: t('company.faq.a3', 'Le lien vaut 30 jours. Quand il expire, redemandez-en un avec la même adresse : votre fiche est déjà connue, c’est encore plus rapide.') },
        { q: t('company.faq.q4', 'Pourquoi me demande-t-on un SIRET ?'), a: t('company.faq.a4', 'Pour vérifier que la demande vient bien d’une entreprise réelle et préparer la mise en relation. Il reste facultatif : sans SIRET, l’école peut simplement vous rappeler avant d’ouvrir l’accès.') },
        { q: t('company.faq.q5', 'Que voient les étudiants de ma demande ?'), a: t('company.faq.a5', 'Rien directement. « Ce profil m’intéresse » prévient le Pôle Entreprises, qui fait le lien. Vos offres validées sont transmises aux étudiants de la formation visée, avec vos coordonnées de candidature.') },
        { q: t('company.faq.q6', 'Comment proposer une offre de stage ou d’alternance ?'), a: t('company.faq.a6', 'Depuis une fiche de profil ou la page d’une formation, « Proposer une offre » : intitulé, lieu, date de démarrage, description. L’équipe la relit, choisit le type de contrat, puis la publie aux étudiants.') },
        { q: t('company.faq.q7', 'Que deviennent mes données ?'), a: t('company.faq.a7', 'Elles servent uniquement à la mise en relation : jamais revendues, jamais utilisées pour de la publicité, et effacées après une longue inactivité. Les consultations de CV sont tracées pour protéger les étudiants.') },
        { q: t('company.faq.q8', 'J’utilise un ordinateur partagé : comment fermer mon accès ?'), a: t('company.faq.a8', '« Oublier sur cet appareil », dans le bandeau d’accès, referme l’accès immédiatement sur ce navigateur. Votre lien e-mail reste utilisable sur un autre poste, tant qu’il est valable.') },
    ];
    return (
        <>
            <section className="bg-[#f5f5f7] px-6 pb-14 pt-32 sm:pb-20 sm:pt-44">
                <div className="mx-auto max-w-3xl text-center">
                    <Reveal><p className="ee-kicker">{t('company.nav.faq', 'Questions fréquentes')}</p></Reveal>
                    <h1 className="ee-hero-title mt-4 text-[#1d1d1f]">
                        <WordReveal text={t('company.faq.title', 'Vous vous demandez sûrement…')} delay={0.15} />
                    </h1>
                </div>
            </section>
            <section className="bg-white py-14 sm:py-20">
                <div className="mx-auto max-w-3xl px-6">
                    <div className="divide-y divide-[#e8e8ed]">
                        {faqs.map((faq, i) => (
                            <Reveal key={faq.q} index={Math.min(i, 4)}>
                                <details className="ee-faq group py-2" data-testid="faq-item">
                                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-1 py-4 text-lg font-bold tracking-tight text-[#1d1d1f] [&::-webkit-details-marker]:hidden">
                                        {faq.q}
                                        <ChevronDown className="h-5 w-5 shrink-0 text-[#86868b] transition-transform duration-300 group-open:rotate-180" aria-hidden="true" />
                                    </summary>
                                    <p className="ee-body px-1 pb-5 text-[#6e6e73]">{faq.a}</p>
                                </details>
                            </Reveal>
                        ))}
                    </div>
                    <Reveal className="mt-12 rounded-[1.75rem] bg-[#f5f5f7] p-8 text-center">
                        <h2 className="text-xl font-bold tracking-tight">{t('company.faq.more_title', 'Une autre question ?')}</h2>
                        <p className="ee-body mt-2 text-[#6e6e73]">
                            {t('company.faq.more_text', 'Le Pôle Entreprises vous répond par téléphone ou par écrit — les coordonnées sont juste en dessous.')}
                        </p>
                        <a href="#contact" className="ee-link ee-body mt-4 inline-flex items-center gap-1.5">
                            {t('company.faq.more_cta', 'Contacter le Pôle Entreprises')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </a>
                    </Reveal>
                    <Reveal className="mt-8 text-center">
                        <Link to="/entreprise/candidats" viewTransition onClick={tapFeedback} className="ee-btn ee-btn-primary">
                            {t('company.home.cta', 'Voir nos candidats')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </Reveal>
                </div>
            </section>
        </>
    );
}
