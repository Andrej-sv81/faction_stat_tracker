package com.dnd.simulator;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.dnd.simulator.dto.ApiDtos;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import java.util.List;
import org.junit.jupiter.api.Test;

class FactionAlignmentValidationTest {
  private static final List<String> DND_ALIGNMENTS =
      List.of(
          "Lawful Good",
          "Neutral Good",
          "Chaotic Good",
          "Lawful Neutral",
          "True Neutral",
          "Chaotic Neutral",
          "Lawful Evil",
          "Neutral Evil",
          "Chaotic Evil");

  @Test
  void acceptsEachDndAlignment() {
    try (ValidatorFactory factory = Validation.buildDefaultValidatorFactory()) {
      Validator validator = factory.getValidator();

      for (String alignment : DND_ALIGNMENTS) {
        assertFalse(validator.validate(factionRequest(alignment)).stream()
            .anyMatch(violation -> violation.getPropertyPath().toString().equals("alignment")));
      }
    }
  }

  @Test
  void rejectsNonDndAlignments() {
    try (ValidatorFactory factory = Validation.buildDefaultValidatorFactory()) {
      assertTrue(
          factory.getValidator().validate(factionRequest("Order")).stream()
              .anyMatch(
                  violation -> violation.getPropertyPath().toString().equals("alignment")));
    }
  }

  private ApiDtos.FactionRequest factionRequest(String alignment) {
    return new ApiDtos.FactionRequest(
        "Faction", alignment, 50, 50, 50, 50, 50, null, "Description", null);
  }
}
