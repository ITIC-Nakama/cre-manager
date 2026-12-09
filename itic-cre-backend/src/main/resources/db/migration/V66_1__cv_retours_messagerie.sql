-- Retours du conseiller sur le CV : ils passent dans la messagerie conseiller <-> etudiant.
-- Version 66.1 : doit arriver en production AVANT les migrations V67 et suivantes (sinon Flyway refuse une
-- migration plus ancienne que la derniere appliquee).
-- ASCII seul : la base de production est en SQL_ASCII (varchar(n) y compte des octets). Les valeurs stockees dans
-- les colonnes ajoutees ici sont des codes ASCII.

-- Type de message : MESSAGE (message ordinaire) ou CV_FEEDBACK (etiquette "Retour sur ton CV").
-- NOT NULL avec defaut : les messages existants et les insertions qui ne le precisent pas restent des messages ordinaires.
ALTER TABLE conversation_messages ADD COLUMN kind varchar(32) NOT NULL DEFAULT 'MESSAGE';

-- Section du CV visee par un retour (cle de l'assistant de CV : experiences, formations...). Facultative : sans
-- section, ou pour un CV depose en PDF, le lien mene au CV entier.
ALTER TABLE conversation_messages ADD COLUMN cv_section varchar(64);

-- Message repris d'un ancien retour (migration Java V66_2). Sert a l'apercu de la liste des fils de l'equipe :
-- un message repris n'y remplace jamais le dernier vrai message (une question de l'etudiant restee sans reponse
-- reste visible). false pour tous les autres messages.
ALTER TABLE conversation_messages ADD COLUMN imported boolean NOT NULL DEFAULT false;

-- Reprise des anciens retours (migration Java V66_2) : date de la reprise et premier message cree. Un retour deja
-- repris n'est jamais repris une seconde fois. La table cv_commentaires est gardee telle quelle (rien n'est supprime).
ALTER TABLE cv_commentaires ADD COLUMN transferred_at timestamptz;
ALTER TABLE cv_commentaires ADD COLUMN transferred_message_id bigint;
