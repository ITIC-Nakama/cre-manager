-- Lot 20 : retour de Jules du 28/12/2026. Quand une entreprise ecrit a un talent, elle peut laisser un telephone et
-- proposer des creneaux ; le talent voit ses coordonnees dans la conversation. ASCII seul (base de production en
-- SQL_ASCII). Ajouts de colonnes uniquement, toutes facultatives : rien n'est reecrit.
ALTER TABLE company_space_student_threads ADD COLUMN phone varchar(30);
ALTER TABLE company_space_student_messages ADD COLUMN meeting_format varchar(20);
ALTER TABLE company_space_student_messages ADD COLUMN meeting_slots varchar(300);
