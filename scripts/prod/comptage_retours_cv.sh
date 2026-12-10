# Retours CV dans la messagerie (PR #109 : V66.1 + V66.2) : comptage AVANT et APRÈS le déploiement, en LECTURE SEULE.
# À lancer toi-même depuis Git Bash (mot de passe root tapé par toi) :
#   avant :  ssh root@10.190.0.16 'bash -s' < scripts/prod/comptage_retours_cv.sh
#   après :  ssh root@10.190.0.16 'bash -s -- apres' < scripts/prod/comptage_retours_cv.sh
# Aucune écriture (transaction READ ONLY), aucun redémarrage, aucun fichier laissé sur le serveur.
# Seuls des nombres s'affichent : ni nom, ni adresse, ni texte de retour. Procédure : MISE_EN_PROD §11.1.
set -u
MODE="${1:-avant}"
DB=$(grep -h "^DB_NAME=" $(systemctl show itic-backend.service -p EnvironmentFiles --value | grep -oE "/[^ ]+") /dev/null 2>/dev/null | tail -1 | cut -d= -f2 | tr -d "\"\r")
DB=${DB:-itic_cre}
q() {
  sudo -u postgres psql -X -At -d "$DB" -c "SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY" -c "$1" | grep -vx SET
}
# Retours d'étudiants non anonymisés : ceux que V66.2 reprend (les autres sont laissés de côté).
ELIG="FROM cv_commentaires c JOIN cvs v ON v.id = c.cv_id JOIN users u ON u.id = v.student_id
      WHERE lower(u.email) NOT LIKE '%@rgpd.deleted' AND lower(u.email) NOT LIKE 'deleted\_%'"
PENDING="SELECT count(*) FILTER (WHERE coalesce(last_staff_message_id, 0) > coalesce(student_notified_message_id, 0))
              || ' cote etudiant, '
              || count(*) FILTER (WHERE coalesce(last_student_message_id, 0) > coalesce(staff_notified_message_id, 0))
              || ' cote equipe' FROM conversations"

echo "== $(date '+%d/%m/%Y %H:%M') — mode $MODE"
echo "Flyway (3 dernières) : $(q "SELECT string_agg(version || CASE WHEN success THEN '' ELSE ' (ECHEC)' END, ', ' ORDER BY installed_rank DESC)
  FROM (SELECT version, success, installed_rank FROM flyway_schema_history WHERE version IS NOT NULL
        ORDER BY installed_rank DESC LIMIT 3) t")"

if [ "$MODE" = "avant" ]; then
  echo "Retours CV en base (total)                    : $(q "SELECT count(*) FROM cv_commentaires")"
  echo "  dont à reprendre (étudiants non anonymisés) : $(q "SELECT count(*) $ELIG")"
  echo "  étudiants concernés                         : $(q "SELECT count(DISTINCT v.student_id) $ELIG")"
  echo "  étudiants concernés sans fil de messagerie  : $(q "SELECT count(DISTINCT v.student_id) $ELIG
                                                            AND NOT EXISTS (SELECT 1 FROM conversations k WHERE k.student_id = v.student_id)")"
  echo "  retours de plus de 3 900 octets (coupés)    : $(q "SELECT count(*) $ELIG AND octet_length(c.contenu) > 3900")"
  echo "  retours sans auteur (compte supprimé)       : $(q "SELECT count(*) $ELIG AND c.advisor_id IS NULL")"
  echo "Messages de la messagerie (total)             : $(q "SELECT count(*) FROM conversation_messages")"
  echo "Fils en attente d'avis par e-mail             : $(q "$PENDING")"
  echo
  echo "Note ces nombres (ou colle cette sortie à Claude) : ils servent de référence après le déploiement."
else
  echo "Migrations 66.1 et 66.2 réussies (attendu 2)  : $(q "SELECT count(*) FROM flyway_schema_history WHERE version IN ('66.1', '66.2') AND success")"
  echo "Retours repris (= « à reprendre » d'avant)    : $(q "SELECT count(*) FROM cv_commentaires WHERE transferred_at IS NOT NULL")"
  echo "Retours à reprendre restés de côté (attendu 0): $(q "SELECT count(*) $ELIG AND c.transferred_at IS NULL")"
  echo "Messages « Retour sur ton CV » repris         : $(q "SELECT count(*) FROM conversation_messages WHERE imported AND kind = 'CV_FEEDBACK'")"
  echo "  dont sans lien vers leur retour (attendu 0) : $(q "SELECT count(*) FROM conversation_messages WHERE imported AND cv_comment_id IS NULL")"
  echo "Retours sur le CV supprimés (attendu 0 ici)   : $(q "SELECT count(*) FROM conversation_messages WHERE deleted_at IS NOT NULL")"
  echo "Messages « Retour sur ton CV » (tous)         : $(q "SELECT count(*) FROM conversation_messages WHERE kind = 'CV_FEEDBACK'")"
  echo "Taille max d'un retour en octets (≤ 4 000)    : $(q "SELECT coalesce(max(octet_length(body)), 0) FROM conversation_messages WHERE kind = 'CV_FEEDBACK'")"
  echo "Messages de la messagerie (total)             : $(q "SELECT count(*) FROM conversation_messages")"
  echo "Fils en attente d'avis (≈ valeur d'avant)     : $(q "$PENDING")"
  echo "Avis envoyés aux étudiants depuis 30 min      : $(q "SELECT count(*) FROM conversations WHERE student_notified_at > now() - interval '30 minutes'")"
  J=$(journalctl --no-pager _SYSTEMD_INVOCATION_ID=$(systemctl show -p InvocationID --value itic-backend.service) 2>/dev/null)
  echo "Journal du démarrage :"
  echo "$J" | grep -oE "Reprise des retours CV dans la messagerie : [^.]{0,200}" | tail -1
  echo "$J" | grep -oE "Successfully applied [0-9]+ migrations?[^,]*" | tail -1
  echo "lignes ERROR : $(echo "$J" | grep -c ' ERROR ')"
fi
