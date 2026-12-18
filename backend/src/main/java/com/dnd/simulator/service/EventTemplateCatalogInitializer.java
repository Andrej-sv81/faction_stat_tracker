package com.dnd.simulator.service;

import com.dnd.simulator.entity.EventTemplate;
import com.dnd.simulator.entity.EventType;
import com.dnd.simulator.repository.EventTemplateRepository;
import com.dnd.simulator.repository.EventTypeRepository;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class EventTemplateCatalogInitializer implements ApplicationRunner {
  private static final String CATALOG_RESOURCE = "event_templates.csv";
  private static final String HEADER =
      "category,faction_count,template,arcane_power_delta,manpower_delta,wealth_delta,"
          + "political_power_delta,territory_delta";
  private static final Pattern PLACEHOLDER = Pattern.compile("\\{([^}]+)}");

  private final EventTemplateRepository templates;
  private final EventTypeRepository eventTypes;

  public EventTemplateCatalogInitializer(
      EventTemplateRepository templates, EventTypeRepository eventTypes) {
    this.templates = templates;
    this.eventTypes = eventTypes;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) throws Exception {
    Map<String, String> categoriesByCode = new HashMap<>();
    List<EventTemplate> loadedTemplates = new ArrayList<>();

    try (BufferedReader reader =
        new BufferedReader(
            new InputStreamReader(
                new ClassPathResource(CATALOG_RESOURCE).getInputStream(),
                StandardCharsets.UTF_8))) {
      String header = reader.readLine();
      if (header != null && header.startsWith("\uFEFF")) {
        header = header.substring(1);
      }
      if (!HEADER.equals(header)) {
        throw new IllegalStateException("Unexpected event template catalog header");
      }

      String line;
      int lineNumber = 1;
      while ((line = reader.readLine()) != null) {
        lineNumber++;
        if (line.isBlank()) {
          continue;
        }
        List<String> fields = CsvLineParser.parse(line, CATALOG_RESOURCE, lineNumber);
        if (fields.size() != 8) {
          throw invalidRow(lineNumber, "expected eight columns");
        }

        String category = fields.get(0).strip();
        int factionCount = parseInteger(fields.get(1), lineNumber, "faction_count");
        String text = fields.get(2).strip();
        String categoryCode = category.toUpperCase(Locale.ROOT);
        if (category.isBlank() || categoryCode.length() > 64) {
          throw invalidRow(lineNumber, "category must be between 1 and 64 characters");
        }
        String previousCategory = categoriesByCode.putIfAbsent(categoryCode, category);
        if (previousCategory != null && !previousCategory.equals(category)) {
          throw invalidRow(lineNumber, "category conflicts with " + previousCategory);
        }
        validateTemplate(text, factionCount, lineNumber);

        int arcanePowerDelta = parseDelta(fields.get(3), lineNumber, "arcane_power_delta", -100, 100);
        int manpowerDelta = parseDelta(fields.get(4), lineNumber, "manpower_delta", -100, 100);
        int wealthDelta = parseDelta(fields.get(5), lineNumber, "wealth_delta", -100, 100);
        int politicalPowerDelta =
            parseDelta(fields.get(6), lineNumber, "political_power_delta", -100, 100);
        int territoryDelta = parseDelta(fields.get(7), lineNumber, "territory_delta", -20, 20);

        loadedTemplates.add(
            new EventTemplate(
                category,
                factionCount,
                text,
                arcanePowerDelta,
                manpowerDelta,
                wealthDelta,
                politicalPowerDelta,
                territoryDelta));
      }
    }

    if (loadedTemplates.isEmpty()) {
      throw new IllegalStateException("The event template catalog must contain at least one row");
    }

    eventTypes.saveAll(
        categoriesByCode.entrySet().stream()
            .map(
                entry ->
                    new EventType(
                        entry.getKey(), entry.getValue(), entry.getValue(), null))
            .toList());
    templates.deleteAllInBatch();
    templates.saveAll(loadedTemplates);
  }

  private void validateTemplate(String text, int factionCount, int lineNumber) {
    if (text.isBlank() || text.length() > 2000 || (factionCount != 1 && factionCount != 2)) {
      throw invalidRow(lineNumber, "invalid event text or faction_count");
    }

    Set<String> placeholders = new HashSet<>();
    Matcher matcher = PLACEHOLDER.matcher(text);
    while (matcher.find()) {
      String placeholder = matcher.group(1);
      if (!placeholder.equals("faction_1") && !placeholder.equals("faction_2")) {
        throw invalidRow(lineNumber, "unsupported placeholder: {" + placeholder + "}");
      }
      placeholders.add(placeholder);
    }

    if (!placeholders.contains("faction_1")
        || (factionCount == 2 && !placeholders.contains("faction_2"))
        || (factionCount == 1 && placeholders.contains("faction_2"))) {
      throw invalidRow(lineNumber, "faction placeholders do not match faction_count");
    }
  }

  private int parseDelta(String value, int lineNumber, String column, int minimum, int maximum) {
    int delta = parseInteger(value, lineNumber, column);
    if (delta < minimum || delta > maximum) {
      throw invalidRow(lineNumber, column + " must be between " + minimum + " and " + maximum);
    }
    return delta;
  }

  private int parseInteger(String value, int lineNumber, String column) {
    try {
      return Integer.parseInt(value.strip());
    } catch (NumberFormatException exception) {
      throw invalidRow(lineNumber, column + " must be an integer");
    }
  }

  private IllegalStateException invalidRow(int lineNumber, String reason) {
    return new IllegalStateException(
        "Invalid event template catalog row at line " + lineNumber + ": " + reason);
  }
}
