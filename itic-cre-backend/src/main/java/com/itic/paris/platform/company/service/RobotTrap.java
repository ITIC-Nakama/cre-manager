package com.itic.paris.platform.company.service;

import lombok.extern.slf4j.Slf4j;

/**
 * Piège à robots commun aux formulaires publics de l'Espace entreprise (corrections du 12/12/2026).
 *
 * <p>Deux signaux, et le robot ne doit rien apprendre (réponse identique à un envoi normal) :</p>
 * <ul>
 *   <li>le champ piège {@code website}, invisible et hors du parcours clavier, rempli par les robots ;</li>
 *   <li>un envoi trop rapide (moins de {@value #MIN_FILL_MS} ms entre l'ouverture du formulaire et l'envoi) :
 *   personne ne remplit un formulaire à la main en moins de 3 secondes.</li>
 * </ul>
 *
 * <p>Chaque déclenchement est journalisé sans donnée personnelle : le test du 12/12 (remplissage automatique) avait
 * fait disparaître une demande sans que rien ne le signale.</p>
 */
@Slf4j
public final class RobotTrap {

    /** En dessous de 3 secondes entre l'ouverture du formulaire et l'envoi : saisie impossible à la main. */
    public static final long MIN_FILL_MS = 3_000;

    private RobotTrap() {
    }

    /**
     * Dit si l'envoi vient d'un robot, et le journalise alors (sans donnée personnelle). Durée absente : on laisse
     * passer (ancienne version du site encore en cache chez un visiteur) ; le champ piège reste la première défense.
     *
     * @param website   le champ piège (rempli = robot)
     * @param elapsedMs millisecondes entre l'ouverture du formulaire et l'envoi, mesurées par le site (facultatif)
     * @param form      nom du formulaire, pour le journal (jamais de donnée personnelle)
     */
    public static boolean isRobot(String website, Long elapsedMs, String form) {
        if (website != null && !website.isBlank()) {
            log.warn("Espace entreprise : {} ignoré (champ piège à robots rempli)", form);
            return true;
        }
        if (elapsedMs != null && elapsedMs < MIN_FILL_MS) {
            log.warn("Espace entreprise : {} ignoré (envoyé en {} ms, trop vite pour une saisie humaine)", form, elapsedMs);
            return true;
        }
        return false;
    }
}
