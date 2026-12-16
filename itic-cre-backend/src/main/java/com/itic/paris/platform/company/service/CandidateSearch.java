package com.itic.paris.platform.company.service;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Lot 15.8 (corrections du 16/12, point 1) : moteur de la recherche « Je cherche… » de l'Espace entreprise.
 * <ul>
 *   <li>la saisie est découpée en mots, les mots vides (de, la, en…) sont ignorés ;</li>
 *   <li>un profil remonte dès qu'un mot correspond ; ceux qui contiennent le plus de mots passent en premier ;</li>
 *   <li>variantes : pluriel, féminin et famille de mots (commercial / commerciale / commerce, comptable /
 *   comptabilité) par une racine commune, et début de mot (« dev » trouve « développeur ») ;</li>
 *   <li>synonymes : une petite liste modifiable dans le back-office (« community manager = réseaux sociaux »).</li>
 * </ul>
 * Pur calcul, sans base ni réseau : testé seul.
 */
public final class CandidateSearch {

    /** Liste par défaut, modifiable dans le back-office (un groupe par ligne, expressions séparées par « = »). */
    public static final String DEFAULT_SYNONYMS = String.join("\n",
            "community manager = réseaux sociaux = social media = community management",
            "phoning = prospection téléphonique = téléprospection",
            "RH = ressources humaines",
            "commercial = vente = business developer",
            "marketing digital = webmarketing = marketing numérique",
            "développeur = développement web = programmation",
            "cybersécurité = sécurité informatique",
            "comptabilité = comptable");

    private static final Pattern NON_WORD = Pattern.compile("[^a-z0-9]+");

    /** Mots ignorés : articles, prépositions, et la formule « je cherche un profil ». */
    private static final Set<String> STOP_WORDS = Set.of(
            "de", "du", "des", "la", "le", "les", "l", "d", "en", "et", "a", "au", "aux", "un", "une", "pour", "par",
            "sur", "avec", "chez", "ou", "dans", "sans", "the", "of", "and", "in", "to", "je", "cherche", "recherche",
            "profil", "profils", "candidat", "candidats", "candidate", "etudiant", "etudiants", "etudiante", "qui",
            "est", "sont");

    /** Terminaisons retirées pour trouver la racine (de la plus longue à la plus courte), après le pluriel. */
    private static final String[] SUFFIXES = {
            "issement", "ement", "ation", "ique", "able", "ite", "euse", "rice", "eur", "ion", "ale", "ee", "al", "e"};

    /** Racine retirée d'une terminaison : au moins 5 lettres pour en chercher les mots de la même famille. */
    private static final int MIN_STEM = 5;

    private CandidateSearch() {
    }

    // ─── La saisie ────────────────────────────────────────────────────────────────────

    /** Un groupe de synonymes déclenché par la saisie : les mots qu'il couvre et les autres façons de le dire. */
    record Expansion(Set<String> coveredWords, List<List<String>> alternatives) {
    }

    /** La saisie préparée : ses mots (sans doublon ni mot vide) et ses groupes de synonymes. */
    public record Query(List<String> words, List<Expansion> expansions) {
        public boolean isEmpty() {
            return words.isEmpty();
        }
    }

    public static Query parse(String text, String synonyms) {
        List<String> tokens = tokens(text).stream().filter(CandidateSearch::meaningful).toList();
        List<String> words = List.copyOf(new LinkedHashSet<>(tokens));
        List<Expansion> expansions = new ArrayList<>();
        for (List<List<String>> group : synonymGroups(synonyms)) {
            for (List<String> phrase : group) {
                if (!phrase.isEmpty() && containsSequence(tokens, phrase)) {
                    List<List<String>> others = group.stream().filter(p -> p != phrase && !p.isEmpty()).toList();
                    expansions.add(new Expansion(Set.copyOf(phrase), others));
                    break;
                }
            }
        }
        return new Query(words, expansions);
    }

    // ─── Un profil ────────────────────────────────────────────────────────────────────

    /** Les mots d'un profil : ceux de la carte (comptent un peu plus) et les autres (CV, ville, poste…). */
    public static final class Document {
        private final List<Token> card;
        private final List<Token> other;

        private record Token(String word, Stem stem) {
        }

        public Document(Collection<String> cardTexts, Collection<String> otherWords) {
            this.card = prepare(cardTexts.stream().flatMap(t -> tokens(t).stream()).toList());
            this.other = prepare(otherWords.stream().flatMap(t -> tokens(t).stream()).toList());
        }

        private static List<Token> prepare(Collection<String> words) {
            List<Token> out = new ArrayList<>();
            for (String w : new LinkedHashSet<>(words)) {
                String c = canonical(w);
                out.add(new Token(c, stem(c)));
            }
            return out;
        }

        boolean inCard(String word) {
            String c = canonical(word);
            Stem stem = stem(c);
            return card.stream().anyMatch(t -> sameWord(c, stem, t.word(), t.stem()));
        }

        boolean contains(String word) {
            String c = canonical(word);
            Stem stem = stem(c);
            return inCard(word) || other.stream().anyMatch(t -> sameWord(c, stem, t.word(), t.stem()));
        }
    }

