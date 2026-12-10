package com.itic.paris.platform.company.repository;

/**
 * Règle commune d'éligibilité à l'Espace entreprise (étudiant {@code s}, CV {@code c}) : compte actif, choix
 * « Apparaître dans l'Espace entreprise » activé, CV au statut VALIDE, aucun contrat déclaré ou vérifié en cours
 * (critère de contrat réglable, lot 15.4). Recalculée à chaque requête : rien à synchroniser, retrait immédiat.
 */
public final class CompanySpaceRepositories {

    /**
     * Lot 15.4 : le critère de contrat est réglable (paramètre {@code :contractRule}, voir
     * {@code CompanySpaceSettings.ContractRule}) : EXCEPT_STAGE (défaut) ne compte pas un stage en cours, ALL compte tout
     * contrat en cours, NONE n'en compte aucun. Un contrat sans type connu compte toujours (prudence). Le stage est
     * reconnu par le code du type de contrat (STAGE, V72), jamais par son libelle ; un type sans code n'est pas un stage
     * (d'ou {@code ct.code IS NULL OR ...} : sans cela, un code null rendrait la condition inconnue et le contrat ne
     * compterait plus).
     */
    public static final String ELIGIBLE = "s.active = true AND s.companySpaceVisible = true "
            + "AND c.student = s AND c.statut.code = com.itic.paris.platform.cv.model.CVStatutCode.VALIDE "
            + "AND (:contractRule = 'NONE' OR NOT EXISTS (SELECT a.id FROM Application a LEFT JOIN a.typeContrat ct "
            + "WHERE a.student = s AND a.status.compteCommeContrat = true AND "
            + com.itic.paris.platform.crm.repository.ApplicationRepository.CONTRACT_STILL_ACTIVE
            + " AND (:contractRule = 'ALL' OR ct IS NULL OR ct.code IS NULL OR ct.code <> '"
            + com.itic.paris.platform.jobboard.model.ContractType.STAGE + "')))";

    private CompanySpaceRepositories() {
    }
}
