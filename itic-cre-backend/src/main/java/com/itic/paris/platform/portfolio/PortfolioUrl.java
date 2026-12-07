package com.itic.paris.platform.portfolio;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.Optional;

/**
 * Lot 14 : règles du lien vers le portfolio d'un étudiant.
 *
 * <ul>
 *   <li>vide ou blanc : pas de portfolio (le lien est effacé) ;</li>
 *   <li>sans protocole (« behance.net/amina ») : « https:// » est ajouté ;</li>
 *   <li>seuls http et https sont acceptés (jamais javascript:, data:, mailto:…) ;</li>
 *   <li>un vrai nom de domaine (avec un point, sans identifiant ni mot de passe dans l'adresse) ;</li>
 *   <li>pas d'espace, 300 caractères au plus (comme les liens de l'assistant de CV).</li>
 * </ul>
 */
public final class PortfolioUrl {

    public static final int MAX_LENGTH = 300;

    private PortfolioUrl() {
    }

    /**
     * Adresse à enregistrer : Optional.empty() pour « pas de portfolio ».
     *
     * @throws IllegalArgumentException si l'adresse n'est pas acceptable
     */
    public static Optional<String> normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        String value = raw.strip();
        if (!value.matches("(?i)^[a-z][a-z0-9+.-]*:.*")) {
            value = "https://" + value;
        }
        if (value.length() > MAX_LENGTH || value.chars().anyMatch(Character::isWhitespace)) {
            throw new IllegalArgumentException("portfolio url");
        }
        URI uri;
        try {
            uri = new URI(value);
        } catch (URISyntaxException e) {
            throw new IllegalArgumentException("portfolio url", e);
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost();
        if (!scheme.equals("https") && !scheme.equals("http")) {
            throw new IllegalArgumentException("portfolio url");
        }
        if (host == null || !host.contains(".") || host.startsWith(".") || host.endsWith(".") || uri.getRawUserInfo() != null) {
            throw new IllegalArgumentException("portfolio url");
        }
        return Optional.of(value);
    }
}
