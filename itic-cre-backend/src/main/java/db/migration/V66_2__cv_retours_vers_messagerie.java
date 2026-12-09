package db.migration;

import com.itic.paris.platform.cv.migration.CvFeedbackTransfer;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

/**
 * V66.2 : les anciens retours du conseiller sur les CV (cv_commentaires) deviennent des messages « Retour sur ton CV »
 * de la messagerie (voir {@link CvFeedbackTransfer}). Les colonnes utilisées sont créées par V66_1 (SQL). Migration
 * Java : découpage en octets UTF-8 et lien entre chaque retour et le message créé, ce que du SQL portable ne sait pas
 * faire simplement. Dans la transaction de Flyway ; rien n'est supprimé ; aucun e-mail.
 */
public class V66_2__cv_retours_vers_messagerie extends BaseJavaMigration {

    @Override
    public void migrate(Context context) {
        JdbcTemplate jdbc = new JdbcTemplate(new SingleConnectionDataSource(context.getConnection(), true));
        CvFeedbackTransfer.run(jdbc);
    }
}
