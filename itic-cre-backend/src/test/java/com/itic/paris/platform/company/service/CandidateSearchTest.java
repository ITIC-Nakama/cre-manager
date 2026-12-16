package com.itic.paris.platform.company.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Lot 15.8 (corrections du 16/12, point 1) : moteur de la recherche « Je cherche… », sans base ni réseau. */
class CandidateSearchTest {

    private static int score(String query, List<String> card, List<String> other) {
        return CandidateSearch.score(CandidateSearch.parse(query, null), new CandidateSearch.Document(card, other));
    }

    @Test
    @DisplayName("Saisie découpée en mots, mots vides ignorés ; « je cherche un profil » ne compte pas")
    void wordsAndStopWords() {
        assertThat(CandidateSearch.parse("Je cherche un profil de la Communication en alternance", null).words())
                .containsExactly("communication", "alternance");
        assertThat(CandidateSearch.parse("de la en", null).isEmpty()).isTrue();
    }

    @Test
    @DisplayName("Un mot suffit ; plus de mots trouvés = score plus haut ; carte en bonus")
    void anyWordRanksByCount() {
        List<String> card = List.of("Ressources humaines", "Paie");
        assertThat(score("marketing digital", card, List.of("stage marketing"))).isPositive();
        assertThat(score("marketing digital", card, List.of("marketing digital")))
                .isGreaterThan(score("marketing digital", card, List.of("marketing")));
        assertThat(score("paie", card, List.of())).isGreaterThan(score("paie", List.of(), List.of("paie")));
        assertThat(score("plomberie", card, List.of("paie"))).isZero();
    }

    @Test
    @DisplayName("Variantes : pluriel, féminin et famille (commercial / commerciale / commerce ; comptable / comptabilité ; réseaux / réseau)")
    void variants() {
        assertThat(score("commerciale", List.of(), List.of("commercial"))).isPositive();
        assertThat(score("commercial", List.of(), List.of("Commerce international"))).isPositive();
        assertThat(score("commerce", List.of(), List.of("commerciaux"))).isPositive();
        assertThat(score("comptabilité", List.of(), List.of("assistant comptable"))).isPositive();
        assertThat(score("comptable", List.of(), List.of("Comptabilité et gestion"))).isPositive();
        assertThat(score("réseaux sociaux", List.of(), List.of("gestion du reseau social"))).isEqualTo(20);
        assertThat(score("telephonique", List.of(), List.of("prospection téléphonique"))).isPositive();
        assertThat(score("dev", List.of(), List.of("Développeur full stack"))).isPositive();
    }

    @Test
    @DisplayName("Pas de faux amis : « Excel » ne trouve pas « excellent » ; « RH » et « 93 » à l'identique")
    void noFalseFriends() {
        assertThat(score("Excel", List.of(), List.of("excellente communication"))).isZero();
        assertThat(score("Excel", List.of(), List.of("Pack Office (Excel, Word)"))).isPositive();
        assertThat(score("RH", List.of(), List.of("rhum"))).isZero();
        assertThat(score("93", List.of("Seine-Saint-Denis (93)"), List.of())).isPositive();
        assertThat(score("93", List.of("Paris (75)"), List.of("930"))).isZero();
    }

    @Test
    @DisplayName("Synonymes (liste par défaut, puis liste réglée) : community manager = réseaux sociaux ; phoning ; RH = ressources humaines")
    void synonyms() {
        assertThat(score("Community manager", List.of(), List.of("animation des réseaux sociaux"))).isEqualTo(20);
        assertThat(score("phoning", List.of(), List.of("prospection téléphonique B2B"))).isPositive();
        assertThat(score("RH", List.of("Ressources humaines"), List.of())).isPositive();
        assertThat(CandidateSearch.score(CandidateSearch.parse("zorgle", "zorgle = paie\n# commentaire"),
                new CandidateSearch.Document(List.of(), List.of("paie")))).isPositive();
        assertThat(CandidateSearch.score(CandidateSearch.parse("Community manager", "zorgle = paie"),
                new CandidateSearch.Document(List.of(), List.of("réseaux sociaux")))).isZero();
    }
}
