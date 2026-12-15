package com.carevoice.template;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TemplateRepository extends JpaRepository<Template, Long> {

    @Query("""
            select t from Template t
            where t.doctorId is null or t.doctorId = :doctorId
            order by t.builtIn desc, t.id
            """)
    List<Template> findVisibleTo(@Param("doctorId") long doctorId);

    @Query("select t from Template t where t.id = :id and (t.doctorId is null or t.doctorId = :doctorId)")
    Optional<Template> findVisibleById(@Param("id") long id, @Param("doctorId") long doctorId);

    Optional<Template> findByBuiltInTrueAndName(String name);
}
