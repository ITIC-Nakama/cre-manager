package com.itic.paris.platform.messaging.model;

/**
 * Type d'un message de la messagerie (colonne {@code kind}, V66.1).
 * <ul>
 *   <li>{@link #MESSAGE} : message ordinaire ;</li>
 *   <li>{@link #CV_FEEDBACK} : retour de l'equipe sur le CV de l'etudiant, affiche avec l'etiquette
 *       « Retour sur ton CV » et, s'il y en a une, un lien vers la section du CV visee.</li>
 * </ul>
 */
public enum ConversationMessageKind {
    MESSAGE,
    CV_FEEDBACK
}
