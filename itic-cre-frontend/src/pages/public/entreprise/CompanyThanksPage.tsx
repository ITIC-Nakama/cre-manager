import { Link, Navigate, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, BriefcaseBusiness, Check, Inbox, MailQuestion, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Reveal } from '../../../components/company/motionKit';
import { EASE } from '../../../components/company/motion';

/** Ce que le formulaire d'accès transmet à la page de confirmation. */
export interface ThanksState {
    email: string;
    /** true : une offre accompagnait la demande (relue par l'équipe avant publication). */
    offerSent?: boolean;
}

/**
 * /entreprise/merci : confirmation après l'envoi de la demande d'accès. Arrivée directe sans demande :
 * retour à l'accueil (la page n'a de sens qu'avec l'adresse e-mail à afficher).
 */
export default function CompanyThanksPage() {
    const { t } = useTranslation();
    const state = useLocation().state as ThanksState | null;
    if (!state?.email) return <Navigate to="/entreprise" replace />;

    // Le serveur ne dit pas si la demande attend une validation (anti-abus) : la page couvre les deux cas.
    const steps = [
        { icon: Inbox, text: t('company.thanks.step_mail', 'Votre lien d’accès arrive à {{email}} — tout de suite si votre entreprise est déjà connue, sinon après une courte vérification par l’équipe.', { email: state.email }) },
        { icon: ShieldCheck, text: t('company.thanks.step_open', 'Ouvrez-le sur ce navigateur : les noms, les CV et les portfolios apparaissent pendant 30 jours.') },
        ...(state.offerSent ? [{ icon: BriefcaseBusiness, text: t('company.thanks.step_offer', 'Votre offre est bien reçue : l’équipe du Pôle Entreprises la relit avant toute publication.') }] : []),
        { icon: MailQuestion, text: t('company.thanks.spam', 'Rien reçu ? Regardez dans les courriers indésirables, ou appelez le Pôle Entreprises.') },
    ];

    return (
        <section className="flex min-h-[88svh] items-center bg-[#f5f5f7] px-6 py-32">
            <div className="mx-auto w-full max-w-xl text-center" data-testid="thanks-page">
                <motion.span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#3f74ff] text-white shadow-lg shadow-[#3f74ff]/30"
                    initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }}>
                    <Check className="h-9 w-9" strokeWidth={3} aria-hidden="true" />
                </motion.span>
                <motion.h1 className="ee-title mt-8" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, ease: EASE, delay: 0.25 }}>
                    {t('company.thanks.title', 'Demande bien reçue.')}
                </motion.h1>
                <ul className="mt-8 space-y-3 text-left">
                    {steps.map((step, i) => (
                        <Reveal as="li" key={step.text} index={i + 2} className="flex items-start gap-4 rounded-2xl bg-white p-5 shadow-sm">
                            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#3f74ff]/10 text-[#3f74ff]">
                                <step.icon className="h-4.5 w-4.5" aria-hidden="true" />
                            </span>
                            <span className="ee-body text-[#1d1d1f]">{step.text}</span>
                        </Reveal>
                    ))}
                </ul>
                <Reveal index={5} className="mt-10">
                    <Link to="/entreprise/candidats" viewTransition className="ee-btn ee-btn-primary">
                        {t('company.thanks.cta', 'Continuer à parcourir les profils')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                </Reveal>
            </div>
        </section>
    );
}
