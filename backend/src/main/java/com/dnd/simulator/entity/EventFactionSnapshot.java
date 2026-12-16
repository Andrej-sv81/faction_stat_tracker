package com.dnd.simulator.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Embeddable
@Getter
@NoArgsConstructor
public class EventFactionSnapshot {
  @Column(name = "faction_id", nullable = false)
  private String factionId;

  @Column(nullable = false)
  private int power;

  @Column(nullable = false)
  private int wealth;

  @Column(nullable = false)
  private int manpower;

  @Column(nullable = false)
  private int influence;

  @Column(nullable = false)
  private int territory;

  public EventFactionSnapshot(Faction faction) {
    factionId = faction.getId();
    power = faction.getPower();
    wealth = faction.getWealth();
    manpower = faction.getManpower();
    influence = faction.getInfluence();
    territory = faction.getTerritory();
  }

  public void restore(Faction faction) {
    faction.setPower(power);
    faction.setWealth(wealth);
    faction.setManpower(manpower);
    faction.setInfluence(influence);
    faction.setTerritory(territory);
  }
}
