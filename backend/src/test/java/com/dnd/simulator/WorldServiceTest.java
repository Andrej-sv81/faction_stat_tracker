package com.dnd.simulator;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dnd.simulator.dto.ApiDtos;
import com.dnd.simulator.entity.AppUser;
import com.dnd.simulator.entity.World;
import com.dnd.simulator.repository.AppUserRepository;
import com.dnd.simulator.repository.FactionRepository;
import com.dnd.simulator.repository.SimulationLogRepository;
import com.dnd.simulator.repository.WorldEventRepository;
import com.dnd.simulator.repository.WorldRepository;
import com.dnd.simulator.service.WorldService;
import com.dnd.simulator.service.FactionImageStorageService;
import java.util.NoSuchElementException;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

class WorldServiceTest {
  private WorldRepository worlds;
  private AppUserRepository users;
  private FactionRepository factions;
  private WorldEventRepository events;
  private SimulationLogRepository logs;
  private FactionImageStorageService images;
  private WorldService service;

  @BeforeEach
  void setUp() {
    worlds = mock(WorldRepository.class);
    users = mock(AppUserRepository.class);
    factions = mock(FactionRepository.class);
    events = mock(WorldEventRepository.class);
    logs = mock(SimulationLogRepository.class);
    images = mock(FactionImageStorageService.class);
    service = new WorldService(worlds, users, factions, events, logs, images);
  }

  @Test
  void updatesOnlyAWorldOwnedByTheRequester() {
    World world = new World("Old name", "Old description", new AppUser("owner@example.test", "hash"));
    when(worlds.findByIdAndOwnerId("world-1", "user-1")).thenReturn(Optional.of(world));
    when(worlds.save(world)).thenReturn(world);

    World updated = service.update("world-1", new ApiDtos.WorldRequest("New name", "New lore"), "user-1");

    assertEquals("New name", updated.getName());
    assertEquals("New lore", updated.getDescription());
    verify(worlds).save(world);
  }

  @Test
  void refusesToUpdateAWorldNotOwnedByTheRequester() {
    when(worlds.findByIdAndOwnerId("world-1", "user-2")).thenReturn(Optional.empty());

    assertThrows(
        NoSuchElementException.class,
        () -> service.update("world-1", new ApiDtos.WorldRequest("New name", null), "user-2"));
  }

  @Test
  void deletesWorldDataBeforeDeletingTheOwnedWorld() {
    World world = new World("Old name", "Old description", new AppUser("owner@example.test", "hash"));
    when(worlds.findByIdAndOwnerId("world-1", "user-1")).thenReturn(Optional.of(world));

    service.delete("world-1", "user-1");

    InOrder deletionOrder = inOrder(events, logs, factions, worlds);
    deletionOrder.verify(events).deleteByWorldId("world-1");
    deletionOrder.verify(logs).deleteByWorldId("world-1");
    deletionOrder.verify(factions).deleteByWorldId("world-1");
    deletionOrder.verify(worlds).delete(world);
  }
}
