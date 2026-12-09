package com.itic.paris.platform.cv;

import com.itic.paris.platform.cv.migration.CvFeedbackTransfer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.ByteBuffer;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Découpage des anciens retours repris dans la messagerie (V66_2) : 3 900 octets UTF-8 au plus par message (la base
 * de production est en SQL_ASCII, où varchar(4000) compte des octets), sans jamais couper un caractère en deux.
 */
class CvFeedbackSplitTest {

    @Test
    @DisplayName("Court : un seul message, sans numérotation ; fins de ligne unifiées, espaces retirés ; vide : aucun message")
    void shortTextIsOneMessage() {
        assertThat(CvFeedbackTransfer.split("  Bonne base.\r\nPrécise ton anglais.  ")).containsExactly("Bonne base.\nPrécise ton anglais.");
        assertThat(CvFeedbackTransfer.split("   ")).isEmpty();
        assertThat(CvFeedbackTransfer.split(null)).isEmpty();
    }

    @Test
    @DisplayName("Limite en octets et non en caractères : 3 900 octets passent tels quels, 1 950 « é » (3 900 octets) aussi, 1 951 non")
    void limitIsInBytes() {
        assertThat(CvFeedbackTransfer.split("a".repeat(3900))).hasSize(1);
        assertThat(CvFeedbackTransfer.split("é".repeat(1950))).hasSize(1);
        List<String> parts = CvFeedbackTransfer.split("é".repeat(1951));
        assertThat(parts).hasSize(2);
        assertThat(parts.get(0)).endsWith("(1/2)");
        assertThat(parts.get(1)).endsWith("(2/2)");
        parts.forEach(p -> assertThat(CvFeedbackTransfer.utf8Length(p)).isLessThanOrEqualTo(CvFeedbackTransfer.MAX_BYTES));
    }

    @Test
    @DisplayName("Long retour accentué avec emojis (10 000 caractères) : morceaux ≤ 3 900 octets, UTF-8 valide, rien de perdu, numérotés")
    void longAccentedTextWithEmojis() throws Exception {
        String sentence = "Très bien : précise l'expérience chez Café Œuvre — résultats chiffrés 👍🏽 et équipe 👨‍👩‍👧‍👦 ! ";
        String text = sentence.repeat(10000 / sentence.length() + 1).substring(0, 10000).strip();
        List<String> parts = CvFeedbackTransfer.split(text);

        assertThat(parts.size()).isGreaterThan(2);
        StringBuilder rebuilt = new StringBuilder();
        for (int i = 0; i < parts.size(); i++) {
            String part = parts.get(i);
            assertThat(CvFeedbackTransfer.utf8Length(part)).isLessThanOrEqualTo(CvFeedbackTransfer.MAX_BYTES);
            assertValidUtf8(part);
            String suffix = "\n\n(" + (i + 1) + "/" + parts.size() + ")";
            assertThat(part).endsWith(suffix);
            rebuilt.append(part, 0, part.length() - suffix.length());
        }
        // Les coupes se font sur des espaces (retirés aux bords des morceaux) : le texte, sans espaces, est intact.
        assertThat(rebuilt.toString().replaceAll("\\s", "")).isEqualTo(text.replaceAll("\\s", ""));
    }

    @Test
    @DisplayName("Sans espace : coupe entre deux caractères visibles, jamais au milieu d'un emoji composé ou d'une lettre accentuée décomposée")
    void neverSplitsAGrapheme() {
        String family = "👨‍👩‍👧‍👦"; // 25 octets, un seul caractère visible
        String decomposed = "é"; // « é » en deux points de code
        String text = (family + decomposed).repeat(400);
        List<String> parts = CvFeedbackTransfer.split(text);

        assertThat(parts).hasSizeGreaterThan(1);
        StringBuilder rebuilt = new StringBuilder();
        for (int i = 0; i < parts.size(); i++) {
            String suffix = "\n\n(" + (i + 1) + "/" + parts.size() + ")";
            String body = parts.get(i).substring(0, parts.get(i).length() - suffix.length());
            assertThat(body.startsWith(family) || body.startsWith(decomposed)).as("début du morceau %d", i + 1).isTrue();
            assertThat(body.endsWith(family) || body.endsWith(decomposed)).as("fin du morceau %d", i + 1).isTrue();
            rebuilt.append(body);
        }
        assertThat(rebuilt.toString()).isEqualTo(text);
    }

    @Test
    @DisplayName("Un seul caractère visible plus gros que la limite (lettre + 3 000 accents combinants, 6 001 octets) : coupé entre "
            + "ses points de code, chaque morceau ≤ 3 900 octets et en UTF-8 valide (sinon la migration échouerait au démarrage)")
    void oversizedGraphemeFallsBackToCodePoints() throws Exception {
        String zalgo = "e" + "́".repeat(3000);
        String text = "Avant " + zalgo + " après";
        List<String> parts = CvFeedbackTransfer.split(text);

        assertThat(parts).hasSizeGreaterThan(1);
        StringBuilder rebuilt = new StringBuilder();
        for (int i = 0; i < parts.size(); i++) {
            String part = parts.get(i);
            assertThat(CvFeedbackTransfer.utf8Length(part)).isLessThanOrEqualTo(CvFeedbackTransfer.MAX_BYTES);
            assertValidUtf8(part);
            String suffix = "\n\n(" + (i + 1) + "/" + parts.size() + ")";
            rebuilt.append(part, 0, part.length() - suffix.length());
        }
        assertThat(rebuilt.toString().replaceAll("\\s", "")).isEqualTo(text.replaceAll("\\s", ""));
    }

    private static void assertValidUtf8(String part) throws CharacterCodingException {
        byte[] bytes = part.getBytes(StandardCharsets.UTF_8);
        String decoded = StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(bytes)).toString();
        assertThat(decoded).isEqualTo(part).doesNotContain("�");
    }
}
