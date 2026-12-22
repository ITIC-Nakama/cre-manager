package com.itic.paris.platform.company.model;

import java.text.Normalizer;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Lot 15.8 (corrections du 16/12, point 2) : nom complet affiché aux entreprises, par défaut, pour chaque formation de
 * l'annuaire. Les recruteurs ne connaissent pas les abréviations internes (CI, MCO, NDRC…) : on affiche le nom
 * complet, l'abréviation officielle entre parenthèses quand elle est connue, et l'année en clair.
 * <p>
 * Clé : niveau + nom court de la formation (celui du répertoire, ex. « CI - 1A »). Le back-office peut remplacer chaque
 * nom (colonne public_name) ; une valeur vide revient à ce nom par défaut. Les textes sont ici, et non dans une
 * migration, parce que la base de production est en SQL_ASCII (migrations en ASCII seul).
 */
public final class ProgramPublicNames {

    private static final Map<String, String> DEFAULTS = new HashMap<>();

    static {
        // BTS · Bac+2
        bts("SIO - 1A", "Services informatiques aux organisations (SIO) · 1re année");
        bts("SIO - 2A - SISR", "Services informatiques aux organisations (SIO) · 2e année, option SISR");
        bts("SIO - 2A - SLAM", "Services informatiques aux organisations (SIO) · 2e année, option SLAM");
        bts("CI - 1A", "Commerce international · 1re année");
        bts("CI - 2A", "Commerce international · 2e année");
        bts("MCO - 1A", "Management commercial opérationnel (MCO) · 1re année");
        bts("MCO - 2A", "Management commercial opérationnel (MCO) · 2e année");
        bts("NDRC - 1A", "Négociation et digitalisation de la relation client (NDRC) · 1re année");
        bts("NDRC - 2A", "Négociation et digitalisation de la relation client (NDRC) · 2e année");
        bts("COM - 1A", "Communication · 1re année");
        bts("COM - 2A", "Communication · 2e année");
        bts("TP RH", "Titre pro Ressources humaines");
        bts("TP Responsable d'établissement", "Titre pro Responsable d'établissement marchand ou touristique");
        bts("SAM / GPME - 1A", "Gestion de la PME (GPME) · 1re année");
        bts("SAM / GPME - 2A", "Gestion de la PME (GPME) · 2e année");
        bts("CG - 1A", "Comptabilité et gestion (CG) · 1re année");
        bts("CG - 2A", "Comptabilité et gestion (CG) · 2e année");
        bts("B/A - 1A", "Banque et assurance · 1re année");
        bts("B/A - 2A", "Banque et assurance · 2e année");
        bts("PI - 1A", "Professions immobilières (PI) · 1re année");
        bts("PI - 2A", "Professions immobilières (PI) · 2e année");
        bts("TP Santé", "Titre pro Santé");
        // Bachelor · Bac+3
        bachelor("Cybersécurité / Cloud", "Cybersécurité et cloud");
        bachelor("Développeur Full Stack", "Développeur full stack");
        bachelor("Business Développeur", "Business developer (commerce)");
        bachelor("CMDE", "Communication et marketing digital (CMDE)");
        bachelor("RH", "Ressources humaines");
        bachelor("FCG", "Finance et contrôle de gestion (FCG)");
        // Mastère · Bac+5
        // Corrections du 22/12 (Jules) : l'année en clair comme pour les BTS (« 1re année »), jamais « M1 » ou « M2 ».
        mastere("Cyber - M1", "Cybersécurité · 1re année");
        mastere("Cyber - M2", "Cybersécurité · 2e année");
        mastere("Fullstack - M1", "Développeur full stack · 1re année");
        mastere("Fullstack - M2", "Développeur full stack · 2e année");
        mastere("MSC - M1", "Commerce · 1re année");
        mastere("MSC - M2", "Commerce · 2e année");
        mastere("Communication - M1", "Communication · 1re année");
        mastere("Communication - M2", "Communication · 2e année");
        mastere("MRH - M1", "Ressources humaines · 1re année");
        mastere("MRH - M2", "Ressources humaines · 2e année");
        mastere("MSFO - M1", "Finance · 1re année");
        mastere("MSFO - M2", "Finance · 2e année");
    }

    private ProgramPublicNames() {
    }

    private static void bts(String label, String name) {
        DEFAULTS.put(key(CompanySpaceProgram.Level.BTS, label), name);
    }

    private static void bachelor(String label, String name) {
        DEFAULTS.put(key(CompanySpaceProgram.Level.BACHELOR, label), name);
    }

    private static void mastere(String label, String name) {
        DEFAULTS.put(key(CompanySpaceProgram.Level.MASTERE, label), name);
    }

    /** Clé insensible aux accents, à la casse et aux espaces : « CI - 1A » = « ci-1a ». */
    static String key(CompanySpaceProgram.Level level, String label) {
        String n = label == null ? "" : Normalizer.normalize(label, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "");
        return level + ":" + n;
    }

    /** Nom complet par défaut de cette formation, s'il est connu. */
    public static Optional<String> defaultFor(CompanySpaceProgram.Level level, String label) {
        if (level == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(DEFAULTS.get(key(level, label)));
    }

    /** « BTS · Bac+2 », « Bachelor · Bac+3 », « Mastère · Bac+5 » (point 3). */
    public static String levelName(CompanySpaceProgram.Level level) {
        return switch (level) {
            case BTS -> "BTS · Bac+2";
            case BACHELOR -> "Bachelor · Bac+3";
            case MASTERE -> "Mastère · Bac+5";
        };
    }
}
