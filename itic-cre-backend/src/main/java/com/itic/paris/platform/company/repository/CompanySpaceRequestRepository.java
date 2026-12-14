package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface CompanySpaceRequestRepository extends JpaRepository<CompanySpaceRequest, UUID> {

    @EntityGraph(attributePaths = {"program", "student", "student.promotion", "handledBy"})
    Page<CompanySpaceRequest> findByStatusOrderByCreatedAtDesc(CompanySpaceRequest.Status status, Pageable pageable);

    @EntityGraph(attributePaths = {"program", "student", "student.promotion", "handledBy"})
    Page<CompanySpaceRequest> findAllByOrderByCreatedAtDesc(Pageable pageable);

    long countByStatus(CompanySpaceRequest.Status status);

    @EntityGraph(attributePaths = "program")
    List<CompanySpaceRequest> findByStudentIdOrderByCreatedAtDesc(UUID studentId);

    /** Lot 15.6 : demandes envoyées par une fiche entreprise (page « Mes offres »). */
    @EntityGraph(attributePaths = {"program", "student"})
    List<CompanySpaceRequest> findByCompanyAccountIdOrderByCreatedAtDesc(UUID companyId);

    @Query("SELECT r.program.id, count(r) FROM CompanySpaceRequest r WHERE r.program IS NOT NULL AND r.createdAt >= :since GROUP BY r.program.id")
    List<Object[]> countByProgramSince(@Param("since") Instant since);

    @Modifying
    @Query("DELETE FROM CompanySpaceRequest r WHERE r.student.id = :studentId")
    int deleteByStudentId(@Param("studentId") UUID studentId);

    /** Lot 15.4 : suppression d'une fiche entreprise à sa demande : ses demandes « Ce profil m'intéresse » partent aussi. */
    @Modifying
    @Query("DELETE FROM CompanySpaceRequest r WHERE r.companyAccount.id = :companyId")
    int deleteByCompanyId(@Param("companyId") UUID companyId);

    /**
     * Lot 15.4 (verification du 10/12) : demandes envoyees sans lien d'acces (donc non rattachees a la fiche) avec la
     * meme adresse que le contact d'une fiche effacee : elles portent son nom, son adresse et son telephone.
     */
    @Modifying
    @Query("DELETE FROM CompanySpaceRequest r WHERE r.companyAccount IS NULL AND LOWER(r.email) = LOWER(:email)")
    int deleteUnlinkedByEmail(@Param("email") String email);

    @Modifying
    @Query("DELETE FROM CompanySpaceRequest r WHERE r.createdAt < :before")
    int deleteOlderThan(@Param("before") Instant before);
}
