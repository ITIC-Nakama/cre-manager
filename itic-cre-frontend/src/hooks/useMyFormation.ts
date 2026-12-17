import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api-s/AxiosApiClient';
import { unwrap } from '../api-s/unwrap';

/**
 * Formation de l'étudiant : nom court, page du site pédagogique (null : pas de fiche) ; lot 15.9 : nom complet,
 * niveau (« BTS · Bac+2 ») et pastille (« BTS SIO · Bac+2 »), même table de noms que l'Espace entreprise.
 */
export interface MyFormation {
    formation: string | null; pedagogyUrl: string | null; fullName?: string | null; levelName?: string | null; badge?: string | null;
}

export function useMyFormation() {
    return useQuery({
        queryKey: ['me', 'formation'],
        queryFn: () => apiClient.get('/me/formation').then((r) => unwrap<MyFormation>(r)),
        staleTime: 30 * 60_000,
    });
}
