import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { fetchCandidatePhoto } from '../../api-s/requests/CompanySpaceRequest';

/**
 * Photo du candidat, en grand sur la carte, à cheval sur la tuile (demande de Jules : la photo doit se voir). Floue tant que l'entreprise n'a proposé aucune
 * offre : le serveur n'envoie alors qu'une image de quelques pixels, agrandie et adoucie ici. Sans photo (ou en cas
 * d'erreur), rien ne s'affiche : la grande initiale de la tuile reste.
 */
export default function CandidateAvatar({ slug, studentId, initials, hasPhoto, sharp, enabled = true }: {
    slug: string;
    studentId: string;
    initials: string;
    hasPhoto?: boolean;
    /** L'entreprise a proposé une offre : la photo reçue est nette (sinon floutée en plus, par sécurité visuelle). */
    sharp: boolean;
    enabled?: boolean;
}) {
    const { t } = useTranslation();
    const { data: blob, isError } = useQuery({
        // La netteté fait partie de la clé : après une première offre, la photo nette remplace la floue.
        queryKey: ['company-space', 'photo', slug, studentId, sharp],
        queryFn: () => fetchCandidatePhoto(slug, studentId),
        enabled: enabled && !!hasPhoto,
        staleTime: 5 * 60_000,
        retry: false,
    });
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!blob) return undefined;
        const objectUrl = URL.createObjectURL(blob);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- l'URL de l'image suit le fichier reçu
        setUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [blob]);

    // Sans photo, rien : la grande initiale de la tuile suffit (pas de pastille en double).
    if (!hasPhoto || isError) return null;
    const frame = 'relative z-10 -mt-[4.75rem] mb-3 block h-24 w-24 shrink-0 overflow-hidden rounded-full bg-[#eef3ff] shadow-md ring-4 ring-white dark:bg-[#1e2130] dark:ring-[#15171f]';
    // Pendant le chargement, la place est déjà prise : la carte ne saute pas quand la photo arrive.
    if (!url) return <span className={frame} aria-hidden="true" />;
    return (
        <span className={frame}
            data-testid="candidate-avatar" data-sharp={String(sharp)}
            title={sharp ? undefined : t('company.card.photo_blurred', 'Photo visible après votre première offre')}>
            <img src={url} alt={sharp ? t('company.card.photo_alt', 'Photo de {{initials}}', { initials }) : ''} draggable={false}
                className={`h-full w-full object-cover ${sharp ? '' : 'scale-125 blur-[8px]'}`}
                data-testid="candidate-photo" />
        </span>
    );
}
