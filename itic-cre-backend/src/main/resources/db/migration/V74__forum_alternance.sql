-- Lot 15.7 : Forum alternance de l'Espace entreprise.
-- ASCII seul (base de production en SQL_ASCII). Ajouts de colonnes et d'une table ; seule ecriture sur
-- une ligne existante : l'initialisation de forum_date (valeur ASCII, les autres colonnes ne sont pas relues).

-- 1. Reglages du forum (ligne unique de company_space_settings).
--    forum_enabled : le forum est annonce et ouvert aux inscriptions.
--    forum_date : date de l'edition en cours (premiere edition annoncee : 21 avril 2027).
--    forum_title / forum_intro / forum_place : textes publics, NULL = textes par defaut cote Java.
ALTER TABLE company_space_settings ADD COLUMN forum_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE company_space_settings ADD COLUMN forum_date date;
ALTER TABLE company_space_settings ADD COLUMN forum_title varchar(150);
ALTER TABLE company_space_settings ADD COLUMN forum_intro text;
ALTER TABLE company_space_settings ADD COLUMN forum_place varchar(300);

UPDATE company_space_settings SET forum_date = DATE '2027-04-21' WHERE forum_date IS NULL;

-- 2. Inscriptions des entreprises au forum. Une inscription par adresse e-mail et par date de forum
--    (le doublon est refuse avec un message clair, jamais une deuxieme ligne).
CREATE TABLE company_space_forum_registrations (
    id uuid PRIMARY KEY,
    forum_date date NOT NULL,
    company varchar(150) NOT NULL,
    contact_name varchar(150) NOT NULL,
    job_title varchar(150),
    email varchar(254) NOT NULL,
    phone varchar(30),
    attendees int NOT NULL DEFAULT 1,
    sectors varchar(500),
    message varchar(2000),
    company_id uuid REFERENCES company_space_companies (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL
);

CREATE INDEX idx_forum_registrations_created_at ON company_space_forum_registrations (created_at);
