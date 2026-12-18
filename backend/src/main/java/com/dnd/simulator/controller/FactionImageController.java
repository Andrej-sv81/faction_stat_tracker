package com.dnd.simulator.controller;

import com.dnd.simulator.service.FactionImageStorageService;
import java.time.Duration;
import java.util.UUID;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/faction-images")
public class FactionImageController {
  private final FactionImageStorageService images;

  public FactionImageController(FactionImageStorageService images) {
    this.images = images;
  }

  @GetMapping("/{imageId}")
  public ResponseEntity<Resource> get(
      @PathVariable UUID imageId, Authentication authentication) {
    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType("image/webp"))
        .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate())
        .body(images.getForOwner(imageId, authentication.getName()));
  }
}
