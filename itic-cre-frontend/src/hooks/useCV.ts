import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useInfiniteListQuery } from './useInfiniteListQuery';
import {
    fetchAllCVs,
    fetchCVStatuts,
    updateCVStatus,
    updateCVStatutConfig,
    sendCVFeedback,
    fetchCVStats,
    fetchMyCV,
    uploadMyCV,
    fetchCVByStudent, type CVStatsFilters
} from '../api-s/requests/CVRequest';

/** Pas de nouvel essai sur une erreur 4xx (404, 403…) : elle ne changera pas ; au plus 2 essais sinon (réseau, 5xx). */
export function retryUnlessClientError(failureCount: number, error: unknown): boolean {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status !== undefined && status >= 400 && status < 500) return false;
    return failureCount < 2;
}
import type { CVListParams } from '../types/models/CV';
import type { CVStatut } from '../types/models/CV';

export function useAllCVsInfinite(params: CVListParams = {}) {
    return useInfiniteListQuery(['cvs', 'all', 'infinite', params], fetchAllCVs, params);
}

export function useCVStatuts() {
    return useQuery({
        queryKey: ['cv-statuts'],
        queryFn: fetchCVStatuts,
        staleTime: 1000 * 60 * 5, // 5 minutes
    });
}

export function useUpdateCVStatus() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ cvId, statutId }: { cvId: string; statutId: string }) =>
            updateCVStatus(cvId, statutId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['cvs'] });
            queryClient.invalidateQueries({ queryKey: ['cv-stats'] });
            // Badge « Validation CV » de la sidebar et tuile « CVs à examiner » : le CV quitte peut-être « En attente »
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        },
    });
}

/**
 * Retour sur un CV, envoyé dans la messagerie de l'étudiant (« Retour sur ton CV ») : le fil de l'étudiant et la
 * liste des conversations de l'équipe sont redemandés.
 */
export function useSendCVFeedback() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ cvId, contenu, section }: { cvId: string; studentId: string; contenu: string; section: string | null }) =>
            sendCVFeedback(cvId, contenu, section),
        onSuccess: (_data, variables) => {
            void queryClient.invalidateQueries({ queryKey: ['conversations', 'thread', variables.studentId] });
            void queryClient.invalidateQueries({ queryKey: ['conversations', 'list'] });
        },
    });
}

export function useUpdateCVStatutConfig() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }: { id: string; data: Partial<Omit<CVStatut, 'id'>> }) =>
            updateCVStatutConfig(id, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['cv-statuts'] });
        },
    });
}

export function useCVStats(advisorId?: string, accountActive?: boolean, underContract?: boolean, filters: CVStatsFilters = {}) {
    return useQuery({
        queryKey: ['cv-stats', advisorId, accountActive, underContract, filters.search ?? '', filters.starred],
        queryFn: () => fetchCVStats(advisorId, accountActive, underContract, filters),
    });
}

/** CV de l'étudiant connecté : null tant qu'il n'en a pas (404 traité comme « pas de CV », jamais comme une erreur). */
export function useMyCV() {
    return useQuery({
        queryKey: ['my-cv'],
        queryFn: fetchMyCV,
        retry: retryUnlessClientError,
    });
}

export function useUploadMyCV() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (file: File) => uploadMyCV(file),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-cv'] });
            queryClient.invalidateQueries({ queryKey: ['my-cv-comments'] });
        },
    });
}

export function useCVByStudent(studentId: string | null) {
    return useQuery({
        queryKey: ['cv-student', studentId],
        queryFn: () => fetchCVByStudent(studentId!),
        enabled: !!studentId,
    });
}
