package com.dnd.simulator;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dnd.simulator.dto.AuthDtos;
import com.dnd.simulator.entity.AppUser;
import com.dnd.simulator.exception.DuplicateResourceException;
import com.dnd.simulator.repository.AppUserRepository;
import com.dnd.simulator.security.JwtService;
import com.dnd.simulator.service.AuthService;
import com.dnd.simulator.service.EmailVerificationService;
import com.dnd.simulator.service.RefreshTokenService;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthServiceTest {
  @Test
  void rejectsExistingNormalizedEmail() {
    AppUserRepository users = mock(AppUserRepository.class);
    PasswordEncoder encoder = mock(PasswordEncoder.class);
    JwtService jwt = mock(JwtService.class);
    RefreshTokenService refreshTokens = mock(RefreshTokenService.class);
    EmailVerificationService emailVerification = mock(EmailVerificationService.class);
    AuthService authService =
        new AuthService(users, encoder, jwt, refreshTokens, emailVerification);

    when(users.findByEmail("keeper@example.com"))
        .thenReturn(Optional.of(mock(com.dnd.simulator.entity.AppUser.class)));

    assertThrows(
        DuplicateResourceException.class,
        () ->
            authService.register(
                new AuthDtos.Credentials(
                    "  KEEPER@Example.com  ",
                    "password123")));

    verify(users).findByEmail("keeper@example.com");
    verifyNoInteractions(emailVerification);
  }

  @Test
  void translatesDatabaseDuplicateRaceToConflict() {
    AppUserRepository users = mock(AppUserRepository.class);
    PasswordEncoder encoder = mock(PasswordEncoder.class);
    JwtService jwt = mock(JwtService.class);
    RefreshTokenService refreshTokens = mock(RefreshTokenService.class);
    EmailVerificationService emailVerification = mock(EmailVerificationService.class);
    AuthService authService =
        new AuthService(users, encoder, jwt, refreshTokens, emailVerification);

    when(users.findByEmail("race@example.com"))
        .thenReturn(Optional.empty());
    when(encoder.encode("password123"))
        .thenReturn("encoded-password");
    when(users.save(org.mockito.ArgumentMatchers.any()))
        .thenThrow(new DataIntegrityViolationException("duplicate email"));

    assertThrows(
        DuplicateResourceException.class,
        () ->
            authService.register(
                new AuthDtos.Credentials(
                    " RACE@EXAMPLE.COM ",
                    "password123")));
  }

  @Test
  void registrationCreatesAnUnverifiedAccountAndSendsVerification() {
    AppUserRepository users = mock(AppUserRepository.class);
    PasswordEncoder encoder = mock(PasswordEncoder.class);
    EmailVerificationService emailVerification = mock(EmailVerificationService.class);
    AuthService authService =
        new AuthService(
            users,
            encoder,
            mock(JwtService.class),
            mock(RefreshTokenService.class),
            emailVerification);
    when(users.findByEmail("keeper@example.com")).thenReturn(Optional.empty());
    when(encoder.encode("password123")).thenReturn("encoded-password");
    when(users.save(org.mockito.ArgumentMatchers.any()))
        .thenAnswer(invocation -> invocation.getArgument(0));

    authService.register(new AuthDtos.Credentials("Keeper@example.com", "password123"));

    var userCaptor = org.mockito.ArgumentCaptor.forClass(AppUser.class);
    verify(users).save(userCaptor.capture());
    assertFalse(userCaptor.getValue().isEmailVerified());
    verify(emailVerification).sendVerification(userCaptor.getValue());
  }

  @Test
  void unverifiedAccountCannotReceiveAnAccessToken() {
    AppUserRepository users = mock(AppUserRepository.class);
    PasswordEncoder encoder = mock(PasswordEncoder.class);
    JwtService jwt = mock(JwtService.class);
    RefreshTokenService refreshTokens = mock(RefreshTokenService.class);
    AuthService authService =
        new AuthService(
            users,
            encoder,
            jwt,
            refreshTokens,
            mock(EmailVerificationService.class));
    AppUser user = mock(AppUser.class);
    when(users.findByEmail("keeper@example.com")).thenReturn(Optional.of(user));
    when(user.getPasswordHash()).thenReturn("encoded-password");
    when(encoder.matches("password123", "encoded-password")).thenReturn(true);
    when(user.isEmailVerified()).thenReturn(false);

    assertThrows(
        com.dnd.simulator.exception.UnverifiedAccountException.class,
        () ->
            authService.login(
                new AuthDtos.Credentials("keeper@example.com", "password123")));

    verifyNoInteractions(jwt, refreshTokens);
  }
}
