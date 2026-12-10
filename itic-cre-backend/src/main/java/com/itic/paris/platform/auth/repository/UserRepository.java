package com.itic.paris.platform.auth.repository;

import com.itic.paris.platform.auth.model.User;
import com.itic.paris.platform.auth.model.enums.RoleEnum;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    /**
     * Verrouille les lignes des admins actifs (SELECT ... FOR UPDATE) le temps de la transaction,
     * pour que deux (des)activations concurrentes ne puissent pas lire le meme compte avant
     * que l'une des deux n'ait commite (TOCTOU sur la protection du dernier admin / le plafond).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.role.name = :role AND u.active = true")
    List<User> findActiveByRoleForUpdate(@Param("role") RoleEnum role);

    /** Comptage simple, sans verrou (affichage) — le controle du plafond, lui, passe par findActiveByRoleForUpdate. */
    @Query("SELECT COUNT(u) FROM User u WHERE u.role.name = :role AND u.active = true")
    long countActiveByRole(@Param("role") RoleEnum role);

    /** Étudiants désactivés depuis plus de X jours — utilisé par le scheduler RGPD pour l'anonymisation. */
    @Query("SELECT u FROM User u WHERE TYPE(u) = com.itic.paris.platform.auth.model.Student " +
            "AND u.active = false AND u.deactivatedAt IS NOT NULL AND u.deactivatedAt < :cutoff")
    List<User> findDeactivatedStudentsForAnonymization(@Param("cutoff") Instant cutoff);

    @Query("SELECT u FROM User u WHERE u.role.name = :role " +
            "AND (:search IS NULL OR :search = '' " +
            "OR LOWER(u.firstName) LIKE LOWER(CONCAT('%', :search, '%')) " +
            "OR LOWER(u.lastName) LIKE LOWER(CONCAT('%', :search, '%')) " +
            "OR LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<User> findByRoleNameAndSearch(@Param("role") RoleEnum role, @Param("search") String search, Pageable pageable);

    /** Lot 15.3 : membres actifs de l'équipe (conseillers et admins), par nom (valideurs des offres d'entreprises). */
    @Query("SELECT u FROM User u WHERE u.role.name IN (com.itic.paris.platform.auth.model.enums.RoleEnum.ADVISOR, "
            + "com.itic.paris.platform.auth.model.enums.RoleEnum.ADMIN) AND u.active = true ORDER BY u.lastName, u.firstName")
    List<User> findActiveStaff();

    @Query("SELECT u FROM User u WHERE u.role.name IN (com.itic.paris.platform.auth.model.enums.RoleEnum.ADVISOR, com.itic.paris.platform.auth.model.enums.RoleEnum.ADMIN) " +
            "AND (:search IS NULL OR :search = '' " +
            "OR LOWER(u.firstName) LIKE LOWER(CONCAT('%', :search, '%')) " +
            "OR LOWER(u.lastName) LIKE LOWER(CONCAT('%', :search, '%')) " +
            "OR LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<User> findAllStaffBySearch(@Param("search") String search, Pageable pageable);

    /** Admins actifs affectes comme conseiller referent d'au moins un etudiant — a inclure dans
      * l'annuaire conseillers cote etudiant (voir V8__widen_student_advisor_to_any_staff.sql),
      * sans pour autant y lister tous les admins (seuls ceux qui jouent reellement ce role). */
    @Query("SELECT DISTINCT u FROM User u WHERE u.role.name = com.itic.paris.platform.auth.model.enums.RoleEnum.ADMIN " +
            "AND u.active = true " +
            "AND EXISTS (SELECT 1 FROM Student s WHERE s.advisor = u)")
    List<User> findActiveAdminsWithAssignedStudents();
}




