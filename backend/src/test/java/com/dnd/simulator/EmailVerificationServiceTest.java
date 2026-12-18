package com.dnd.simulator;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dnd.simulator.dto.EmailVerificationEmailRequested;
import com.dnd.simulator.entity.AppUser;
import com.dnd.simulator.entity.EmailVerificationToken;
import com.dnd.simulator.repository.AppUserRepository;
import com.dnd.simulator.repository.EmailVerificationTokenRepository;
import com.dnd.simulator.service.EmailVerificationService;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

class EmailVerificationServiceTest {
  @Test
  void createsHashedVerificationTokenAndPublishesEmailRequest() {
    AppUserRepository users = mock(AppUserRepository.class);
    EmailVerificationTokenRepository tokens = mock(EmailVerificationTokenRepository.class);
    ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
    AppUser user = mock(AppUser.class);
    when(user.isEmailVerified()).thenReturn(false);
    when(user.getId()).thenReturn("user-1");
    when(users.findByEmail("keeper@example.com")).thenReturn(Optional.of(user));
    when(tokens.findByUser_IdAndConsumedAtIsNull("user-1")).thenReturn(List.of());
    EmailVerificationService service =
        new EmailVerificationService(
            users, tokens, publisher, 86_400_000, "https://example.com/", "noreply@example.com");

    service.requestVerification(" KEEPER@Example.com ");

    var tokenCaptor = org.mockito.ArgumentCaptor.forClass(EmailVerificationToken.class);
    var emailCaptor =
        org.mockito.ArgumentCaptor.forClass(EmailVerificationEmailRequested.class);
    verify(tokens).save(tokenCaptor.capture());
    verify(publisher).publishEvent(emailCaptor.capture());
    String verificationUrl = emailCaptor.getValue().verificationUrl();
    Matcher matcher = Pattern.compile("token=([A-Za-z0-9_-]+)").matcher(verificationUrl);
    assertTrue(matcher.find());
    assertNotEquals(matcher.group(1), tokenCaptor.getValue().getTokenHash());
    assertTrue(tokenCaptor.getValue().getExpiresAt().isAfter(Instant.now()));
    assertTrue(verificationUrl.startsWith("https://example.com/verify-email#token="));
    assertFalse(user.isEmailVerified());
  }

  @Test
  void unknownOrAlreadyVerifiedAddressDoesNotCreateAToken() {
    AppUserRepository users = mock(AppUserRepository.class);
    EmailVerificationTokenRepository tokens = mock(EmailVerificationTokenRepository.class);
    ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
    when(users.findByEmail("unknown@example.com")).thenReturn(Optional.empty());
    EmailVerificationService service =
        new EmailVerificationService(
            users, tokens, publisher, 86_400_000, "http://localhost:5173", "noreply@localhost");

    service.requestVerification("unknown@example.com");

    verifyNoInteractions(tokens, publisher);
  }

  @Test
  void verificationActivatesAccountAndConsumesToken() {
    AppUserRepository users = mock(AppUserRepository.class);
    EmailVerificationTokenRepository tokens = mock(EmailVerificationTokenRepository.class);
    AppUser user = new AppUser("keeper@example.com", "password-hash", false);
    EmailVerificationToken token =
        new EmailVerificationToken(
            "token-hash", user, Instant.now(), Instant.now().plusSeconds(3600));
    when(tokens.findByTokenHashForUpdate(anyString())).thenReturn(Optional.of(token));
    EmailVerificationService service =
        new EmailVerificationService(
            users,
            tokens,
            mock(ApplicationEventPublisher.class),
            86_400_000,
            "http://localhost:5173",
            "noreply@localhost");

    service.verifyEmail("raw-token");

    assertTrue(user.isEmailVerified());
    assertTrue(token.getConsumedAt() != null);
    verify(users).save(user);
    verify(tokens).save(token);
  }

  @Test
  void rejectsExpiredVerificationTokenWithoutActivatingAccount() {
    AppUserRepository users = mock(AppUserRepository.class);
    EmailVerificationTokenRepository tokens = mock(EmailVerificationTokenRepository.class);
    AppUser user = new AppUser("keeper@example.com", "password-hash", false);
    EmailVerificationToken token =
        new EmailVerificationToken(
            "token-hash",
            user,
            Instant.now().minusSeconds(7200),
            Instant.now().minusSeconds(3600));
    when(tokens.findByTokenHashForUpdate(anyString())).thenReturn(Optional.of(token));
    EmailVerificationService service =
        new EmailVerificationService(
            users,
            tokens,
            mock(ApplicationEventPublisher.class),
            86_400_000,
            "http://localhost:5173",
            "noreply@localhost");

    assertThrows(
        IllegalArgumentException.class,
        () -> service.verifyEmail("raw-token"));

    assertFalse(user.isEmailVerified());
    verifyNoInteractions(users);
  }
}
