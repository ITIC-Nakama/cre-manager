-- Lot 15.1 : annuaire de la CVtheque.
-- hide_empty_programs : une formation sans aucun CV visible sort de l'annuaire, en continu (elle revient des qu'un CV apparait).
-- level_color_* : couleur de chaque niveau (BTS cyan, Bachelor bleu, Mastere violet), reglable dans le back-office.
-- Schema seul, valeurs par defaut : aucune ligne existante n'est modifiee autrement.
ALTER TABLE company_space_settings ADD COLUMN hide_empty_programs boolean NOT NULL DEFAULT true;
ALTER TABLE company_space_settings ADD COLUMN level_color_bts varchar(7) NOT NULL DEFAULT '#06b6d4';
ALTER TABLE company_space_settings ADD COLUMN level_color_bachelor varchar(7) NOT NULL DEFAULT '#3b82f6';
ALTER TABLE company_space_settings ADD COLUMN level_color_mastere varchar(7) NOT NULL DEFAULT '#8b5cf6';
