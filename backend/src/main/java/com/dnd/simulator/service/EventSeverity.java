package com.dnd.simulator.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class EventSeverity {
  private static final double HALF_SEVERITY = 0.5;

  private EventSeverity() {}

  public static void validate(double severity) {
    boolean allowedWholeNumber =
        Double.isFinite(severity)
            && severity >= 1
            && severity <= 5
            && severity == Math.rint(severity);
    if (!allowedWholeNumber && severity != HALF_SEVERITY) {
      throw new IllegalArgumentException(
          "Event severity must be 0.5 or a whole number from 1 to 5");
    }
  }

  public static int scaleDelta(int delta, double severity) {
    return BigDecimal.valueOf(delta)
        .multiply(BigDecimal.valueOf(severity))
        .setScale(0, RoundingMode.HALF_UP)
        .intValueExact();
  }
}
