package com.dnd.simulator.service;

import com.dnd.simulator.entity.Faction;
import com.dnd.simulator.repository.FactionRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Service
public class FactionImageStorageService {
  private static final Logger logger =
      LoggerFactory.getLogger(FactionImageStorageService.class);
  private static final String IMAGE_URL_PREFIX = "/api/faction-images/";
  private static final long MAX_IMAGE_BYTES = 160_000;

  private final Path imageDirectory;
  private final FactionRepository factions;

  public FactionImageStorageService(
      @Value("${app.uploads-directory:./uploads}") String uploadsDirectory,
      FactionRepository factions) {
    this.imageDirectory =
        Path.of(uploadsDirectory).toAbsolutePath().normalize().resolve("faction-images");
    this.factions = factions;
  }

  public String store(MultipartFile image) {
    if (image == null || image.isEmpty()) {
      throw new IllegalArgumentException("Choose an image to upload.");
    }
    if (image.getSize() > MAX_IMAGE_BYTES) {
      throw new IllegalArgumentException("The optimized image must be 160 KB or smaller.");
    }

    byte[] content;
    try {
      content = image.getBytes();
    } catch (IOException exception) {
      throw new IllegalArgumentException("Could not read the uploaded image.", exception);
    }
    if (!isWebp(content)) {
      throw new IllegalArgumentException("Only optimized WebP faction images are accepted.");
    }

    UUID imageId = UUID.randomUUID();
    Path imagePath = pathFor(imageId);
    try {
      Files.createDirectories(imageDirectory);
      Files.write(imagePath, content, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
    } catch (IOException exception) {
      throw new IllegalStateException("Could not save the faction image.", exception);
    }

    String imageUrl = IMAGE_URL_PREFIX + imageId;
    removeOnRollback(imageUrl);
    return imageUrl;
  }

  public Resource getForOwner(UUID imageId, String ownerId) {
    String imageUrl = IMAGE_URL_PREFIX + imageId;
    factions
        .findByImageUrlAndOwnerId(imageUrl, ownerId)
        .orElseThrow(() -> new NoSuchElementException("Faction image not found"));
    Path imagePath = pathFor(imageId);
    if (!Files.isRegularFile(imagePath)) {
      throw new NoSuchElementException("Faction image not found");
    }
    return new FileSystemResource(imagePath);
  }

  public void deleteAfterCommit(List<String> imageUrls) {
    List<UUID> imageIds =
        imageUrls.stream().map(this::imageIdFromUrl).filter(id -> id != null).toList();
    if (imageIds.isEmpty()) return;

    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCommit() {
              imageIds.forEach(FactionImageStorageService.this::deleteFile);
            }
          });
    } else {
      imageIds.forEach(this::deleteFile);
    }
  }

  private void removeOnRollback(String imageUrl) {
    UUID imageId = imageIdFromUrl(imageUrl);
    if (imageId == null || !TransactionSynchronizationManager.isSynchronizationActive()) return;

    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCompletion(int status) {
            if (status != STATUS_COMMITTED) {
              deleteFile(imageId);
            }
          }
        });
  }

  private UUID imageIdFromUrl(String imageUrl) {
    if (imageUrl == null || !imageUrl.startsWith(IMAGE_URL_PREFIX)) return null;
    try {
      return UUID.fromString(imageUrl.substring(IMAGE_URL_PREFIX.length()));
    } catch (IllegalArgumentException exception) {
      return null;
    }
  }

  private Path pathFor(UUID imageId) {
    return imageDirectory.resolve(imageId + ".webp").normalize();
  }

  private boolean isWebp(byte[] content) {
    return content.length >= 12
        && content[0] == 'R'
        && content[1] == 'I'
        && content[2] == 'F'
        && content[3] == 'F'
        && content[8] == 'W'
        && content[9] == 'E'
        && content[10] == 'B'
        && content[11] == 'P';
  }

  private void deleteFile(UUID imageId) {
    String imageUrl = IMAGE_URL_PREFIX + imageId;
    try {
      if (factions.existsByImageUrl(imageUrl)) return;
    } catch (RuntimeException exception) {
      logger.error("Could not verify faction image references for {}", imageId, exception);
      return;
    }
    try {
      Files.deleteIfExists(pathFor(imageId));
    } catch (IOException exception) {
      logger.error("Could not delete faction image {}", imageId, exception);
    }
  }
}
