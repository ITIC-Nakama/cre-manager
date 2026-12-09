package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceProfileView;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface CompanySpaceProfileViewRepository extends JpaRepository<CompanySpaceProfileView, UUID> {

    @EntityGraph(attributePaths = {"student", "student.promotion"})
    List<CompanySpaceProfileView> findByCompanyIdOrderByViewedAtDesc(UUID companyId);

    @EntityGraph(attributePaths = "company")
    List<CompanySpaceProfileView> findByStudentIdOrderByViewedAtDesc(UUID studentId);

    /** Nombre de consultations par entreprise et par type (liste du back-office). */
    @Query("SELECT v.company.id, v.kind, count(v) FROM CompanySpaceProfileView v GROUP BY v.company.id, v.kind")
    List<Object[]> countByCompanyAndKind();

    boolean existsByCompanyIdAndStudentIdAndKindAndViewedAtAfter(UUID companyId, UUID studentId,
                                                                 CompanySpaceProfileView.Kind kind, Instant after);

    /** Conservation : consultations de plus d'un an effacées la nuit. */
    @Modifying
    @Query("DELETE FROM CompanySpaceProfileView v WHERE v.viewedAt < :before")
    int deleteOlderThan(@Param("before") Instant before);

    @Modifying
    @Query("DELETE FROM CompanySpaceProfileView v WHERE v.student.id = :studentId")
    int deleteByStudentId(@Param("studentId") UUID studentId);
}
