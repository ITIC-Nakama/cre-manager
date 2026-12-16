package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceStudentThread;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CompanySpaceStudentThreadRepository extends JpaRepository<CompanySpaceStudentThread, UUID> {

    Optional<CompanySpaceStudentThread> findByCompanyIdAndStudentId(UUID companyId, UUID studentId);

    List<CompanySpaceStudentThread> findByStudentIdOrderByLastMessageAtDesc(UUID studentId);

    @Query("select count(t) from CompanySpaceStudentThread t where t.student.id = :studentId "
            + "and (t.studentReadAt is null or t.studentReadAt < t.lastMessageAt) "
            + "and exists (select m from CompanySpaceStudentMessage m where m.thread = t and m.author = "
            + "com.itic.paris.platform.company.model.CompanySpaceStudentMessage.Author.COMPANY "
            + "and (t.studentReadAt is null or m.createdAt > t.studentReadAt))")
    long countUnreadForStudent(@Param("studentId") UUID studentId);

    @Modifying
    @Query("delete from CompanySpaceStudentThread t where t.student.id = :studentId")
    int deleteByStudentId(@Param("studentId") UUID studentId);

    @Modifying
    @Query("delete from CompanySpaceStudentThread t where t.lastMessageAt < :before")
    int deleteOlderThan(@Param("before") Instant before);
}
