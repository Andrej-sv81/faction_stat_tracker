package com.dnd.simulator.service;

import java.util.ArrayList;
import java.util.List;

final class CsvLineParser {
  private CsvLineParser() {}

  static List<String> parse(String line, String source, int lineNumber) {
    List<String> fields = new ArrayList<>();
    StringBuilder field = new StringBuilder();
    boolean quoted = false;
    boolean quoteClosed = false;

    for (int index = 0; index < line.length(); index++) {
      char current = line.charAt(index);
      if (quoted) {
        if (current == '"') {
          if (index + 1 < line.length() && line.charAt(index + 1) == '"') {
            field.append('"');
            index++;
          } else {
            quoted = false;
            quoteClosed = true;
          }
        } else {
          field.append(current);
        }
      } else if (current == ',' && !quoted) {
        fields.add(field.toString());
        field.setLength(0);
        quoteClosed = false;
      } else if (current == '"' && field.isEmpty() && !quoteClosed) {
        quoted = true;
      } else if (quoteClosed) {
        throw new IllegalStateException(
            "Unexpected content after a quoted value in " + source + " line " + lineNumber);
      } else {
        field.append(current);
      }
    }

    if (quoted) {
      throw new IllegalStateException("Unclosed quoted value in " + source + " line " + lineNumber);
    }
    fields.add(field.toString());
    return fields;
  }
}
