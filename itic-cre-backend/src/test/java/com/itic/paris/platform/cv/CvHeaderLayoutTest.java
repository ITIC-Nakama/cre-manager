package com.itic.paris.platform.cv;

import com.itic.paris.platform.auth.model.Student;
import com.itic.paris.platform.cv.model.CvBuilderOptions;
import com.itic.paris.platform.cv.model.CvTemplate;
import com.itic.paris.platform.cv.model.dtos.builder.CvDraftData;
import com.itic.paris.platform.cv.repository.CvPhotoRepository;
import com.itic.paris.platform.cv.service.CvPhotoService;
import com.itic.paris.platform.cv.service.CvRenderService;
import com.itic.paris.platform.cv.service.CvRenderService.CvRenderOptions;
import com.itic.paris.platform.shared.storage.ICloudStorage;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.contentstream.PDFStreamEngine;
import org.apache.pdfbox.contentstream.operator.DrawObject;
import org.apache.pdfbox.contentstream.operator.Operator;
import org.apache.pdfbox.contentstream.operator.state.Concatenate;
import org.apache.pdfbox.contentstream.operator.state.Restore;
import org.apache.pdfbox.contentstream.operator.state.Save;
import org.apache.pdfbox.contentstream.operator.state.SetGraphicsStateParameters;
import org.apache.pdfbox.contentstream.operator.state.SetMatrix;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.graphics.PDXObject;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.util.Matrix;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.awt.Color;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * En-tete des CV generes (demande de Jules, 10/12). Classique et Lineaire, ou le logo etait a cote de la photo : logo
 * ITIC tout en haut a droite, a une taille lisible ; photo juste en dessous, sur le meme bord droit ; sans photo, le
 * logo seul, sans emplacement vide. Moderne et Bandeau gardent leur maquette (logo en haut a gauche, au-dessus du nom,
 * photo a droite : decision de Samuel du 10/12). Partout : nom et coordonnees ni decales ni coupes, CV d'une page
 * toujours sur une page. Le 11/12, logo reduit d'environ 40 % dans les quatre modeles (trop gros, retour de Jules) :
 * la place gagnee revient au contenu, un CV long ne prend pas de page de plus. Puis (retour de Jules, 11/12) : dans
 * Classique et Lineaire, le logo quitte l'en-tete pour le bas a droite de chaque page ; la photo reste seule en haut a
 * droite et le nom, les coordonnees et le profil reprennent la largeur. Moderne et Bandeau : logo reduit, en haut a
 * gauche. Mesure faite sur le vrai PDF (position des images dessinees) et sur le HTML de
 * l'apercu. Donnees et photo fictives (CvSampleFixtures, image unie generee).
 */
class CvHeaderLayoutTest {

    private static final float MM = 72f / 25.4f;
    /** Bord droit du contenu : page A4 (210 mm) moins la marge de 15 mm commune a tous les modeles. */
    private static final float RIGHT_EDGE_MM = 195f;
    /** Hauteur d'une page A4. */
    private static final float PAGE_HEIGHT_MM = 297f;
    /**
     * Largeur du logo de Classique et Lineaire : 26,4 mm (44 mm le 10/12, reduit d'environ 40 % le 11/12 : trop gros,
     * retour de Jules), en bas a droite de chaque page depuis le 11/12. Moderne : 19,8 mm (33 avant). Bandeau :
     * 18,6 mm (31 avant), tous deux en haut a gauche.
     */
    private static final float LOGO_MM = 26.4f;
    private static final java.util.Map<CvTemplate, Float> LOGO_LEFT_MM =
            java.util.Map.of(CvTemplate.MODERNE, 19.8f, CvTemplate.BANDEAU, 18.6f);

    private final ICloudStorage storage = mock(ICloudStorage.class);
    private final CvRenderService renderService =
            new CvRenderService(new CvPhotoService(storage, mock(CvPhotoRepository.class)));

