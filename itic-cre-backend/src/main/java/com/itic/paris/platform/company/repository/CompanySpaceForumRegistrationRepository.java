package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceForumRegistration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Lot 15.7 : inscriptions des entreprises au Forum alternance. */
public interface CompanySpaceForumRegistrationRepository extends JpaRepository<CompanySpaceForumRegistration, UUID> {

    /** Doublon : une seule inscription par adresse e-mail et par date de forum. */
    boolean existsByEmailIgnoreCaseAndForumDate(String email, LocalDate forumDate);

    List<CompanySpaceForumRegistration> findAllByOrderByCreatedAtDesc();

    /** Purge nocturne : inscriptions effacées un an après leur envoi, comme les autres demandes. */
    @Modifying
    @Query("DELETE FROM CompanySpaceForumRegistration r WHERE r.createdAt < :before")
    int deleteOlderThan(@Param("before") Instant before);

    /** Lot 15.4 (même règle que les demandes) : suppression d'une fiche entreprise à sa demande. */
    @Modifying
    @Query("DELETE FROM CompanySpaceForumRegistration r WHERE r.companyAccount.id = :companyId")
    int deleteByCompanyId(@Param("companyId") UUID companyId);

    /** Inscriptions envoyées sans accès (non rattachées) avec la même adresse que le contact d'une fiche effacée. */
    @Modifying
    @Query("DELETE FROM CompanySpaceForumRegistration r WHERE r.companyAccount IS NULL AND LOWER(r.email) = LOWER(:email)")
    int deleteUnlinkedByEmail(@Param("email") String email);
}
