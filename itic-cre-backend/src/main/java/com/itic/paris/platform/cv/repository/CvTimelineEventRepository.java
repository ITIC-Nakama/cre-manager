package com.itic.paris.platform.cv.repository;

import com.itic.paris.platform.cv.model.CvTimelineEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface CvTimelineEventRepository extends JpaRepository<CvTimelineEvent, UUID> {

    List<CvTimelineEvent> findByStudentIdOrderByCreatedAtAsc(UUID studentId);

    long countByStudentIdAndKind(UUID studentId, CvTimelineEvent.Kind kind);

    @Modifying
    @Query("delete from CvTimelineEvent e where e.student.id = :studentId")
    int deleteByStudentId(@Param("studentId") UUID studentId);
}
