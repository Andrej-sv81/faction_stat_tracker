package com.dnd.simulator.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
@Entity
@Table(name = "event_templates")
public class EventTemplate {
  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private String id;

  @Column(nullable = false, length = 120)
  private String category;

  @Column(nullable = false)
  private int factionCount;

  @Column(name = "event_text", nullable = false, length = 2000)
  private String text;

  @Column(nullable = false)
  private int arcanePowerDelta;

  @Column(nullable = false)
  private int manpowerDelta;

  @Column(nullable = false)
  private int wealthDelta;

  @Column(nullable = false)
  private int politicalPowerDelta;

  @Column(nullable = false)
  private int territoryDelta;

  public EventTemplate(
      String category,
      int factionCount,
      String text,
      int arcanePowerDelta,
      int manpowerDelta,
      int wealthDelta,
      int politicalPowerDelta,
      int territoryDelta) {
    this.category = category;
    this.factionCount = factionCount;
    this.text = text;
    this.arcanePowerDelta = arcanePowerDelta;
    this.manpowerDelta = manpowerDelta;
    this.wealthDelta = wealthDelta;
    this.politicalPowerDelta = politicalPowerDelta;
    this.territoryDelta = territoryDelta;
  }
}
