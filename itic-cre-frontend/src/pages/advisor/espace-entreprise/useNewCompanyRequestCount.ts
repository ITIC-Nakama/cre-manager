import { useQuery } from '@tanstack/react-query';
import { fetchNewCompanyRequestCount } from '../../../api-s/requests/CompanySpaceRequest';

export const NEW_REQUESTS_KEY = ['company-space', 'requests', 'new-count'] as const;

/**
 * Pastilles : demandes d'entreprises nouvelles et, pour un valideur, offres à valider (lot 15.3) ; une requête par minute,
 * aucune si `enabled` est faux.
 */
export function useNewCompanyRequestCount(enabled = true) {
    return useQuery({ queryKey: NEW_REQUESTS_KEY, queryFn: fetchNewCompanyRequestCount, refetchInterval: 60_000, staleTime: 30_000, enabled });
}
