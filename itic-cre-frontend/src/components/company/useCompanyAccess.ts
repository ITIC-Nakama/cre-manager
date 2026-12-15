import { useQuery } from '@tanstack/react-query';
import { fetchCompanyAccess } from '../../api-s/requests/CompanySpaceRequest';

export const COMPANY_ACCESS_KEY = ['company-space', 'access'] as const;

/**
 * Lot 15.2 : accès de ce navigateur aux profils complets (cookie HttpOnly posé par le lien reçu par e-mail).
 * Sert aussi au préremplissage de « Ce profil m'intéresse ». disabled : aperçu du back-office (jamais d'appel).
 */
export function useCompanyAccess(enabled = true) {
    return useQuery({ queryKey: COMPANY_ACCESS_KEY, queryFn: fetchCompanyAccess, staleTime: 60_000, retry: false, enabled });
}
