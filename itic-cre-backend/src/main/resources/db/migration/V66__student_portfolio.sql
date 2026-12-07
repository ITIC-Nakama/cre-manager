-- Lot 14 : lien vers le portfolio de l'étudiant (Behance, site personnel, GitHub, Drive…), facultatif.
-- Saisi par l'étudiant dans son profil (ou corrigé par l'équipe), montré à l'équipe et aux entreprises de la CVthèque.
-- Colonne nullable : aucun étudiant existant n'est modifié.
ALTER TABLE students ADD COLUMN portfolio_url varchar(300);
