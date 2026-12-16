package com.dnd.simulator.service;

import com.dnd.simulator.dto.ApiDtos;
import com.dnd.simulator.entity.Faction;
import com.dnd.simulator.entity.World;
import com.dnd.simulator.repository.FactionRepository;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class FactionService {
  private final WorldService worlds;
  private final FactionRepository factions;
  private final FactionImageStorageService images;

  public FactionService(
      WorldService worlds, FactionRepository factions, FactionImageStorageService images) {
    this.worlds = worlds;
    this.factions = factions;
    this.images = images;
  }

  @Transactional
  public Faction createFaction(
      String worldId, ApiDtos.FactionRequest request, String ownerId) {
    World world = worlds.get(worldId, ownerId);
    return saveNewFaction(world, request, request.imageUrl());
  }

  @Transactional
  public Faction createFactionWithImage(
      String worldId,
      ApiDtos.FactionRequest request,
      MultipartFile image,
      String ownerId) {
    World world = worlds.get(worldId, ownerId);
    String imageUrl = images.store(image);
    return saveNewFaction(world, request, imageUrl);
  }

  @Transactional
  public Faction updateFaction(
      String worldId, String factionId, ApiDtos.FactionRequest request, String ownerId) {
    worlds.get(worldId, ownerId);
    return updateExistingFaction(worldId, factionId, request, request.imageUrl());
  }

  @Transactional
  public Faction updateFactionWithImage(
      String worldId,
      String factionId,
      ApiDtos.FactionRequest request,
      MultipartFile image,
      String ownerId) {
    worlds.get(worldId, ownerId);
    String imageUrl = images.store(image);
    return updateExistingFaction(worldId, factionId, request, imageUrl);
  }

  private Faction updateExistingFaction(
      String worldId, String factionId, ApiDtos.FactionRequest request, String imageUrl) {
    Faction faction =
        factions
            .findByIdAndWorldId(factionId, worldId)
            .orElseThrow(() -> new NoSuchElementException("Faction not found"));
    if (request.version() == null) {
      throw new IllegalArgumentException("A version is required to update a faction");
    }
    if (!request.version().equals(faction.getVersion())) {
      throw new ObjectOptimisticLockingFailureException(Faction.class, factionId);
    }
    String previousImageUrl = faction.getImageUrl();
    Faction updated = factions.save(fill(faction, request, imageUrl));
    if (!Objects.equals(previousImageUrl, updated.getImageUrl()) && previousImageUrl != null) {
      images.deleteAfterCommit(List.of(previousImageUrl));
    }
    return updated;
  }

  @Transactional
  public void deleteFaction(String worldId, String factionId, String ownerId) {
    worlds.get(worldId, ownerId);
    Faction faction =
        factions
            .findByIdAndWorldId(factionId, worldId)
            .orElseThrow(() -> new NoSuchElementException("Faction not found"));
    factions.delete(faction);
    if (faction.getImageUrl() != null) {
      images.deleteAfterCommit(List.of(faction.getImageUrl()));
    }
  }

  @Transactional(readOnly = true)
  public List<Faction> findByWorldId(String worldId) {
    return factions.findByWorldId(worldId);
  }

  private Faction saveNewFaction(
      World world, ApiDtos.FactionRequest request, String imageUrl) {
    Faction faction =
        new Faction(
            request.name(), request.alignment(), request.power(), request.description(), world);
    faction = fill(faction, request);
    faction.setImageUrl(imageUrl);
    return factions.save(faction);
  }

  private Faction fill(Faction faction, ApiDtos.FactionRequest request) {
    return fill(faction, request, request.imageUrl());
  }

  private Faction fill(Faction faction, ApiDtos.FactionRequest request, String imageUrl) {
    faction.setName(request.name());
    faction.setAlignment(request.alignment());
    faction.setPower(request.power());
    faction.setWealth(request.wealth());
    faction.setManpower(request.manpower());
    faction.setInfluence(request.influence());
    faction.setTerritory(request.territory());
    faction.setImageUrl(imageUrl);
    faction.setDescription(request.description());
    return faction;
  }
}
