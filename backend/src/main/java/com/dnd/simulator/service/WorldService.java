package com.dnd.simulator.service;

import com.dnd.simulator.dto.ApiDtos;
import com.dnd.simulator.entity.Faction;
import com.dnd.simulator.entity.World;
import com.dnd.simulator.repository.AppUserRepository;
import com.dnd.simulator.repository.FactionRepository;
import com.dnd.simulator.repository.SimulationLogRepository;
import com.dnd.simulator.repository.WorldEventRepository;
import com.dnd.simulator.repository.WorldRepository;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorldService {
  private final WorldRepository worlds;
  private final AppUserRepository users;
  private final FactionRepository factions;
  private final WorldEventRepository events;
  private final SimulationLogRepository logs;
  private final FactionImageStorageService images;

  public WorldService(
      WorldRepository worlds,
      AppUserRepository users,
      FactionRepository factions,
      WorldEventRepository events,
      SimulationLogRepository logs,
      FactionImageStorageService images) {
    this.worlds = worlds;
    this.users = users;
    this.factions = factions;
    this.events = events;
    this.logs = logs;
    this.images = images;
  }

  public List<World> list(String ownerId) {
    return worlds.findByOwnerIdOrderByCreatedAtDesc(ownerId);
  }

  public World get(String id, String ownerId) {
    return worlds
        .findByIdAndOwnerId(id, ownerId)
        .orElseThrow(() -> new NoSuchElementException("World not found"));
  }

  @Transactional
  public World create(ApiDtos.WorldRequest request, String ownerId) {
    return worlds.save(
        new World(
            request.name(),
            request.description(),
            users.findById(ownerId).orElseThrow()));
  }

  @Transactional
  public World update(String id, ApiDtos.WorldRequest request, String ownerId) {
    World world = get(id, ownerId);
    world.setName(request.name());
    world.setDescription(request.description());
    return worlds.save(world);
  }

  @Transactional
  public void delete(String id, String ownerId) {
    World world = get(id, ownerId);
    List<String> imageUrls =
        factions.findByWorldId(id).stream()
            .map(Faction::getImageUrl)
            .filter(Objects::nonNull)
            .toList();
    events.deleteByWorldId(id);
    logs.deleteByWorldId(id);
    factions.deleteByWorldId(id);
    worlds.delete(world);
    images.deleteAfterCommit(imageUrls);
  }
}
