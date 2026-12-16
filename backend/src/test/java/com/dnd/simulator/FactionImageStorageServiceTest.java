package com.dnd.simulator;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dnd.simulator.entity.Faction;
import com.dnd.simulator.repository.FactionRepository;
import com.dnd.simulator.service.FactionImageStorageService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

class FactionImageStorageServiceTest {
  @TempDir Path temporaryDirectory;

  private FactionRepository factions;
  private FactionImageStorageService images;

  @BeforeEach
  void setUp() {
    factions = mock(FactionRepository.class);
    images = new FactionImageStorageService(temporaryDirectory.toString(), factions);
  }

  @Test
  void storesAnOptimizedWebpAndOnlyServesItToItsFactionOwner() throws Exception {
    byte[] content = webpContent();
    MockMultipartFile upload =
        new MockMultipartFile("image", "crest.webp", "image/webp", content);

    String imageUrl = images.store(upload);
    UUID imageId = UUID.fromString(imageUrl.substring(imageUrl.lastIndexOf('/') + 1));
    Path storedImage =
        temporaryDirectory.resolve("faction-images").resolve(imageId + ".webp");
    when(factions.findByImageUrlAndOwnerId(imageUrl, "user-1"))
        .thenReturn(Optional.of(mock(Faction.class)));

    assertTrue(Files.exists(storedImage));
    try (var input = images.getForOwner(imageId, "user-1").getInputStream()) {
      assertArrayEquals(content, input.readAllBytes());
    }
    verify(factions).findByImageUrlAndOwnerId(imageUrl, "user-1");

    when(factions.findByImageUrlAndOwnerId(imageUrl, "user-2")).thenReturn(Optional.empty());
    assertThrows(NoSuchElementException.class, () -> images.getForOwner(imageId, "user-2"));
  }

  @Test
  void rejectsNonWebpAndOversizedUploads() {
    assertThrows(
        IllegalArgumentException.class,
        () ->
            images.store(
                new MockMultipartFile("image", "crest.webp", "image/webp", new byte[] {1, 2, 3})));

    byte[] oversized = new byte[160_001];
    System.arraycopy(webpContent(), 0, oversized, 0, webpContent().length);
    assertThrows(
        IllegalArgumentException.class,
        () ->
            images.store(
                new MockMultipartFile("image", "crest.webp", "image/webp", oversized)));
  }

  @Test
  void deletesAnImageOnlyAfterItsLastFactionReferenceIsRemoved() throws Exception {
    String imageUrl =
        images.store(
            new MockMultipartFile("image", "crest.webp", "image/webp", webpContent()));
    UUID imageId = UUID.fromString(imageUrl.substring(imageUrl.lastIndexOf('/') + 1));
    Path storedImage =
        temporaryDirectory.resolve("faction-images").resolve(imageId + ".webp");
    when(factions.existsByImageUrl(imageUrl)).thenReturn(true, false);

    images.deleteAfterCommit(java.util.List.of(imageUrl));
    assertTrue(Files.exists(storedImage));

    images.deleteAfterCommit(java.util.List.of(imageUrl));
    assertFalse(Files.exists(storedImage));
  }

  private byte[] webpContent() {
    return new byte[] {
      'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P', 1, 2, 3, 4
    };
  }
}
