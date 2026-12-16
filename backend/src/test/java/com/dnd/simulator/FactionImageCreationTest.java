package com.dnd.simulator;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dnd.simulator.dto.ApiDtos;
import com.dnd.simulator.entity.Faction;
import com.dnd.simulator.entity.World;
import com.dnd.simulator.repository.FactionRepository;
import com.dnd.simulator.service.FactionImageStorageService;
import com.dnd.simulator.service.FactionService;
import com.dnd.simulator.service.WorldService;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class FactionImageCreationTest {
  @Test
  void storesTheImagePathOnTheCreatedFaction() {
    WorldService worlds = mock(WorldService.class);
    FactionRepository factions = mock(FactionRepository.class);
    FactionImageStorageService images = mock(FactionImageStorageService.class);
    World world = mock(World.class);
    MockMultipartFile image =
        new MockMultipartFile("image", "crest.webp", "image/webp", new byte[] {1, 2, 3});
    ApiDtos.FactionRequest request =
        new ApiDtos.FactionRequest(
            "House Veyr", "Lawful Neutral", 50, 50, 50, 50, 10, "", "A border house", null);
    when(worlds.get("world-1", "user-1")).thenReturn(world);
    when(images.store(image)).thenReturn("/api/faction-images/image-id");
    when(factions.save(any(Faction.class))).thenAnswer(invocation -> invocation.getArgument(0));
    FactionService service = new FactionService(worlds, factions, images);

    Faction created = service.createFactionWithImage("world-1", request, image, "user-1");

    assertEquals("/api/faction-images/image-id", created.getImageUrl());
    verify(images).store(image);
    verify(factions).save(created);
  }

  @Test
  void storesReplacementImageAndSchedulesOldImageForCleanup() {
    WorldService worlds = mock(WorldService.class);
    FactionRepository factions = mock(FactionRepository.class);
    FactionImageStorageService images = mock(FactionImageStorageService.class);
    Faction faction = mock(Faction.class);
    MockMultipartFile image =
        new MockMultipartFile("image", "new-crest.webp", "image/webp", new byte[] {1, 2, 3});
    ApiDtos.FactionRequest request =
        new ApiDtos.FactionRequest(
            "House Veyr",
            "Lawful Neutral",
            75,
            50,
            50,
            50,
            10,
            "",
            "A border house",
            4L);
    when(worlds.get("world-1", "user-1")).thenReturn(mock(World.class));
    when(factions.findByIdAndWorldId("faction-1", "world-1")).thenReturn(Optional.of(faction));
    when(faction.getVersion()).thenReturn(4L);
    when(faction.getImageUrl())
        .thenReturn("/api/faction-images/old-image", "/api/faction-images/new-image");
    when(images.store(image)).thenReturn("/api/faction-images/new-image");
    when(factions.save(any(Faction.class))).thenAnswer(invocation -> invocation.getArgument(0));
    FactionService service = new FactionService(worlds, factions, images);

    Faction updated =
        service.updateFactionWithImage("world-1", "faction-1", request, image, "user-1");

    verify(images).store(image);
    verify(faction).setPower(75);
    verify(faction).setImageUrl("/api/faction-images/new-image");
    verify(factions).save(faction);
    verify(images).deleteAfterCommit(List.of("/api/faction-images/old-image"));
  }
}
