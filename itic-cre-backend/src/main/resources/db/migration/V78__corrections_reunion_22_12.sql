-- Corrections de la reunion du 22/12/2026 (Jules). ASCII seul (base de production en SQL_ASCII).
-- Colonnes nullables : aucune reecriture des lignes existantes.

-- 1. Qui recoit les candidatures : SCHOOL (ITIC Paris preselectionne et transmet les profils) ou DIRECT (les etudiants
--    ecrivent a l'entreprise). NULL = offre deposee avant ce choix, traitee comme DIRECT.
ALTER TABLE company_space_offers ADD COLUMN candidate_routing varchar(20);

-- 2. Photo montree aux entreprises, choisie par l'etudiant dans son profil. NULL = pas encore choisi : la case
--    "Afficher ma photo" du generateur de CV decide, comme avant.
ALTER TABLE students ADD COLUMN company_space_photo boolean;
