package com.dnd.simulator.repository;

import com.dnd.simulator.entity.EventTemplate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface EventTemplateRepository extends JpaRepository<EventTemplate, String> {
  List<EventTemplate> findByFactionCount(int factionCount);

  List<EventTemplate> findByCategoryAndFactionCount(String category, int factionCount);

  @Query("select distinct entry.category from EventTemplate entry order by entry.category")
  List<String> findCategories();
}
