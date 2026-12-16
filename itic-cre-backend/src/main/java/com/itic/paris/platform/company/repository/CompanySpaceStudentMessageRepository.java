package com.itic.paris.platform.company.repository;

import com.itic.paris.platform.company.model.CompanySpaceStudentMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface CompanySpaceStudentMessageRepository extends JpaRepository<CompanySpaceStudentMessage, UUID> {

    List<CompanySpaceStudentMessage> findByThreadIdInOrderByCreatedAtAsc(Collection<UUID> threadIds);

    @Modifying
    @Query("delete from CompanySpaceStudentMessage m where m.thread.student.id = :studentId")
    int deleteByStudentId(@Param("studentId") UUID studentId);
}
