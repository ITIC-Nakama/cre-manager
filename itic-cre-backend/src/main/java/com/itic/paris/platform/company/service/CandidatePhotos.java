package com.itic.paris.platform.company.service;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.Image;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;

/**
 * Corrections du 22/12 (Jules) : photo des cartes candidats de l'Espace entreprise. Le rendu carré du CV (JPEG sans
 * métadonnées, CvPhotoImages) est réduit au côté voulu : petit pour une photo nette, quelques pixels pour la version
 * floue. Réduire côté serveur, et non flouter en CSS, garantit qu'aucune image nette ne quitte le serveur.
 */
final class CandidatePhotos {

    private CandidatePhotos() {
    }

    /** Réduit l'image (carrée ou non : recadrée au centre) à side × side pixels, en JPEG. */
    static byte[] square(byte[] jpeg, int side) {
        try {
            BufferedImage source = ImageIO.read(new ByteArrayInputStream(jpeg));
            if (source == null) {
                throw new IllegalArgumentException("Image illisible");
            }
            int crop = Math.min(source.getWidth(), source.getHeight());
            BufferedImage square = source.getSubimage((source.getWidth() - crop) / 2, (source.getHeight() - crop) / 2, crop, crop);
            // Réduction en douceur (moyenne des pixels) : la version de 8 px est une tache de couleurs, pas un visage.
            Image scaled = square.getScaledInstance(side, side, Image.SCALE_AREA_AVERAGING);
            BufferedImage out = new BufferedImage(side, side, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = out.createGraphics();
            try {
                g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                g.drawImage(scaled, 0, 0, null);
            } finally {
                g.dispose();
            }
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            ImageIO.write(out, "jpg", bytes);
            return bytes.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
