# Exemples de CV générés par l'assistant

PDF produits par le vrai moteur de rendu de l'assistant (`CvRenderService`, celui qu'utilisent
`POST /cv/builder/me/pdf` et l'envoi au conseiller), pour relire les quatre modèles.

## Captures (page 1)

| Modèle | Sans photo | Avec photo |
|---|---|---|
| Linéaire | ![Linéaire](captures/lineaire-sans-photo.png) | ![Linéaire avec photo](captures/lineaire-photo.png) |
| Classique | ![Classique](captures/classique-sans-photo.png) | ![Classique avec photo](captures/classique-photo.png) |
| Moderne | ![Moderne](captures/moderne-sans-photo.png) | ![Moderne avec photo](captures/moderne-photo.png) |
| Bandeau | ![Bandeau](captures/bandeau-sans-photo.png) | ![Bandeau avec photo](captures/bandeau-photo.png) |

## Fichiers

| Fichier | CV | Pages |
|---|---|---|
| `<modèle>-1-page.pdf` | Amina Diallo, Bachelor en alternance, sans photo (Classique et Linéaire : le logo seul ; Moderne et Bandeau : emplacement réservé, vide) | 1 |
| `<modèle>-1-page-photo.pdf` | Le même CV, avec photo | 1 |
| `<modèle>-2-pages.pdf` | Sarah Lemoine, reconversion, 5 expériences, sans photo | 2 |

`<modèle>` : `lineaire`, `classique`, `moderne`, `bandeau`.

- **Données entièrement fictives** (`CvSampleFixtures.fullCv()` et `longCv()`), e-mails en `example.com`.
- La photo est une **silhouette dessinée** par le test (aucune vraie personne).
- Classique et Linéaire, depuis le 11/12/2026 (retour de Jules) : **photo seule en haut à droite, logo ITIC en bas à droite de chaque page** ; sans photo, aucun emplacement vide, nom et coordonnées sur toute la largeur.
- Logo ITIC réduit d'environ 40 % le 11/12/2026 (demande de Jules : trop gros) : 26,4 mm pour Classique et Linéaire (en bas de page), 19,8 mm pour le Moderne, 18,6 mm pour le Bandeau (en haut à gauche) ; aucun CV ne change de nombre de pages.
- Moderne et Bandeau (maquettes de Jules, inchangés) : logo au-dessus du nom, **emplacement de la photo toujours réservé** à droite (sans photo, il reste vide et la mise en page est identique).
- Photo carrée pour le Linéaire, portrait 5:6 pour les autres ; nom et coordonnées au même endroit avec ou sans photo.
- Paramètres : langue du CV `fr`, ordre des sections par défaut de chaque modèle.
- Chaque brouillon passe la validation de l'assistant ; le nombre de pages est vérifié à la génération.
- Les captures sont la page 1 des PDF `-1-page`, rendue à 90 ppp avec PyMuPDF.

## Régénérer

Depuis `itic-cre-backend/` (le test est ignoré lors d'un `mvn test` normal) :

```bash
./mvnw test -Dtest=CvSamplesExportTest -Dcv.samples.dir=../docs/cv-samples
```

Puis les captures, depuis `docs/cv-samples/` (Python avec `pymupdf`) :

```bash
python -c "import pymupdf;[pymupdf.open(f'{t}-1-page{s}.pdf')[0].get_pixmap(dpi=90).save(f'captures/{t}-{n}.png') for t in ['lineaire','classique','moderne','bandeau'] for s,n in [('','sans-photo'),('-photo','photo')]]"
```
