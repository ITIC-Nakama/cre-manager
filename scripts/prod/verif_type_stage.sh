# Lot 15.4, migration V72 (code du type de contrat) : controle AVANT la livraison, en LECTURE SEULE.
# A lancer toi-meme depuis Git Bash :  ssh root@10.190.0.16 'bash -s' < scripts/prod/verif_type_stage.sh
# Aucune ecriture (transaction READ ONLY), aucun redemarrage. N'affiche que des libelles de types de contrat.
# Attendu : « 1 ligne(s) : [Stage] ». Autre resultat : NE PAS LIVRER (V72 echouerait au demarrage) ; voir MISE_EN_PROD §15.
set -u
DB=$(grep -h "^DB_NAME=" $(systemctl show itic-backend.service -p EnvironmentFiles --value | grep -oE "/[^ ]+") /dev/null 2>/dev/null | tail -1 | cut -d= -f2 | tr -d "\"\r")
DB=${DB:-itic_cre}
q() {
  sudo -u postgres psql -X -At -d "$DB" -c "SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY" -c "$1" | grep -vx SET
}
echo "Types de contrat dont le libelle vaut « stage » (casse et espaces ignores) :"
echo "  $(q "SELECT count(*) || ' ligne(s) : ' || coalesce(string_agg('[' || label || ']', ', '), 'aucune') FROM contract_types WHERE lower(regexp_replace(label, '\s', '', 'g')) = 'stage'")"
echo "Tous les types de contrat : $(q "SELECT string_agg(label, ' ; ' ORDER BY label) FROM contract_types")"
echo "Colonne code deja presente (attendu f avant la livraison) : $(q "SELECT count(*) > 0 FROM information_schema.columns WHERE table_name = 'contract_types' AND column_name = 'code'")"
