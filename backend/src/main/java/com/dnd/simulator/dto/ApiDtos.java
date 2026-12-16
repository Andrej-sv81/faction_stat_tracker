package com.dnd.simulator.dto;

import jakarta.validation.constraints.*;

public final class ApiDtos {
  public record WorldRequest(
      @NotBlank @Size(max = 120) String name, @Size(max = 1000) String description) {}

  public record FactionRequest(
      @NotBlank @Size(max = 120) String name,
      @NotBlank
          @Size(max = 60)
          @Pattern(
              regexp =
                  "^(Lawful Good|Neutral Good|Chaotic Good|Lawful Neutral|True Neutral|Chaotic Neutral|Lawful Evil|Neutral Evil|Chaotic Evil)$")
          String alignment,
      @Min(0) @Max(100) int power,
      @Min(0) @Max(100) int wealth,
      @Min(0) @Max(100) int manpower,
      @Min(0) @Max(100) int influence,
      @Min(0) @Max(100) int territory,
      @Size(max = 200_000) String imageUrl,
      @Size(max = 1000) String description,
      @PositiveOrZero Long version) {}

  public record EventRequest(
      @NotBlank @Size(max = 120) String title,
      @NotBlank @Size(max = 64) String type,
      String targetFactionId,
      String secondTargetFactionId,
      @Min(-100) @Max(100) int powerDelta,
      @Min(-100) @Max(100) int wealthDelta,
      @Min(-100) @Max(100) int manpowerDelta,
      @Min(-100) @Max(100) int influenceDelta,
      @Min(-20) @Max(20) int territoryDelta,
      @Size(max = 2000) String details,
      @Min(1) @Max(5) Integer severity,
      @PositiveOrZero Long version) {}

  public record EventTypeResponse(String code, String name, String domain, String description) {}

  public record EventTriggerRequest(
      @Size(max = 120) String category,
      @Size(max = 120) String targetFactionId,
      @Size(max = 120) String secondTargetFactionId,
      @Min(1) @Max(5) Integer severity) {}

  public record SimulationControlRequest(
      @Min(1) @Max(1440) int intervalMinutes,
      @Min(1) @Max(5) int severity) {}

  public record SimulationStatusResponse(
      boolean running,
      int intervalMinutes,
      int severity,
      String lastError) {}
}