    /** Score d'un profil : 0 = aucun mot ; plus il contient de mots de la saisie, plus il est haut (carte en bonus). */
    public static int score(Query query, Document doc) {
        Set<String> matched = new HashSet<>();
        int inCard = 0;
        for (String w : query.words()) {
            if (doc.contains(w)) {
                matched.add(w);
                if (doc.inCard(w)) {
                    inCard++;
                }
            }
        }
        for (Expansion e : query.expansions()) {
            if (matched.containsAll(e.coveredWords())) {
                continue;
            }
            for (List<String> alternative : e.alternatives()) {
                if (alternative.stream().allMatch(doc::contains)) {
                    matched.addAll(e.coveredWords());
                    break;
                }
            }
        }
        matched.retainAll(query.words());
        return matched.isEmpty() ? 0 : matched.size() * 10 + inCard;
    }

    // ─── Outils ───────────────────────────────────────────────────────────────────────

    public static String normalize(String text) {
        return text == null ? "" : Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
    }

    static List<String> tokens(String text) {
        return Arrays.stream(NON_WORD.split(normalize(text))).filter(w -> !w.isEmpty()).toList();
    }

    private static boolean meaningful(String w) {
        if (STOP_WORDS.contains(w)) {
            return false;
        }
        return w.length() > 1 || Character.isDigit(w.charAt(0));
    }

    /** Pluriel ramené au singulier : « réseaux » → « reseau », « sociaux » → « social », « ressources » → « ressource ». */
    static String canonical(String word) {
        if (word.endsWith("eaux")) {
            return word.substring(0, word.length() - 1);
        }
        if (word.endsWith("aux") && word.length() > 4) {
            return word.substring(0, word.length() - 3) + "al";
        }
        if (word.endsWith("s") && !word.endsWith("ss") && word.length() > 3 && !word.chars().allMatch(Character::isDigit)) {
            return word.substring(0, word.length() - 1);
        }
        return word;
    }

    /** Racine d'un mot ; derived : une terminaison a été retirée (« comptable » → « compt »). */
    record Stem(String value, boolean derived) {
    }

    /** « commerciale » → « commerci », « comptabilite » → « comptabil », « developpeur » → « developp ». */
    static Stem stem(String word) {
        for (String suffix : SUFFIXES) {
            if (word.endsWith(suffix) && word.length() - suffix.length() >= 4) {
                return new Stem(word.substring(0, word.length() - suffix.length()), true);
            }
        }
        return new Stem(word, false);
    }

    /**
     * Le mot cherché correspond-il à ce mot du profil (tous deux au singulier) ? Nombres et mots de 2 lettres : à
     * l'identique (« 93 », « RH ») ; mot de 3 ou 4 lettres : aussi en début de mot (« dev » → « developpeur ») ; sinon
     * même racine, ou racine d'au moins {@value #MIN_STEM} lettres dont l'autre mot dérive (« compt » →
     * « comptabilite »). Un mot entier n'est jamais pris pour une racine : « excel » ne trouve pas « excellent ».
     */
    static boolean sameWord(String query, Stem queryStem, String word, Stem wordStem) {
        if (query.equals(word)) {
            return true;
        }
        if (query.length() <= 2 || query.chars().allMatch(Character::isDigit)) {
            return false;
        }
        if (query.length() <= 4) {
            return word.startsWith(query);
        }
        if (queryStem.value().equals(wordStem.value())) {
            return true;
        }
        Stem shorter = queryStem.value().length() <= wordStem.value().length() ? queryStem : wordStem;
        Stem longer = shorter == queryStem ? wordStem : queryStem;
        return shorter.derived() && shorter.value().length() >= MIN_STEM && longer.value().startsWith(shorter.value());
    }

    private static boolean containsSequence(List<String> tokens, List<String> phrase) {
        outer:
        for (int i = 0; i + phrase.size() <= tokens.size(); i++) {
            for (int j = 0; j < phrase.size(); j++) {
                if (!tokens.get(i + j).equals(phrase.get(j))) {
                    continue outer;
                }
            }
            return true;
        }
        return false;
    }

    /** Groupes de synonymes : une ligne par groupe, expressions séparées par « = », lignes vides ou « # » ignorées. */
    static List<List<List<String>>> synonymGroups(String text) {
        String source = text == null || text.isBlank() ? DEFAULT_SYNONYMS : text;
        List<List<List<String>>> groups = new ArrayList<>();
        for (String line : source.split("\n")) {
            String l = line.trim();
            if (l.isEmpty() || l.startsWith("#")) {
                continue;
            }
            List<List<String>> group = new ArrayList<>();
            for (String part : l.split("=")) {
                List<String> phrase = tokens(part).stream().filter(CandidateSearch::meaningful).toList();
                if (!phrase.isEmpty()) {
                    group.add(phrase);
                }
            }
            if (group.size() > 1) {
                groups.add(group);
            }
        }
        return groups;
    }

    /** Texte montré dans le back-office : la liste réglée, sinon la liste par défaut. */
    public static String synonymsText(String stored) {
        return stored == null || stored.isBlank() ? DEFAULT_SYNONYMS : stored;
    }
}