    @ParameterizedTest(name = "{0}")
    @EnumSource(value = CvTemplate.class, names = {"CLASSIQUE", "LINEAIRE"})
    @DisplayName("Avec photo : photo seule en haut a droite, a la hauteur du nom ; logo ITIC en bas a droite de la page")
    void photoTopRightAndLogoAtTheBottom(CvTemplate template) throws IOException {
        Header header = header(template, true);

        assertThat(header.photo).as("photo dessinee").isNotNull();
        assertThat(header.photo.rightMm()).as("photo contre le bord droit").isCloseTo(RIGHT_EDGE_MM, within(1f));
        assertThat(header.photo.topMm()).as("photo tout en haut du contenu (marge de 15 mm)").isCloseTo(15f, within(1f));
        assertThat(header.photo.topMm()).as("photo au niveau du nom, pas dessous").isLessThan(header.nameTopMm);
        assertPageLogo(header.logo);
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(value = CvTemplate.class, names = {"CLASSIQUE", "LINEAIRE"})
    @DisplayName("Sans photo : rien en haut a droite, aucun emplacement (PDF et apercu) ; le logo reste en bas a droite")
    void withoutPhotoNothingTopRight(CvTemplate template) throws IOException {
        Header without = header(template, false);

        assertThat(without.photo).as("aucune photo dessinee").isNull();
        assertPageLogo(without.logo);

        // Aucun emplacement photo reserve, ni dans le PDF, ni dans l'apercu quand l'etudiant ne veut pas de photo.
        CvDraftData data = data(false);
        assertThat(renderService.renderHtml(student(false), data, options(template))).doesNotContain("data-cv-photo");
        assertThat(renderService.renderPreviewHtml(student(false), data, options(template))).doesNotContain("data-cv-photo");
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(value = CvTemplate.class, names = {"CLASSIQUE", "LINEAIRE"})
    @DisplayName("Logo en bas a droite de CHAQUE page, dans la marge basse : CV long de deux pages, avec et sans photo")
    void logoOnEveryPage(CvTemplate template) throws IOException {
        for (boolean withPhoto : new boolean[]{true, false}) {
            CvDraftData data = CvSampleFixtures.longCv();
            data.getIdentite().setAfficherPhoto(withPhoto);
            byte[] pdf = renderService.renderPdf(student(withPhoto), data, options(template)).bytes();
            try (PDDocument doc = Loader.loadPDF(pdf)) {
                assertThat(doc.getNumberOfPages()).isEqualTo(2);
                for (int i = 0; i < doc.getNumberOfPages(); i++) {
                    PDPage page = doc.getPage(i);
                    ImageBoxes images = new ImageBoxes(page.getMediaBox().getHeight());
                    images.processPage(page);
                    List<Box> logos = images.boxes.stream().filter(b -> b.pixelHeight == 240 && b.pixelWidth > 900).toList();
                    assertThat(logos).as("%s %s photo, page %d : un logo", template, withPhoto ? "avec" : "sans", i + 1).hasSize(1);
                    assertPageLogo(logos.get(0));
                }
            }
        }
    }

    /**
     * Logo du pied de page (Classique et Lineaire) : 26,4 mm, bord droit du contenu, bas a 5 mm du bord de la feuille,
     * entierement dans la marge basse (sous les 282 mm ou s'arrete le contenu) : il ne peut rien chevaucher.
     */
    private static void assertPageLogo(Box logo) {
        assertThat(logo.widthMm()).as("largeur du logo, reduite d'environ 40 %").isCloseTo(LOGO_MM, within(0.5f));
        assertThat(logo.rightMm()).as("logo contre le bord droit").isCloseTo(RIGHT_EDGE_MM, within(1f));
        assertThat(PAGE_HEIGHT_MM - logo.bottomMm()).as("marge sous le logo").isCloseTo(5f, within(0.5f));
        assertThat(logo.topMm()).as("logo dans la marge basse, sous le contenu").isGreaterThanOrEqualTo(PAGE_HEIGHT_MM - 15f);
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(value = CvTemplate.class, names = {"CLASSIQUE", "LINEAIRE"})
    @DisplayName("Photo demandee mais introuvable : ni l'apercu ni le PDF ne reservent d'emplacement ; avec photo, l'apercu la rend cliquable")
    void noEmptySlotEvenWhenPhotoIsWanted(CvTemplate template) {
        CvDraftData data = data(true);
        Student noPicture = student(false);
        assertThat(renderService.renderPreviewHtml(noPicture, data, options(template))).doesNotContain("data-cv-photo");
        assertThat(renderService.renderHtml(noPicture, data, options(template))).doesNotContain("data-cv-photo");
        // Avec une photo, l'apercu garde son reperage (bouton « Changer la photo » pose par la page de l'editeur).
        assertThat(renderService.renderPreviewHtml(student(true), data, options(template))).contains("data-cv-photo=\"photo\"");
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(value = CvTemplate.class, names = {"MODERNE", "BANDEAU"})
    @DisplayName("Moderne et Bandeau inchanges (maquettes de Jules) : logo en haut a gauche au-dessus du nom, photo en haut a droite")
    void modernAndBannerKeepTheLogoTopLeft(CvTemplate template) throws IOException {
        for (boolean withPhoto : new boolean[]{true, false}) {
            Header h = header(template, withPhoto);
            float logoLeft = h.logo.x / MM;
            assertThat(logoLeft).as("%s : logo aligne a gauche sur le nom", template).isCloseTo(h.nameLeftMm, within(1f));
            assertThat(h.logo.bottomMm()).as("%s : logo au-dessus du nom", template).isLessThan(h.nameTopMm);
            assertThat(h.logo.widthMm()).as("%s : logo reduit d'environ 40 %%", template)
                    .isCloseTo(LOGO_LEFT_MM.get(template), within(0.5f));
            if (withPhoto) {
                assertThat(h.photo).as("photo dessinee").isNotNull();
                assertThat(h.photo.rightMm()).as("%s : photo contre le bord droit", template).isCloseTo(RIGHT_EDGE_MM, within(1f));
                assertThat(h.photo.topMm()).as("%s : photo en haut, a la hauteur du logo", template)
                        .isCloseTo(h.logo.topMm(), within(1f));
            } else {
                assertThat(h.photo).as("aucune photo dessinee").isNull();
            }
        }
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(CvTemplate.class)
    @DisplayName("Nom et coordonnees a gauche : meme place avec ou sans photo, jamais coupes")
    void nameAndContactsUntouched(CvTemplate template) throws IOException {
        Header with = header(template, true);
        Header without = header(template, false);
        for (Header h : List.of(with, without)) {
            assertThat(h.nameLine.trim()).isEqualToIgnoringCase("Amina Diallo");
            // La ligne des coordonnees tient sur une ligne : rien de repousse a la ligne par la colonne de droite.
            assertThat(h.text.split("\\R")).as("coordonnees sur une seule ligne")
                    .anyMatch(l -> l.contains("06 12 34 56 78") && l.contains("amina.diallo@example.com") && l.contains("Paris 11e"));
            assertThat(h.nameLeftMm).as("nom a gauche, ni decale ni coupe").isLessThan(RIGHT_EDGE_MM - LOGO_MM);
        }
        assertThat(without.nameLeftMm).isCloseTo(with.nameLeftMm, within(0.5f));
        assertThat(without.nameTopMm).isCloseTo(with.nameTopMm, within(0.5f));
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(CvTemplate.class)
    @DisplayName("Un CV d'une page reste sur une page, avec et sans photo (Classique et Lineaire : le logo en pied de page ne prend pas de place)")
    void onePageCvStaysOnOnePage(CvTemplate template) throws IOException {
        assertThat(renderService.renderPdf(student(true), data(true), options(template)).pageCount())
                .as("%s : CV complet avec photo", template).isEqualTo(1);
        assertThat(renderService.renderPdf(student(false), data(false), options(template)).pageCount())
                .as("%s : CV complet sans photo", template).isEqualTo(1);
    }

    @org.junit.jupiter.api.Test
    @DisplayName("Classique : plus de pied « Etudiant(e) ITIC Paris » au-dessus du logo (doublon, Jules 14/12), ni dans le PDF ni dans l'apercu")
    void classiqueHasNoStudentFooterAnymore() throws IOException {
        CvDraftData data = data(true);
        assertThat(renderService.renderHtml(student(true), data, options(CvTemplate.CLASSIQUE))).doesNotContain("class=\"itic-footer\"");
        assertThat(renderService.renderPreviewHtml(student(true), data, options(CvTemplate.CLASSIQUE))).doesNotContain("class=\"itic-footer\"");
        byte[] pdf = renderService.renderPdf(student(true), data, options(CvTemplate.CLASSIQUE)).bytes();
        try (org.apache.pdfbox.pdmodel.PDDocument doc = org.apache.pdfbox.Loader.loadPDF(pdf)) {
            String text = new org.apache.pdfbox.text.PDFTextStripper().getText(doc);
            assertThat(text).doesNotContain("Enseignement supérieur privé");
        }
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(CvTemplate.class)
    @DisplayName("Un CV long reste sur deux pages, avec et sans photo (le logo reduit n'ajoute pas de page)")
    void longCvKeepsItsPageCount(CvTemplate template) throws IOException {
        for (boolean withPhoto : new boolean[]{true, false}) {
            CvDraftData data = CvSampleFixtures.longCv();
            data.getIdentite().setAfficherPhoto(withPhoto);
            assertThat(renderService.renderPdf(student(withPhoto), data, options(template)).pageCount())
                    .as("%s : CV long %s photo", template, withPhoto ? "avec" : "sans").isEqualTo(2);
        }
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(value = CvTemplate.class, names = {"CLASSIQUE", "LINEAIRE"})
    @DisplayName("Classique et Lineaire : le nom, les coordonnees et le profil reprennent la largeur liberee par le logo")
    void headerUsesTheFreedSpace(CvTemplate template) throws IOException {
        // Poste vise assez long pour passer a la ligne : sa premiere ligne montre la largeur donnee au bloc d'identite.
        String titre = "Developpeuse full-stack en alternance, specialisee Java, Spring Boot, React et TypeScript, "
                + "a la recherche d'un contrat de 12 mois";
        for (boolean withPhoto : new boolean[]{true, false}) {
            CvDraftData data = data(withPhoto);
            data.getIdentite().setTitre(titre);
            byte[] pdf = renderService.renderPdf(student(withPhoto), data, options(template)).bytes();
            float titleRight = firstLineRight(pdf, titre);
            float profileRight = firstLineRight(pdf, data.getAccroche());
            // Avant : 147 mm (colonne logo de 44 mm) puis 164,6 mm (logo de 26,4 mm) pour l'identite.
            if (withPhoto) {
                Header h = header(template, true);
                assertThat(titleRight).as("%s avec photo : poste vise a cote de la photo", template)
                        .isGreaterThan(145f).isLessThan(h.photo.x / MM);
            } else {
                assertThat(titleRight).as("%s sans photo : poste vise sur toute la largeur", template).isGreaterThan(180f);
            }
            assertThat(titleRight).isLessThanOrEqualTo(RIGHT_EDGE_MM + 0.5f);
            assertThat(profileRight).as("%s : profil sur toute la largeur", template)
                    .isGreaterThan(180f).isLessThanOrEqualTo(RIGHT_EDGE_MM + 0.5f);
        }
    }

    /** Bord droit (mm) de la premiere ligne de la page 1 par laquelle commence ce texte. */
    private static float firstLineRight(byte[] pdf, String fullText) throws IOException {
        String expected = fullText.replaceAll("\\s+", " ");
        float[] right = {0f};
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            PDFTextStripper stripper = new PDFTextStripper() {
                @Override
                protected void writeString(String text, List<org.apache.pdfbox.text.TextPosition> positions) {
                    String line = text.trim().replaceAll("\\s+", " ");
                    if (right[0] == 0f && line.length() > 10 && expected.startsWith(line)) {
                        for (org.apache.pdfbox.text.TextPosition g : positions) {
                            right[0] = Math.max(right[0], (g.getXDirAdj() + g.getWidthDirAdj()) / MM);
                        }
                    }
                }
            };
            stripper.setStartPage(1);
            stripper.setEndPage(1);
            stripper.getText(doc);
        }
        assertThat(right[0]).as("ligne trouvee : " + expected.substring(0, 20)).isGreaterThan(0f);
        return right[0];
    }

    @ParameterizedTest(name = "{0}")
    @EnumSource(CvTemplate.class)
    @DisplayName("Aucun texte ne passe sous le logo ou la photo, avec ou sans profil (le texte qui remonte contourne la colonne)")
    void noTextUnderTheLogoOrThePhoto(CvTemplate template) throws IOException {
        for (boolean withSummary : new boolean[]{true, false}) {
            CvDraftData data = data(true);
            if (!withSummary) {
                data.setAccroche("");
            }
            byte[] pdf = renderService.renderPdf(student(true), data, options(template)).bytes();
            try (PDDocument doc = Loader.loadPDF(pdf)) {
                PDPage page = doc.getPage(0);
                ImageBoxes images = new ImageBoxes(page.getMediaBox().getHeight());
                images.processPage(page);
                List<Box> brand = images.boxes.stream().filter(b -> b.pixelWidth != 170).toList();
                assertThat(brand).as("logo et photo dessines").hasSize(2);
                List<String> overlaps = new ArrayList<>();
                PDFTextStripper stripper = new PDFTextStripper() {
                    @Override
                    protected void writeString(String text, List<org.apache.pdfbox.text.TextPosition> positions) {
                        for (org.apache.pdfbox.text.TextPosition g : positions) {
                            if (g.getUnicode().isBlank()) {
                                continue;
                            }
                            float left = g.getXDirAdj() / MM;
                            float right = (g.getXDirAdj() + g.getWidthDirAdj()) / MM;
                            float bottom = g.getYDirAdj() / MM;
                            float top = bottom - g.getHeightDir() / MM;
                            for (Box b : brand) {
                                float boxLeft = b.x / MM;
                                if (right > boxLeft && left < b.rightMm() && bottom > b.topMm() && top < b.bottomMm()) {
                                    overlaps.add(text);
                                    return;
                                }
                            }
                        }
                    }
                };
                stripper.setStartPage(1);
                stripper.setEndPage(1);
                stripper.getText(doc);
                assertThat(overlaps).as("%s, profil %s : texte sous le logo ou la photo", template, withSummary).isEmpty();
            }
        }
    }

    // ─── Outils ──────────────────────────────────────────────────────────────────────

    private record Box(float x, float y, float w, float h, float pageHeight, int pixelWidth, int pixelHeight) {
        float widthMm() { return w / MM; }
        float rightMm() { return (x + w) / MM; }
        float topMm() { return (pageHeight - (y + h)) / MM; }
        float bottomMm() { return (pageHeight - y) / MM; }
    }

    private record Header(Box logo, Box photo, String text, String nameLine, float nameLeftMm, float nameTopMm) {
    }

    private Header header(CvTemplate template, boolean withPhoto) throws IOException {
        byte[] pdf = renderService.renderPdf(student(withPhoto), data(withPhoto), options(template)).bytes();
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            PDPage page = doc.getPage(0);
            ImageBoxes images = new ImageBoxes(page.getMediaBox().getHeight());
            images.processPage(page);
            // Logo ITIC (PNG 937 x 240 marine ou 929 x 240 blanc) ; le petit symbole du pied (170 x 240) est ecarte.
            Box logo = images.boxes.stream().filter(b -> b.pixelHeight == 240 && b.pixelWidth > 900).findFirst()
                    .orElseThrow(() -> new AssertionError("logo introuvable dans le PDF " + template));
            Box photo = images.boxes.stream().filter(b -> b.pixelHeight != 240).findFirst().orElse(null);

            float[] name = new float[]{Float.MAX_VALUE, 0};
            String[] nameLine = {""};
            PDFTextStripper stripper = new PDFTextStripper() {
                @Override
                protected void writeString(String text, List<org.apache.pdfbox.text.TextPosition> positions) throws IOException {
                    if (name[0] == Float.MAX_VALUE && text.trim().equalsIgnoreCase("Amina Diallo")) {
                        name[0] = positions.get(0).getXDirAdj() / MM;
                        name[1] = positions.get(0).getYDirAdj() / MM;
                        nameLine[0] = text;
                    }
                    super.writeString(text, positions);
                }
            };
            stripper.setStartPage(1);
            stripper.setEndPage(1);
            String text = stripper.getText(doc);
            assertThat(name[0]).as("nom trouve dans le PDF " + template).isLessThan(Float.MAX_VALUE);
            return new Header(logo, photo, text, nameLine[0], name[0], name[1]);
        }
    }

    private Student student(boolean withPicture) {
        Student student = new Student();
        student.setId(UUID.randomUUID());
        if (withPicture) {
            student.setProfilePicture("profiles/photo-fictive.png");
        }
        return student;
    }

    private CvDraftData data(boolean showPhoto) {
        CvDraftData data = CvSampleFixtures.fullCv();
        data.getIdentite().setAfficherPhoto(showPhoto);
        return data;
    }

    private CvRenderOptions options(CvTemplate template) {
        try {
            byte[] photo = CvPhotoTestImages.png(300, 360, new Color(0x9AA8BF));
            when(storage.downloadFile(anyString())).thenAnswer(inv -> new ByteArrayInputStream(photo));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        return new CvRenderOptions(template, CvBuilderOptions.DEFAULT_ACCENT_COLOR, "fr");
    }

    /** Position et taille de chaque image dessinee sur la page (exemple PrintImageLocations de PDFBox). */
    private static final class ImageBoxes extends PDFStreamEngine {
        private final List<Box> boxes = new ArrayList<>();
        private final float pageHeight;

        ImageBoxes(float pageHeight) {
            this.pageHeight = pageHeight;
            addOperator(new Concatenate(this));
            addOperator(new DrawObject(this));
            addOperator(new SetGraphicsStateParameters(this));
            addOperator(new Save(this));
            addOperator(new Restore(this));
            addOperator(new SetMatrix(this));
        }

        @Override
        protected void processOperator(Operator operator, List<COSBase> operands) throws IOException {
            if ("Do".equals(operator.getName())) {
                PDXObject xobject = getResources().getXObject((COSName) operands.get(0));
                if (xobject instanceof PDImageXObject image) {
                    Matrix m = getGraphicsState().getCurrentTransformationMatrix();
                    boxes.add(new Box(m.getTranslateX(), m.getTranslateY(), m.getScalingFactorX(), m.getScalingFactorY(),
                            pageHeight, image.getWidth(), image.getHeight()));
                } else if (xobject instanceof PDFormXObject form) {
                    showForm(form);
                }
            } else {
                super.processOperator(operator, operands);
            }
        }
    }
}
