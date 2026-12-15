package com.itic.paris.platform.shared.notification;

import java.util.List;

/**
 * Lot 15.3 : contenu d'un e-mail d'offre de l'Espace entreprise (gabarit email/company-space-offer).
 *
 * @param kicker       surtitre (« Espace entreprise · ITIC Paris »)
 * @param heading      titre
 * @param greetingName nom après « Bonjour »
 * @param paragraphs   paragraphes, dans l'ordre
 * @param details      lignes du cadre de l'offre (intitulé, démarrage, lieu…), vide : pas de cadre
 * @param quote        motif d'un refus (null : rien)
 * @param ctaUrl       lien du bouton (null : pas de bouton)
 * @param ctaLabel     texte du bouton
 */
public record OfferMail(String kicker, String heading, String greetingName, List<String> paragraphs, List<String> details,
                        String quote, String ctaUrl, String ctaLabel) {
}
