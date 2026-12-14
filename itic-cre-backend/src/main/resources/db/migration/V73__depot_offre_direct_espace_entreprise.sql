-- Lot 15.6 (Espace entreprise v2) : depot d'offre direct par une entreprise qui a un acces valable.
-- ASCII seul (base de production en SQL_ASCII). Colonnes nullables ou avec defaut : aucune reecriture des lignes
-- existantes, les offres deja deposees restent valables telles quelles.

-- 1. Nouveaux champs du poste (formulaire complet du depot direct ; tous facultatifs pour les offres anciennes).
ALTER TABLE company_space_offers ADD COLUMN contract_type_id uuid REFERENCES contract_types (id) ON DELETE SET NULL;
ALTER TABLE company_space_offers ADD COLUMN rhythm varchar(300);
ALTER TABLE company_space_offers ADD COLUMN remote_work varchar(20);
ALTER TABLE company_space_offers ADD COLUMN missions text;
ALTER TABLE company_space_offers ADD COLUMN candidate_profile text;
ALTER TABLE company_space_offers ADD COLUMN salary varchar(150);
ALTER TABLE company_space_offers ADD COLUMN apply_email varchar(320);
-- "Je ne sais pas, l'equipe choisira" : aucune formation choisie par l'entreprise, l'equipe doit en choisir
-- au moins une avant la publication.
ALTER TABLE company_space_offers ADD COLUMN programs_unknown boolean NOT NULL DEFAULT false;
-- Etape 3 du meme lot : "Poste pourvu" (l'offre publiee est desactivee a la demande de l'entreprise).
ALTER TABLE company_space_offers ADD COLUMN filled_at timestamptz;

-- 2. Plusieurs formations visees par offre. La colonne program_id existante reste la premiere selection
--    (compatibilite avec le back-office et les e-mails existants).
CREATE TABLE company_space_offer_programs (
    offer_id uuid NOT NULL REFERENCES company_space_offers (id) ON DELETE CASCADE,
    program_id uuid NOT NULL REFERENCES company_space_programs (id) ON DELETE CASCADE,
    PRIMARY KEY (offer_id, program_id)
);

-- 3. Reglage : delai de relecture annonce aux entreprises (formulaire, page Merci, e-mail).
--    NULL = defaut cote Java ("2 jours ouvres").
ALTER TABLE company_space_settings ADD COLUMN offer_review_delay_text varchar(150);
