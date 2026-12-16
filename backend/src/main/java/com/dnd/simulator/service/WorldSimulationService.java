package com.dnd.simulator.service;

import com.dnd.simulator.dto.ApiDtos;
import com.dnd.simulator.entity.EventType;
import com.dnd.simulator.entity.EventTemplate;
import com.dnd.simulator.entity.Faction;
import com.dnd.simulator.entity.World;
import com.dnd.simulator.entity.WorldEvent;
import com.dnd.simulator.entity.SimulationLog;
import com.dnd.simulator.repository.EventTemplateRepository;
import com.dnd.simulator.repository.SimulationLogRepository;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Random;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorldSimulationService {
  private static final String RANDOM = "RANDOM";
  private static final int DEFAULT_SEVERITY = 3;

  private final WorldService worlds;
  private final FactionService factions;
  private final WorldEventService events;
  private final EventTemplateRepository templates;
  private final SimulationLogRepository logs;
  private final Random random = new Random();

  public WorldSimulationService(
      WorldService worlds,
      FactionService factions,
      WorldEventService events,
      EventTemplateRepository templates,
      SimulationLogRepository logs) {
    this.worlds = worlds;
    this.factions = factions;
    this.events = events;
    this.templates = templates;
    this.logs = logs;
  }

  @Transactional
  public Map<String, Object> simulate(String worldId, String ownerId) {
    return simulate(worldId, ownerId, DEFAULT_SEVERITY);
  }

  @Transactional
  public Map<String, Object> simulate(String worldId, String ownerId, int severity) {
    validateSeverity(severity);
    World world = worlds.get(worldId, ownerId);
    List<Faction> available = factions.findByWorldId(worldId);
    if (available.isEmpty()) {
      String message = "The realm waits for its first faction.";
      logs.save(new SimulationLog(message, world));
      return Map.of("eventCreated", false, "message", message, "factions", available);
    }

    List<EventTemplate> choices =
        templates.findAll().stream()
            .filter(template -> template.getFactionCount() <= available.size())
            .toList();
    EventTemplate template = choose(choices);
    Faction first = chooseRandom(available, List.of());
    Faction second =
        template.getFactionCount() == 2 ? chooseRandom(available, List.of(first)) : null;
    return executeTemplate(world, worldId, template, first, second, severity);
  }

  @Transactional
  public Map<String, Object> triggerEvent(
      String worldId, String ownerId, ApiDtos.EventTriggerRequest request) {
    World world = worlds.get(worldId, ownerId);
    List<Faction> available = factions.findByWorldId(worldId);
    if (available.isEmpty()) {
      throw new IllegalArgumentException("Add at least one faction before triggering an event");
    }
    int severity = request.severity() == null ? DEFAULT_SEVERITY : request.severity();
    validateSeverity(severity);

    String secondChoice = normalizeFactionChoice(request.secondTargetFactionId());
    int factionCount = secondChoice == null ? 1 : 2;
    String category = normalizeCategory(request.category());
    if (category != null && !templates.findCategories().contains(category)) {
      throw new IllegalArgumentException("Unsupported event category: " + request.category());
    }

    List<EventTemplate> choices =
        category == null
            ? templates.findByFactionCount(factionCount)
            : templates.findByCategoryAndFactionCount(category, factionCount);
    EventTemplate template = choose(choices);

    Faction second = null;
    if (secondChoice != null && !RANDOM.equalsIgnoreCase(secondChoice)) {
      second = findFaction(available, secondChoice);
    }
    String firstChoice = normalizeFactionChoice(request.targetFactionId());
    Faction first =
        firstChoice == null || RANDOM.equalsIgnoreCase(firstChoice)
            ? chooseRandom(available, second == null ? List.of() : List.of(second))
            : findFaction(available, firstChoice);

    if (secondChoice != null) {
      if (second != null && second.getId().equals(first.getId())) {
        throw new IllegalArgumentException("Event targets must be different factions");
      }
      if (second == null) {
        second = chooseRandom(available, List.of(first));
      }
    }

    return executeTemplate(world, worldId, template, first, second, severity);
  }

  @Transactional(readOnly = true)
  public List<String> categories(String worldId, String ownerId) {
    worlds.get(worldId, ownerId);
    return templates.findCategories();
  }

  private Map<String, Object> executeTemplate(
      World world,
      String worldId,
      EventTemplate template,
      Faction first,
      Faction second,
      int severity) {
    EventType type =
        events.enabledTypes().stream()
            .filter(eventType -> eventType.getDomain().equals(template.getCategory()))
            .findFirst()
            .orElseThrow(
                () ->
                    new IllegalStateException(
                        "No enabled event type is configured for " + template.getCategory()));
    String description =
        template
            .getText()
            .replace("{faction_1}", first.getName())
            .replace("{faction_2}", second == null ? "" : second.getName());
    ApiDtos.EventRequest request =
        new ApiDtos.EventRequest(
            first.getName(),
            type.getCode(),
            first.getId(),
            second == null ? null : second.getId(),
            template.getArcanePowerDelta() * severity,
            template.getWealthDelta() * severity,
            template.getManpowerDelta() * severity,
            template.getPoliticalPowerDelta() * severity,
            template.getTerritoryDelta() * severity,
            description,
            severity,
            null);
    WorldEvent created = events.createForWorld(world, request);
    return Map.of(
        "eventCreated", true,
        "message", created.getTitle(),
        "factions", factions.findByWorldId(worldId));
  }

  private EventTemplate choose(List<EventTemplate> choices) {
    if (choices.isEmpty()) {
      throw new IllegalStateException("No event templates match the selected category and factions");
    }
    return choices.get(random.nextInt(choices.size()));
  }

  private Faction chooseRandom(List<Faction> available, List<Faction> excluded) {
    List<Faction> candidates =
        available.stream()
            .filter(candidate ->
                excluded.stream().noneMatch(faction -> faction.getId().equals(candidate.getId())))
            .toList();
    if (candidates.isEmpty()) {
      throw new IllegalArgumentException("Two distinct factions are required for this event");
    }
    return candidates.get(random.nextInt(candidates.size()));
  }

  private Faction findFaction(List<Faction> available, String factionId) {
    return available.stream()
        .filter(faction -> faction.getId().equals(factionId))
        .findFirst()
        .orElseThrow(() -> new NoSuchElementException("Faction not found in this world"));
  }

  private String normalizeCategory(String category) {
    if (category == null || category.isBlank() || "Random".equalsIgnoreCase(category.strip())) {
      return null;
    }
    return category.strip();
  }

  private String normalizeFactionChoice(String factionId) {
    return factionId == null || factionId.isBlank() ? null : factionId.strip();
  }

  private void validateSeverity(int severity) {
    if (severity < 1 || severity > 5) {
      throw new IllegalArgumentException("Event severity must be between 1 and 5");
    }
  }
}
