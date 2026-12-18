package com.dnd.simulator;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dnd.simulator.dto.ApiDtos;
import com.dnd.simulator.entity.World;
import com.dnd.simulator.service.WorldService;
import com.dnd.simulator.service.WorldSimulationScheduler;
import com.dnd.simulator.service.WorldSimulationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class WorldSimulationSchedulerTest {
  private WorldService worlds;
  private WorldSimulationService simulations;
  private WorldSimulationScheduler scheduler;

  @BeforeEach
  void setUp() {
    worlds = mock(WorldService.class);
    simulations = mock(WorldSimulationService.class);
    when(worlds.get("world-1", "user-1")).thenReturn(mock(World.class));
    scheduler = new WorldSimulationScheduler(worlds, simulations);
  }

  @AfterEach
  void shutDownScheduler() {
    scheduler.shutdown();
  }

  @Test
  void startsOnlyOneSchedulePerWorldAndStopsIt() {
    ApiDtos.SimulationStatusResponse started =
        scheduler.start("world-1", "user-1", new ApiDtos.SimulationControlRequest(5, 0.5));
    ApiDtos.SimulationStatusResponse duplicate =
        scheduler.start("world-1", "user-1", new ApiDtos.SimulationControlRequest(1, 1.0));

    assertTrue(started.running());
    assertTrue(duplicate.running());
    assertEquals(5, duplicate.intervalMinutes());
    assertEquals(0.5, duplicate.severity(), 0.0);

    ApiDtos.SimulationStatusResponse stopped = scheduler.stop("world-1", "user-1");

    assertFalse(stopped.running());
    assertEquals(5, stopped.intervalMinutes());
    assertEquals(0.5, stopped.severity(), 0.0);
    assertFalse(scheduler.status("world-1", "user-1").running());
    verify(worlds, times(4)).get("world-1", "user-1");
    verify(simulations, org.mockito.Mockito.times(1)).simulate("world-1", "user-1", 0.5);
  }

  @Test
  void rejectsInvalidInterval() {
    assertThrows(
        IllegalArgumentException.class,
        () -> scheduler.start("world-1", "user-1", new ApiDtos.SimulationControlRequest(0, 3.0)));

    assertFalse(scheduler.status("world-1", "user-1").running());
  }

  @Test
  void rejectsSeverityOutsideSupportedRange() {
    assertThrows(
        IllegalArgumentException.class,
        () -> scheduler.start("world-1", "user-1", new ApiDtos.SimulationControlRequest(5, 1.5)));

    assertFalse(scheduler.status("world-1", "user-1").running());
  }

  @Test
  void defaultsStoppedSimulationStatusToSeverityOne() {
    assertEquals(1.0, scheduler.status("world-1", "user-1").severity(), 0.0);
  }

  @Test
  void logoutStopsEveryScheduleOwnedByThatUser() {
    when(worlds.get("world-2", "user-1")).thenReturn(mock(World.class));
    when(worlds.get("world-3", "user-2")).thenReturn(mock(World.class));
    scheduler.start("world-1", "user-1", new ApiDtos.SimulationControlRequest(5, 3.0));
    scheduler.start("world-2", "user-1", new ApiDtos.SimulationControlRequest(10, 3.0));
    scheduler.start("world-3", "user-2", new ApiDtos.SimulationControlRequest(15, 3.0));

    scheduler.stopAllForOwner("user-1");

    assertFalse(scheduler.status("world-1", "user-1").running());
    assertFalse(scheduler.status("world-2", "user-1").running());
    assertTrue(scheduler.status("world-3", "user-2").running());
  }

  @Test
  void deletingAWorldStopsAndRemovesItsSchedule() {
    scheduler.start("world-1", "user-1", new ApiDtos.SimulationControlRequest(5, 3.0));

    scheduler.stopAndRemove("world-1", "user-1");

    assertFalse(scheduler.status("world-1", "user-1").running());
  }
}
