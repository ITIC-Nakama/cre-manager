-- Lot 15.3 (Espace entreprise v2) : offres deposees par les entreprises, validees par l'equipe.
-- Script en ASCII seul (base de production en SQL_ASCII). Aucune donnee modifiee : colonnes nullables ou avec
-- defaut, une table neuve. Les textes libres sont en "text" (en SQL_ASCII, varchar(n) compte des octets).

-- 1. Offres : description, candidat vise, decision (qui, quand, motif) et offre publiee.
ALTER TABLE company_space_offers ADD COLUMN description text;
ALTER TABLE company_space_offers ADD COLUMN student_id uuid REFERENCES students (user_id) ON DELETE SET NULL;
ALTER TABLE company_space_offers ADD COLUMN job_offer_id uuid REFERENCES job_offers (id) ON DELETE SET NULL;
ALTER TABLE company_space_offers ADD COLUMN decided_at timestamptz;
ALTER TABLE company_space_offers ADD COLUMN decided_by_id uuid REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE company_space_offers ADD COLUMN refusal_reason text;
ALTER TABLE company_space_offers ADD COLUMN updated_at timestamptz;
CREATE INDEX idx_company_space_offers_company ON company_space_offers (company_id, created_at);
CREATE INDEX idx_company_space_offers_student ON company_space_offers (student_id);

-- 2. Reglages : qui valide (vide = toute l'equipe) et plafond d'offres par entreprise et par jour.
ALTER TABLE company_space_settings ADD COLUMN offer_validator_roles varchar(40);
ALTER TABLE company_space_settings ADD COLUMN offer_validator_job_titles text;
ALTER TABLE company_space_settings ADD COLUMN offer_daily_cap integer NOT NULL DEFAULT 3;

-- 3. Valideurs nommes (en plus des roles et des fonctions choisis).
CREATE TABLE company_space_offer_validators (
    user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE
);

-- 4. Messagerie : message d'une offre d'entreprise validee (etiquette "Entreprise", lot 15.4).
ALTER TABLE conversation_messages ADD COLUMN company_id uuid REFERENCES company_space_companies (id) ON DELETE SET NULL;

-- 5. Offre publiee -> offre d'origine (etiquette "Espace entreprise" dans les offres d'emploi).
CREATE INDEX idx_company_space_offers_job_offer ON company_space_offers (job_offer_id);

-- 6. Offre du formulaire d'acces -> lien envoye avec elle : seule l'ouverture de CE lien la confirme (un tiers qui
-- connait l'adresse d'une entreprise ne peut pas glisser une offre sous son nom).
ALTER TABLE company_space_offers ADD COLUMN access_token_id uuid REFERENCES company_space_access_tokens (id) ON DELETE SET NULL;
CREATE INDEX idx_company_space_offers_access_token ON company_space_offers (access_token_id);
