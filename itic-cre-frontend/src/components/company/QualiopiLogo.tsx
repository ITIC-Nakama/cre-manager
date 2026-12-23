import { useTranslation } from 'react-i18next';
import qualiopi from '../../assets/entreprise/qualiopi.webp';
import { QUALIOPI_CERTIFICATE_URL } from './legalLinks';

/** Logo Qualiopi officiel (fichier du site de l'école, catégories certifiées comprises) : un clic ouvre le certificat. */
export default function QualiopiLogo({ className = '' }: { className?: string }) {
    const { t } = useTranslation();
    return (
        <a href={QUALIOPI_CERTIFICATE_URL} target="_blank" rel="noopener noreferrer" data-testid="qualiopi"
            className={`inline-flex w-fit rounded-xl bg-white p-2 ${className}`}
            aria-label={t('company.legal.qualiopi', 'Certificat Qualiopi d’ITIC Paris (s’ouvre dans un nouvel onglet)')}>
            <img src={qualiopi} width={257} height={164} loading="lazy" className="h-auto w-[150px]"
                alt={t('company.legal.qualiopi_alt', 'Qualiopi, processus certifié. Actions de formation et actions de formation par apprentissage.')} />
        </a>
    );
}
