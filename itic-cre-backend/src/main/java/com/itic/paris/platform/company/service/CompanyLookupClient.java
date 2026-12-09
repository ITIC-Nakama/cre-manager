package com.itic.paris.platform.company.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;

/**
 * Lot 15.2 : appel de l'API publique « Recherche d'entreprises » (https://recherche-entreprises.api.gouv.fr, sans clé).
 * Délais courts : si l'API est lente ou absente, le formulaire passe en saisie manuelle sans jamais bloquer.
 */
@Component
public class CompanyLookupClient {

    private final RestClient client;

    public CompanyLookupClient(@Value("${app.company-space.lookup.base-url:https://recherche-entreprises.api.gouv.fr}") String baseUrl,
                               @Value("${app.company-space.lookup.timeout-ms:3000}") int timeoutMs) {
        // Délai total annoncé (3 s par défaut) : un tiers pour la connexion, le reste pour la réponse.
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        int connect = Math.max(1, timeoutMs / 3);
        factory.setConnectTimeout(Duration.ofMillis(connect));
        factory.setReadTimeout(Duration.ofMillis(Math.max(1, timeoutMs - connect)));
        this.client = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
    }

    /** Entreprises actives correspondant au texte saisi (5 au plus). Lève une exception si l'API ne répond pas. */
    public JsonNode search(String query) {
        return client.get()
                // Texte saisi passé en variable : ses accolades ou « & » ne sont jamais lus comme un gabarit d'adresse.
                .uri(b -> b.path("/search").queryParam("q", "{q}").queryParam("per_page", 5).queryParam("page", 1)
                        .queryParam("etat_administratif", "A").build(java.util.Map.of("q", query)))
                .header("Accept", "application/json")
                .retrieve()
                .body(JsonNode.class);
    }
}
