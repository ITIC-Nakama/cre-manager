import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EePageHeader } from '../../../components/company/EeStars';
import { Reveal } from '../../../components/company/motionKit';
import { LEGAL_LINKS } from '../../../components/company/legalLinks';
import QualiopiLogo from '../../../components/company/QualiopiLogo';

/**
 * /entreprise/mentions (réunion du 22/12, n° 23) : toutes les mentions obligatoires sur une page, pour garder un bas
 * de page léger. Chaque bouton ouvre la page officielle du site d'ITIC Paris.
 */
export default function CompanyLegalPage() {
    const { t } = useTranslation();
    const item = 'group flex items-center justify-between gap-4 rounded-2xl bg-white p-5 font-semibold text-[#1d1d1f] shadow-sm transition-shadow hover:shadow-md';
    return (
        <div className="bg-[#f5f5f7]" data-testid="legal-page">
            <EePageHeader kicker="ITIC Paris" title={t('company.legal.title', 'Mentions légales')} />
            <div className="mx-auto max-w-4xl px-6 py-14 sm:py-20">
                <ul className="grid gap-4 sm:grid-cols-2">
                    {LEGAL_LINKS.map((link, i) => (
                        <Reveal as="li" key={link.key} index={i}>
                            <a href={link.url} target="_blank" rel="noopener noreferrer" className={item}>
                                {t(`company.legal.${link.key}`, link.label)}
                                <ExternalLink className="h-4 w-4 shrink-0 text-[#2f63ee]" aria-label={t('company.legal.new_tab', '(nouvel onglet)')} />
                            </a>
                        </Reveal>
                    ))}
                    <Reveal as="li" index={LEGAL_LINKS.length}>
                        <Link to="/privacy" target="_blank" className={item}>
                            {t('company.legal.space_privacy', 'Vos données dans l’Espace entreprise')}
                            <ArrowRight className="h-4 w-4 shrink-0 text-[#2f63ee]" aria-hidden="true" />
                        </Link>
                    </Reveal>
                </ul>
                <QualiopiLogo className="mt-10 shadow-sm" />
            </div>
        </div>
    );
}
