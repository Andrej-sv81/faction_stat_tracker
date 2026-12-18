package com.dnd.simulator;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dnd.simulator.entity.EventTemplate;
import com.dnd.simulator.entity.EventType;
import com.dnd.simulator.repository.EventTemplateRepository;
import com.dnd.simulator.repository.EventTypeRepository;
import com.dnd.simulator.service.EventTemplateCatalogInitializer;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.core.io.ClassPathResource;

class EventTemplateCatalogInitializerTest {
  @Test
  void loadsEveryCsvTemplateAndReplacesTheDatabaseCatalog() throws Exception {
    EventTemplateRepository templates = mock(EventTemplateRepository.class);
    EventTypeRepository eventTypes = mock(EventTypeRepository.class);
    List<String> categories =
        List.of(
            "Politics, Diplomacy & Leadership",
            "Warfare & Security",
            "Economy & Resources",
            "Knowledge, Magic & Exploration",
            "Environment & Society",
            "External & Monster Threats");
    List<EventTemplate> savedTemplates = new ArrayList<>();
    List<EventType> savedTypes = new ArrayList<>();
    when(templates.saveAll(any()))
        .thenAnswer(
            invocation -> {
              Iterable<EventTemplate> saved = invocation.getArgument(0);
              saved.forEach(savedTemplates::add);
              return savedTemplates;
            });
    when(eventTypes.saveAll(any()))
        .thenAnswer(
            invocation -> {
              Iterable<EventType> types = invocation.getArgument(0);
              types.forEach(savedTypes::add);
              return savedTypes;
            });

    new EventTemplateCatalogInitializer(templates, eventTypes)
        .run(new DefaultApplicationArguments());

    long expectedTemplateCount;
    try (BufferedReader reader =
        new BufferedReader(
            new InputStreamReader(
                new ClassPathResource("event_templates.csv").getInputStream(),
                StandardCharsets.UTF_8))) {
      expectedTemplateCount = reader.lines().skip(1).filter(line -> !line.isBlank()).count();
    }

    assertEquals(expectedTemplateCount, savedTemplates.size());
    assertEquals(categories.size(), savedTypes.size());
    for (String category : categories) {
      assertTrue(
          savedTypes.stream()
              .anyMatch(
                  type ->
                      type.getCode().equals(category.toUpperCase(Locale.ROOT))
                          && type.getName().equals(category)
                          && type.getDomain().equals(category)));
    }
    for (String category : categories) {
      assertTrue(
          savedTemplates.stream()
              .filter(template -> template.getCategory().equals(category))
              .anyMatch(template -> template.getFactionCount() == 1));
      assertTrue(
          savedTemplates.stream()
              .filter(template -> template.getCategory().equals(category))
              .anyMatch(template -> template.getFactionCount() == 2));
    }

    EventTemplate prototype =
        savedTemplates.stream()
            .filter(template -> template.getText().contains("bound-weapon spells"))
            .findFirst()
            .orElseThrow();
    assertTrue(prototype.getText().contains("{faction_1}"));
    assertEquals(9, prototype.getArcanePowerDelta());
    assertEquals(-3, prototype.getWealthDelta());
    verify(templates).deleteAllInBatch();
  }
}
