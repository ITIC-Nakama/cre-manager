-- Lot 15.9 : espace talent, demandes du Pole Entreprises du 16/12/2026.
-- ASCII seul (base de production en SQL_ASCII). Ajouts de colonnes et d'une table ; seule reecriture : les liens
-- GitHub deja saisis comme portfolio passent dans la nouvelle colonne github_url (demande : "github.com > GitHub").

-- 1. Correction CV : un message du fil de l'etudiant marque "correction CV" s'affiche dans Messages et dans l'onglet
--    "Correction CV" (un seul enregistrement). Le retour du conseiller (cv_commentaires) pointe vers ce message.
ALTER TABLE conversation_messages ADD COLUMN cv_correction boolean NOT NULL DEFAULT false;
ALTER TABLE cv_commentaires ADD COLUMN message_id bigint REFERENCES conversation_messages (id) ON DELETE SET NULL;

-- 2. Evenements du fil "Correction CV" : CV depose, statut change (lignes discretes, jamais des messages).
CREATE TABLE cv_timeline_events (
    id         uuid PRIMARY KEY,
    student_id uuid         NOT NULL REFERENCES students (user_id) ON DELETE CASCADE,
    kind       varchar(20)  NOT NULL,
    label      varchar(200) NOT NULL,
    created_at timestamptz  NOT NULL,
    CONSTRAINT cv_timeline_events_kind_check CHECK (kind IN ('UPLOADED', 'STATUS'))
);
CREATE INDEX idx_cv_timeline_events_student ON cv_timeline_events (student_id, created_at);

-- 3. Liens du talent : GitHub a part du portfolio, et portfolio en PDF (fichier stocke comme les CV).
ALTER TABLE students ADD COLUMN github_url varchar(300);
ALTER TABLE students ADD COLUMN portfolio_file_path varchar(500);
UPDATE students SET github_url = portfolio_url, portfolio_url = NULL
    WHERE portfolio_url IS NOT NULL AND lower(portfolio_url) LIKE 'https://github.com/%';

-- 4. Consultations des entreprises : ouverture du GitHub et du portfolio (lien ou PDF) enregistree comme un CV.
ALTER TABLE company_space_profile_views DROP CONSTRAINT company_space_profile_views_kind_check;
ALTER TABLE company_space_profile_views ADD CONSTRAINT company_space_profile_views_kind_check
    CHECK (kind IN ('PROFILE', 'CV', 'GITHUB', 'PORTFOLIO'));
