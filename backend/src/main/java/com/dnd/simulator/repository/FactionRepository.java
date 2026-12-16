package com.dnd.simulator.repository;

import com.dnd.simulator.entity.Faction;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FactionRepository extends JpaRepository<Faction, String> {
  List<Faction> findByWorldId(String worldId);

  Optional<Faction> findByIdAndWorldId(String id, String worldId);

  @Query("select f from Faction f where f.imageUrl = :imageUrl and f.world.owner.id = :ownerId")
  Optional<Faction> findByImageUrlAndOwnerId(
      @Param("imageUrl") String imageUrl, @Param("ownerId") String ownerId);

  boolean existsByImageUrl(String imageUrl);

  void deleteByWorldId(String worldId);
}
