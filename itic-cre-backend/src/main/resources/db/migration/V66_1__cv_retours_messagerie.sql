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

-- Ancien retour d'origine (cv_commentaires.id) d'un message repris par V66_2 : un retour long, decoupe en plusieurs
-- messages, se supprime d'un seul coup (tous ses morceaux). null pour tout autre message.
ALTER TABLE conversation_messages ADD COLUMN cv_comment_id uuid;

-- Suppression d'un retour sur le CV (par son auteur ou un admin) : le message reste dans le fil, son texte est efface
-- (body vide) ; deleted_by_author dit qui l'a supprime (true : son auteur ; false : un admin, "equipe ITIC").
ALTER TABLE conversation_messages ADD COLUMN deleted_at timestamptz;
ALTER TABLE conversation_messages ADD COLUMN deleted_by_author boolean;

-- Reprise des anciens retours (migration Java V66_2) : date de la reprise et premier message cree. Un retour deja
-- repris n'est jamais repris une seconde fois. La table cv_commentaires est gardee telle quelle (rien n'est supprime
-- par la reprise ; seule la suppression d'un retour, ensuite, supprime sa ligne d'origine avec son texte).
ALTER TABLE cv_commentaires ADD COLUMN transferred_at timestamptz;
ALTER TABLE cv_commentaires ADD COLUMN transferred_message_id bigint;
