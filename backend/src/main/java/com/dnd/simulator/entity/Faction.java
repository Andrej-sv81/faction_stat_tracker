package com.dnd.simulator.entity;

import java.util.Locale;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@NoArgsConstructor
@Entity
public class Faction {
  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private String id;

  @Version
  @Column(nullable = false, columnDefinition = "bigint default 0")
  private Long version;

  @Column(nullable = false)
  @Setter
  private String name;

  private String alignment;
  private int power;
  private int wealth;
  private int manpower;
  private int influence;
  private int territory;
  @Column(length = 200_000)
  @Setter
  private String imageUrl;

  @Setter
  private String description;

  @ManyToOne(optional = false)
  @Setter
  private World world;

  public Faction(String name, String alignment, int power, String description, World world) {
    this.name = name;
    this.alignment = normalizeAlignment(alignment);
    this.power = power;
    this.description = description;
    this.world = world;
  }

  public String getAlignment() {
    return normalizeAlignment(alignment);
  }

  public void setAlignment(String alignment) {
    this.alignment = normalizeAlignment(alignment);
  }

  public void setPower(int power) {
    this.power = clamp(power);
  }

  public void setWealth(int wealth) {
    this.wealth = clamp(wealth);
  }

  public void setManpower(int manpower) {
    this.manpower = clamp(manpower);
  }

  public void setInfluence(int influence) {
    this.influence = clamp(influence);
  }

  public void setTerritory(int territory) {
    this.territory = Math.max(0, Math.min(100, territory));
  }

  @JsonIgnore
  public World getWorld() {
    return world;
  }

  private int clamp(int value) {
    return Math.max(0, Math.min(100, value));
  }

  private static String normalizeAlignment(String alignment) {
    if (alignment == null || alignment.isBlank()) {
      return "True Neutral";
    }

    return switch (alignment.trim().toLowerCase(Locale.ROOT)) {
      case "lawful good" -> "Lawful Good";
      case "neutral good" -> "Neutral Good";
      case "chaotic good" -> "Chaotic Good";
      case "lawful neutral", "order" -> "Lawful Neutral";
      case "true neutral", "neutral", "arcane" -> "True Neutral";
      case "chaotic neutral", "rebel" -> "Chaotic Neutral";
      case "lawful evil" -> "Lawful Evil";
      case "neutral evil" -> "Neutral Evil";
      case "chaotic evil" -> "Chaotic Evil";
      default -> "True Neutral";
    };
  }
}
