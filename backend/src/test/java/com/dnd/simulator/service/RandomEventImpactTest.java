package com.dnd.simulator.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

import com.dnd.simulator.entity.Faction;
import com.dnd.simulator.entity.World;
import java.util.List;
import java.util.Random;
import org.junit.jupiter.api.Test;

class RandomEventImpactTest {
  @Test
  void allianceImprovesManpowerAndInfluence() {
    RandomEventImpact.StatDeltas deltas =
        RandomEventImpact.forEvent("ALLIANCE", "Politics, Diplomacy & Leadership", 8, new Random(1));

    assertEquals(0, deltas.powerDelta());
    assertEquals(0, deltas.wealthDelta());
    assertEquals(8, deltas.manpowerDelta());
    assertEquals(8, deltas.influenceDelta());
    assertEquals(0, deltas.territoryDelta());
  }

  @Test
  void monetaryGainIncreasesWealth() {
    RandomEventImpact.StatDeltas deltas =
        RandomEventImpact.forEvent("MONETARY_GAIN", "Economy & Resources", 12, new Random(1));

    assertEquals(12, deltas.wealthDelta());
    assertEquals(0, deltas.manpowerDelta());
    assertEquals(0, deltas.influenceDelta());
  }

  @Test
  void conflictReducesWealthManpowerAndPower() {
    RandomEventImpact.StatDeltas deltas =
        RandomEventImpact.forEvent("CONFLICT", "Warfare & Security", 10, new Random(1));

    assertTrue(deltas.wealthDelta() < 0);
    assertTrue(deltas.manpowerDelta() < 0);
    assertTrue(deltas.powerDelta() < 0);
    assertEquals(0, deltas.influenceDelta());
  }

  @Test
  void ambiguousMigrationCanRepresentAnInfluxOrAnExodus() {
    RandomEventImpact.StatDeltas deltas =
        RandomEventImpact.forEvent("MIGRATION", "Environment & Society", 7, new Random(1));

    assertTrue(
        (deltas.manpowerDelta() > 0 && deltas.wealthDelta() > 0)
            || (deltas.manpowerDelta() < 0 && deltas.wealthDelta() < 0));
  }

  @Test
  void unknownTypesUseTheirDomainForAReasonableFallback() {
    RandomEventImpact.StatDeltas deltas =
        RandomEventImpact.forEvent("NEW_ECONOMIC_EVENT", "Economy & Resources", 6, new Random(1));

    assertEquals(6, deltas.wealthDelta());
    assertEquals(0, deltas.powerDelta());
    assertEquals(0, deltas.manpowerDelta());
  }

  @Test
  void softensPositiveImpactsNearTheUpperBound() {
    Faction faction = factionWithStats(50, 90);
    RandomEventImpact.StatDeltas raw =
        RandomEventImpact.forEvent(
            "MONETARY_GAIN", "Economy & Resources", 5, new Random(1));

    RandomEventImpact.StatDeltas balanced =
        RandomEventImpact.balanceForTargets(raw, List.of(faction));

    assertEquals(1, balanced.wealthDelta());
  }

  @Test
  void softensNegativeImpactsNearTheLowerBound() {
    Faction faction = factionWithStats(50, 10);
    RandomEventImpact.StatDeltas raw =
        RandomEventImpact.forEvent("CONFLICT", "Warfare", 5, new Random(1));

    RandomEventImpact.StatDeltas balanced =
        RandomEventImpact.balanceForTargets(raw, List.of(faction));

    assertEquals(-1, balanced.wealthDelta());
  }

  @Test
  void removesImpactsThatCannotMoveAStatBeyondItsBound() {
    Faction faction = factionWithStats(50, 100);
    RandomEventImpact.StatDeltas raw =
        RandomEventImpact.forEvent(
            "MONETARY_GAIN", "Economy & Resources", 5, new Random(1));

    RandomEventImpact.StatDeltas balanced =
        RandomEventImpact.balanceForTargets(raw, List.of(faction));

    assertEquals(0, balanced.wealthDelta());
    assertEquals("No measurable stat change", balanced.summary());
  }

  private Faction factionWithStats(int power, int wealth) {
    Faction faction = new Faction("Faction", "Neutral", power, null, mock(World.class));
    faction.setWealth(wealth);
    faction.setManpower(50);
    faction.setInfluence(50);
    faction.setTerritory(50);
    return faction;
  }
}
