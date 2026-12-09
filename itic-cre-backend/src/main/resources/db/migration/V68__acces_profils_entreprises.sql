-- Lot 15.2 : acces des entreprises aux profils complets (Espace entreprise v2).
-- Uniquement des ajouts (tables et colonnes nouvelles, valeurs par defaut) : aucune ligne existante n'est modifiee.

-- 1. Duree de validite du lien d'acces envoye par e-mail (jours), reglable dans le back-office.
ALTER TABLE company_space_settings ADD COLUMN access_link_days integer NOT NULL DEFAULT 30;

-- 2. Trois competences cles choisies par l'etudiant (une par ligne), affichees sur sa carte anonymisee
--    quand son CV n'a pas ete fait sur la plateforme.
--    Base de prod en SQL_ASCII : les longueurs comptent des octets (une lettre accentuee en prend 2), d'ou les marges.
ALTER TABLE students ADD COLUMN key_skills varchar(500);

-- 2 bis. Competences techniques du CV fait sur la plateforme, figees a l'envoi au conseiller (ce qui a ete valide).
ALTER TABLE cv_drafts ADD COLUMN submitted_skills varchar(500);

-- 3. Fiche entreprise : une seule par adresse e-mail (en minuscules), mise a jour a chaque formulaire.
CREATE TABLE company_space_companies (
    id                uuid PRIMARY KEY,
    email             varchar(254) NOT NULL CONSTRAINT uk_company_space_companies_email UNIQUE,
    company_name      varchar(600) NOT NULL,
    contact_name      varchar(600) NOT NULL,
    phone             varchar(30),
    siret             varchar(14),
    headcount         varchar(240),
    naf_code          varchar(10),
    idcc              varchar(60),
    terms_accepted_at timestamptz  NOT NULL,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    last_visit_at     timestamptz
);

-- 4. Liens d'acces (lien magique) : jeton aleatoire stocke hache (SHA-256), expirable et revocable.
CREATE TABLE company_space_access_tokens (
    id            uuid PRIMARY KEY,
    company_id    uuid        NOT NULL REFERENCES company_space_companies (id) ON DELETE CASCADE,
    token_hash    varchar(64) NOT NULL CONSTRAINT uk_company_space_access_tokens_hash UNIQUE,
    created_at    timestamptz NOT NULL DEFAULT now(),
    expires_at    timestamptz NOT NULL,
    revoked_at    timestamptz,
    revoked_by_id uuid REFERENCES users (id) ON DELETE SET NULL,
    last_used_at  timestamptz,
    pending_details varchar(4000)
);
CREATE INDEX idx_company_space_access_tokens_company ON company_space_access_tokens (company_id);

-- 5. Consultations : chaque ouverture d'un profil complet ou d'un CV (entreprise, etudiant, date).
CREATE TABLE company_space_profile_views (
    id         uuid PRIMARY KEY,
    company_id uuid        NOT NULL REFERENCES company_space_companies (id) ON DELETE CASCADE,
    student_id uuid        NOT NULL REFERENCES students (user_id) ON DELETE CASCADE,
    kind       varchar(10) NOT NULL,
    viewed_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT company_space_profile_views_kind_check CHECK (kind IN ('PROFILE', 'CV'))
);
CREATE INDEX idx_company_space_profile_views_company ON company_space_profile_views (company_id, viewed_at);
CREATE INDEX idx_company_space_profile_views_student ON company_space_profile_views (student_id);

-- 6. Offres deposees par les entreprises (choix "J'ai un poste a pourvoir") : toujours en attente de validation
--    par l'equipe, jamais publiees ni envoyees avant (file de validation : lot 15.3).
CREATE TABLE company_space_offers (
    id         uuid PRIMARY KEY,
    company_id uuid         NOT NULL REFERENCES company_space_companies (id) ON DELETE CASCADE,
    program_id uuid         REFERENCES company_space_programs (id) ON DELETE SET NULL,
    title      varchar(600) NOT NULL,
    start_date date         NOT NULL,
    location   varchar(600) NOT NULL,
    status     varchar(20)  NOT NULL DEFAULT 'PENDING',
    created_at timestamptz  NOT NULL DEFAULT now(),
    confirmed_at timestamptz,
    CONSTRAINT company_space_offers_status_check CHECK (status IN ('PENDING', 'APPROVED', 'REFUSED'))
);
CREATE INDEX idx_company_space_offers_status ON company_space_offers (status, created_at);

-- 7. Demandes "Ce profil m'interesse" rattachees a la fiche de l'entreprise quand elle a un acces.
ALTER TABLE company_space_requests ADD COLUMN company_id uuid REFERENCES company_space_companies (id) ON DELETE SET NULL;
