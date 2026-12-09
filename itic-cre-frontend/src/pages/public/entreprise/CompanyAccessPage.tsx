import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { openCompanyAccess } from '../../../api-s/requests/CompanySpaceRequest';
import { COMPANY_ACCESS_KEY } from '../../../components/company/useCompanyAccess';
import { getApiErrorMessage } from '../../../utils/errorHelper';

/** Jeton du lien : dans le fragment (#jeton=…, jamais envoyé au serveur du site), ou dans l'adresse (?jeton=…). */
function tokenFromUrl(params: URLSearchParams): string | null {
    const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('jeton');
    return fromHash || params.get('jeton');
}

/**
 * Lot 15.2 : /entreprise/acces#jeton=… (lien reçu par e-mail). Le jeton part au serveur, qui pose le cookie d'accès,
 * puis il est retiré de l'adresse (historique, partage d'écran) et l'entreprise arrive sur « Nos candidats ».
 */
export default function CompanyAccessPage() {
    const { t } = useTranslation();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    // Sans jeton dans l'adresse : erreur d'emblée, aucun appel.
    const [token] = useState(() => tokenFromUrl(params));
    const [state, setState] = useState<'opening' | 'ok' | 'error'>(() => (token ? 'opening' : 'error'));
    const [message, setMessage] = useState<string | null>(null);
    const [company, setCompany] = useState<string | null>(null);
    const started = useRef(false);
    const redirect = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => {
        if (started.current) return;
        started.current = true;
        // Le jeton ne reste jamais dans la barre d'adresse.
        window.history.replaceState(window.history.state, '', window.location.pathname);
        if (!token) return;
        openCompanyAccess(token)
            .then(async (access) => {
                // La question « ai-je un accès ? » posée avant le cookie ne doit pas écraser la réponse.
                await queryClient.cancelQueries({ queryKey: COMPANY_ACCESS_KEY });
                queryClient.setQueryData(COMPANY_ACCESS_KEY, access);
                setCompany(access.companyName);
                setState('ok');
                redirect.current = setTimeout(() => navigate('/entreprise/candidats', { replace: true }), 1500);
            })
            .catch((err) => {
                setMessage(getApiErrorMessage(err, ''));
                setState('error');
            });
    }, [token, navigate, queryClient]);
    useEffect(() => () => clearTimeout(redirect.current), []);

    return (
        <div className="max-w-lg mx-auto bg-white dark:bg-[#15171f] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 text-center space-y-3">
            {state === 'opening' && (
                <>
                    <Loader2 className="h-8 w-8 animate-spin text-[#3f74ff] mx-auto" />
                    <p className="font-semibold text-slate-800 dark:text-white">{t('company.access_page.opening', 'Ouverture de votre accès…')}</p>
                </>
            )}
            {state === 'ok' && (
                <>
                    <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
                    <p className="font-bold text-slate-900 dark:text-white">{t('company.access_page.ok_title', 'Accès ouvert')}</p>
                    <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                        {t('company.access_page.ok_text', 'Bienvenue {{company}} : les profils complets et les CV sont maintenant visibles sur ce navigateur.', { company: company ?? '' })}
                    </p>
                    <Link to="/entreprise/candidats" replace className="inline-block mt-2 text-sm font-semibold text-[#3f74ff]">
                        {t('company.access_page.go', 'Voir nos candidats')}
                    </Link>
                </>
            )}
            {state === 'error' && (
                <>
                    <XCircle className="h-10 w-10 text-rose-500 mx-auto" />
                    <p className="font-bold text-slate-900 dark:text-white">{t('company.access_page.error_title', 'Ce lien n’est plus valable')}</p>
                    <p className="text-sm text-slate-500 dark:text-[#9aa0a6]">
                        {message || t('company.access_page.error_text', 'Il a expiré ou a été retiré. Demandez-en un nouveau depuis « Nos candidats » : « Voir le profil complet ».')}
                    </p>
                    <Link to="/entreprise/candidats" replace className="inline-block mt-2 text-sm font-semibold text-[#3f74ff]">
                        {t('company.access_page.go', 'Voir nos candidats')}
                    </Link>
                </>
            )}
        </div>
    );
}
