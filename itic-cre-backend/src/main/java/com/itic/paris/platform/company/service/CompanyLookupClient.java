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
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(timeoutMs));
        factory.setReadTimeout(Duration.ofMillis(timeoutMs));
        this.client = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
    }

    /** Entreprises actives correspondant au texte saisi (5 au plus). Lève une exception si l'API ne répond pas. */
    public JsonNode search(String query) {
        return client.get()
                .uri(b -> b.path("/search").queryParam("q", query).queryParam("per_page", 5).queryParam("page", 1)
                        .queryParam("etat_administratif", "A").build())
                .header("Accept", "application/json")
                .retrieve()
                .body(JsonNode.class);
    }
}
