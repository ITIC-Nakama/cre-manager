-- Lot 15.8 : corrections de l'Espace entreprise du 16/12/2026 (Pole Entreprises).
-- ASCII seul (base de production en SQL_ASCII). Ajouts de colonnes et de tables, et un changement de contrainte ;
-- aucune ligne existante n'est reecrite (les nouvelles colonnes ont une valeur par defaut ou acceptent NULL).

-- 1. Point 2 : nom affiche aux entreprises, par formation. NULL = nom complet par defaut cote Java
--    (ProgramPublicNames), modifiable dans le back-office.
ALTER TABLE company_space_programs ADD COLUMN public_name varchar(150);

-- 2. Point 1 : synonymes de la recherche "Je cherche...", un groupe par ligne. NULL = liste par defaut cote Java.
ALTER TABLE company_space_settings ADD COLUMN search_synonyms text;

-- 3. Point 6 : demandes de rendez-vous par le Pole Entreprises (onglet "Demandes").
--    kind : INTEREST (demandes existantes) ou MEETING ; statuts CONFIRMED (creneau confirme) et CANCELLED (annulee).
ALTER TABLE company_space_requests ADD COLUMN kind varchar(20) NOT NULL DEFAULT 'INTEREST';
ALTER TABLE company_space_requests ADD COLUMN meeting_format varchar(20);
ALTER TABLE company_space_requests ADD COLUMN meeting_slots varchar(500);
ALTER TABLE company_space_requests ADD COLUMN confirmed_slot varchar(100);
ALTER TABLE company_space_requests DROP CONSTRAINT company_space_requests_status_check;
ALTER TABLE company_space_requests ADD CONSTRAINT company_space_requests_status_check
    CHECK (status IN ('NEW', 'HANDLED', 'CONFIRMED', 'CANCELLED'));
ALTER TABLE company_space_requests ADD CONSTRAINT company_space_requests_kind_check
    CHECK (kind IN ('INTEREST', 'MEETING'));
ALTER TABLE company_space_requests ADD CONSTRAINT company_space_requests_meeting_format_check
    CHECK (meeting_format IS NULL OR meeting_format IN ('VISIO', 'ONSITE'));

-- 4. Point 6 : messages directs d'une entreprise a un etudiant (Messages cote talent).
--    Une conversation par entreprise et par etudiant ; supprimee avec l'un ou l'autre.
CREATE TABLE company_space_student_threads (
    id              uuid PRIMARY KEY,
    company_id      uuid         NOT NULL REFERENCES company_space_companies (id) ON DELETE CASCADE,
    student_id      uuid         NOT NULL REFERENCES students (user_id) ON DELETE CASCADE,
    company_name    varchar(150) NOT NULL,
    contact_name    varchar(150),
    reply_to        varchar(254) NOT NULL,
    created_at      timestamptz  NOT NULL,
    last_message_at timestamptz  NOT NULL,
    student_read_at timestamptz,
    CONSTRAINT uk_company_space_student_threads UNIQUE (company_id, student_id)
);
CREATE INDEX idx_company_space_student_threads_student ON company_space_student_threads (student_id, last_message_at);

CREATE TABLE company_space_student_messages (
    id         uuid PRIMARY KEY,
    thread_id  uuid          NOT NULL REFERENCES company_space_student_threads (id) ON DELETE CASCADE,
    author     varchar(10)   NOT NULL,
    subject    varchar(200),
    body       varchar(4000) NOT NULL,
    created_at timestamptz   NOT NULL,
    CONSTRAINT company_space_student_messages_author_check CHECK (author IN ('COMPANY', 'STUDENT'))
);
CREATE INDEX idx_company_space_student_messages_thread ON company_space_student_messages (thread_id, created_at);
