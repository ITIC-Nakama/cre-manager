-- Lot 15.4, decision du 10/12/2026 : le stage est reconnu par un code stable du type de contrat, et non plus par
-- son libelle (que l'administration peut renommer). Colonne code : nullable, unique, jamais modifiable depuis
-- l'interface admin (le formulaire ne l'envoie pas ; un type qui a un code ne se supprime pas).
-- La migration pose STAGE sur LA ligne dont le libelle vaut "stage" (casse et espaces ignores) et ECHOUE si elle
-- n'en trouve pas exactement une : rien n'est alors applique (transaction annulee), le demarrage s'arrete.
-- Requete de controle a lancer en prod AVANT la livraison : MISE_EN_PROD.md section 15.
-- ASCII seul (base de production en SQL_ASCII).

ALTER TABLE contract_types ADD COLUMN code varchar(32);
ALTER TABLE contract_types ADD CONSTRAINT uk_contract_types_code UNIQUE (code);

DO $$
DECLARE
    n integer;
BEGIN
    SELECT count(*) INTO n FROM contract_types WHERE lower(regexp_replace(label, '\s', '', 'g')) = 'stage';
    IF n <> 1 THEN
        RAISE EXCEPTION 'V72 : % type(s) de contrat avec le libelle "stage" (casse et espaces ignores), il en faut exactement 1', n;
    END IF;
    UPDATE contract_types SET code = 'STAGE' WHERE lower(regexp_replace(label, '\s', '', 'g')) = 'stage';
END $$;
