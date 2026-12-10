-- Lot 15.4, corrections du 10/12 (Samuel).
-- ASCII seul : la base de production est en SQL_ASCII.

-- 1. Supprimer une entreprise bloquee ne leve pas son blocage. Trace minimale gardee a la suppression : le SIRET
--    (donnee publique de l'entreprise) et l'empreinte SHA-256 de l'adresse e-mail en minuscules, rien d'autre (ni nom,
--    ni contact, ni adresse en clair). Une nouvelle demande d'acces avec ce SIRET ou cette adresse est ignoree.
--    Levee possible depuis l'onglet Entreprises (journal d'audit).
CREATE TABLE company_space_blocked_identities (
    id uuid PRIMARY KEY,
    siret varchar(14),
    email_sha256 varchar(64) NOT NULL,
    blocked_at timestamptz NOT NULL,
    deleted_at timestamptz NOT NULL
);
CREATE INDEX idx_cs_blocked_identities_siret ON company_space_blocked_identities (siret) WHERE siret IS NOT NULL;
CREATE INDEX idx_cs_blocked_identities_email ON company_space_blocked_identities (email_sha256);

-- 2. Message d'une entreprise : la marque reste apres l'effacement de la fiche (company_id passe a NULL), pour
--    afficher "Entreprise supprimee" au lieu d'un message ordinaire de l'equipe.
ALTER TABLE conversation_messages ADD COLUMN from_company boolean NOT NULL DEFAULT false;
UPDATE conversation_messages SET from_company = true WHERE company_id IS NOT NULL;
