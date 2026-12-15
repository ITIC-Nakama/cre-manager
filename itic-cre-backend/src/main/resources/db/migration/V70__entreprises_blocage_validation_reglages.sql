-- Lot 15.4 (Espace entreprise v2) : blocage des entreprises, validation des demandes d'acces, reglages.
-- Script en ASCII seul (base de production en SQL_ASCII). Colonnes nullables ou avec defaut ; une seule mise a jour,
-- sur une table neuve de cette meme livraison (V68) : les fiches deja creees sont considerees comme validees.

-- 1. Reglages : demandes d'acces accordees automatiquement (defaut) ou apres validation par ITIC ; critere de contrat
--    des candidats visibles (EXCEPT_STAGE : un stage en cours ne masque pas ; ALL : tout contrat masque ; NONE : aucun
--    critere) ; conservation des fiches entreprises sans visite, en mois.
ALTER TABLE company_space_settings ADD COLUMN access_approval_required boolean NOT NULL DEFAULT false;
ALTER TABLE company_space_settings ADD COLUMN candidate_contract_rule varchar(20) NOT NULL DEFAULT 'EXCEPT_STAGE';
ALTER TABLE company_space_settings ADD COLUMN company_retention_months integer NOT NULL DEFAULT 12;

-- 2. Fiches entreprises : validee par ITIC (date), bloquee (date et auteur).
ALTER TABLE company_space_companies ADD COLUMN approved_at timestamptz;
ALTER TABLE company_space_companies ADD COLUMN blocked_at timestamptz;
ALTER TABLE company_space_companies ADD COLUMN blocked_by_id uuid REFERENCES users (id) ON DELETE SET NULL;
UPDATE company_space_companies SET approved_at = created_at WHERE approved_at IS NULL;

-- 3. Liens d'acces : en attente de validation par ITIC (aucun lien envoye tant que la demande n'est pas accordee).
ALTER TABLE company_space_access_tokens ADD COLUMN awaiting_approval boolean NOT NULL DEFAULT false;
CREATE INDEX idx_company_space_tokens_awaiting ON company_space_access_tokens (created_at) WHERE awaiting_approval;
