-- Corrections du 22/12/2026 (Jules) : le Mastere change de couleur pour se distinguer d'un coup d'oeil du Bachelor
-- (bleu) et du BTS (cyan) : orange. ASCII seul (base de production en SQL_ASCII).
-- Seule une couleur encore a l'ancienne valeur par defaut (violet) est remplacee : un reglage choisi dans le
-- back-office reste tel quel.
ALTER TABLE company_space_settings ALTER COLUMN level_color_mastere SET DEFAULT '#f97316';
UPDATE company_space_settings SET level_color_mastere = '#f97316' WHERE lower(level_color_mastere) = '#8b5cf6';
