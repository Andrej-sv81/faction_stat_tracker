package com.dnd.simulator.service;

import com.dnd.simulator.dto.EmailVerificationEmailRequested;
import com.dnd.simulator.entity.AppUser;
import com.dnd.simulator.entity.EmailVerificationToken;
import com.dnd.simulator.repository.AppUserRepository;
import com.dnd.simulator.repository.EmailVerificationTokenRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EmailVerificationService {
  private final AppUserRepository users;
  private final EmailVerificationTokenRepository tokens;
  private final ApplicationEventPublisher eventPublisher;
  private final SecureRandom secureRandom = new SecureRandom();
  private final long tokenExpirationMs;
  private final String frontendUrl;
  private final String fromAddress;

  public EmailVerificationService(
      AppUserRepository users,
      EmailVerificationTokenRepository tokens,
      ApplicationEventPublisher eventPublisher,
      @Value("${app.email-verification.expiration-ms:86400000}") long tokenExpirationMs,
      @Value("${app.email-verification.frontend-url:http://localhost:5173}") String frontendUrl,
      @Value("${app.password-reset.from:noreply@localhost}") String fromAddress) {
    this.users = users;
    this.tokens = tokens;
    this.eventPublisher = eventPublisher;
    this.tokenExpirationMs = tokenExpirationMs;
    this.frontendUrl = frontendUrl;
    this.fromAddress = fromAddress;
  }

  @Transactional
  public void requestVerification(String email) {
    String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
    users
        .findByEmail(normalizedEmail)
        .filter(user -> !user.isEmailVerified())
        .ifPresent(this::sendVerification);
  }

  @Transactional
  public void sendVerification(AppUser user) {
    if (user.isEmailVerified()) {
      return;
    }

    Instant now = Instant.now();
    tokens
        .findByUser_IdAndConsumedAtIsNull(user.getId())
        .forEach(token -> token.consume(now));

    String rawToken = generateToken();
    tokens.save(
        new EmailVerificationToken(
            hash(rawToken), user, now, now.plusMillis(tokenExpirationMs)));
    eventPublisher.publishEvent(
        new EmailVerificationEmailRequested(
            user.getId(),
            user.getEmail(),
            verificationUrl(rawToken),
            Math.max(1, Duration.ofMillis(tokenExpirationMs).toMinutes()),
            fromAddress));
  }

  @Transactional
  public void verifyEmail(String rawToken) {
    EmailVerificationToken token =
        tokens
            .findByTokenHashForUpdate(hash(rawToken))
            .orElseThrow(() -> new IllegalArgumentException("Invalid or expired verification link"));
    Instant now = Instant.now();
    if (!token.isActive(now)) {
      throw new IllegalArgumentException("Invalid or expired verification link");
    }

    AppUser user = token.getUser();
    user.verifyEmail();
    users.save(user);
    token.consume(now);
    tokens.save(token);
  }

  private String generateToken() {
    byte[] tokenBytes = new byte[32];
    secureRandom.nextBytes(tokenBytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
  }

  private String verificationUrl(String rawToken) {
    String baseUrl =
        frontendUrl.endsWith("/")
            ? frontendUrl.substring(0, frontendUrl.length() - 1)
            : frontendUrl;
    return baseUrl + "/verify-email#token=" + rawToken;
  }

  private String hash(String rawToken) {
    try {
      byte[] digest =
          MessageDigest.getInstance("SHA-256")
              .digest(rawToken.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest);
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is unavailable", exception);
    }
  }
}
