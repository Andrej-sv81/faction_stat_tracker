package com.dnd.simulator.controller;

import com.dnd.simulator.dto.AuthDtos;
import com.dnd.simulator.exception.AuthenticationException;
import com.dnd.simulator.service.AuthService;
import com.dnd.simulator.service.AccountService;
import com.dnd.simulator.service.AuthenticationThrottleService;
import com.dnd.simulator.service.EmailVerificationService;
import com.dnd.simulator.service.PasswordResetService;
import com.dnd.simulator.service.WorldSimulationScheduler;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
  private static final String REFRESH_COOKIE = "refresh_token";
  private final AuthService service;
  private final AccountService accounts;
  private final PasswordResetService passwordResetService;
  private final EmailVerificationService emailVerificationService;
  private final boolean cookieSecure;
  private final String cookieSameSite;
  private final long refreshExpirationMs;
  private final AuthenticationThrottleService authenticationThrottle;
  private final WorldSimulationScheduler simulationScheduler;

  public AuthController(
      AuthService service,
      AccountService accounts,
      PasswordResetService passwordResetService,
      EmailVerificationService emailVerificationService,
      AuthenticationThrottleService authenticationThrottle,
      WorldSimulationScheduler simulationScheduler,
      @Value("${app.cookie-secure:false}") boolean cookieSecure,
      @Value("${app.cookie-same-site:Strict}") String cookieSameSite,
      @Value("${app.refresh-expiration-ms:1209600000}") long refreshExpirationMs) {
    this.service = service;
    this.accounts = accounts;
    this.passwordResetService = passwordResetService;
    this.emailVerificationService = emailVerificationService;
    this.authenticationThrottle = authenticationThrottle;
    this.simulationScheduler = simulationScheduler;
    this.cookieSecure = cookieSecure;
    this.cookieSameSite = cookieSameSite;
    this.refreshExpirationMs = refreshExpirationMs;
  }

  @PostMapping("/register")
  public ResponseEntity<Void> register(
      @Valid @RequestBody AuthDtos.Credentials credentials,
      HttpServletRequest request) {
    authenticationThrottle.checkRegistrationAttempt(
        request.getRemoteAddr());
    service.register(credentials);
    authenticationThrottle.resetRegistrationAttempt(
        request.getRemoteAddr());
    return ResponseEntity.accepted().build();
  }

  @PostMapping("/login")
  public ResponseEntity<AuthDtos.TokenPair> login(
      @Valid @RequestBody AuthDtos.Credentials credentials,
      HttpServletRequest request) {
    String clientAddress = request.getRemoteAddr();
    authenticationThrottle.checkLoginAttempt(
        clientAddress,
        credentials.email());
    AuthService.AuthResult result;
    try {
      result = service.login(credentials);
    } catch (AuthenticationException exception) {
      throw exception;
    }
    authenticationThrottle.resetLoginAttempt(
        clientAddress,
        credentials.email());
    return ResponseEntity.ok()
        .header(HttpHeaders.SET_COOKIE, refreshCookie(result.refreshToken()).toString())
        .body(result.tokens());
  }

  @GetMapping("/csrf")
  public AuthDtos.CsrfResponse csrf(CsrfToken csrfToken) {
    return new AuthDtos.CsrfResponse(
        csrfToken.getHeaderName(),
        csrfToken.getToken());
  }

  @PostMapping("/password-reset/request")
  public ResponseEntity<Void> requestPasswordReset(
      @Valid @RequestBody AuthDtos.PasswordResetRequest request,
      HttpServletRequest httpRequest) {
    authenticationThrottle.checkPasswordResetRequest(httpRequest.getRemoteAddr());
    passwordResetService.requestReset(request.email());
    return ResponseEntity.accepted().build();
  }

  @PostMapping("/email-verification/request")
  public ResponseEntity<Void> requestEmailVerification(
      @Valid @RequestBody AuthDtos.EmailVerificationRequest request,
      HttpServletRequest httpRequest) {
    authenticationThrottle.checkEmailVerificationRequest(httpRequest.getRemoteAddr());
    emailVerificationService.requestVerification(request.email());
    return ResponseEntity.accepted().build();
  }

  @PostMapping("/email-verification/confirm")
  public ResponseEntity<Void> confirmEmailVerification(
      @Valid @RequestBody AuthDtos.EmailVerificationConfirmation confirmation) {
    emailVerificationService.verifyEmail(confirmation.token());
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/password-reset/confirm")
  public ResponseEntity<Void> confirmPasswordReset(
      @Valid @RequestBody AuthDtos.PasswordResetConfirmation confirmation) {
    passwordResetService.resetPassword(
        confirmation.token(),
        confirmation.newPassword());
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/refresh")
  public ResponseEntity<AuthDtos.TokenPair> refresh(
      @CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken) {
    if (refreshToken == null || refreshToken.isBlank()) {
      throw new AuthenticationException("Refresh token is missing");
    }
    AuthService.AuthResult result = service.refresh(refreshToken);
    return ResponseEntity.ok()
        .header(HttpHeaders.SET_COOKIE, refreshCookie(result.refreshToken()).toString())
        .body(result.tokens());
  }

  @PostMapping("/logout")
  public ResponseEntity<Void> logout(
      @CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken) {
    String userId = service.logout(refreshToken);
    if (userId != null) {
      simulationScheduler.stopAllForOwner(userId);
    }
    return ResponseEntity.noContent()
        .header(HttpHeaders.SET_COOKIE, expiredRefreshCookie().toString())
        .build();
  }

  @DeleteMapping("/account")
  public ResponseEntity<Void> deleteAccount(Authentication authentication) {
    String userId = authentication.getName();
    simulationScheduler.stopAllForOwner(userId);
    accounts.deleteAccount(userId);
    return ResponseEntity.noContent()
        .header(HttpHeaders.SET_COOKIE, expiredRefreshCookie().toString())
        .build();
  }

  private ResponseCookie expiredRefreshCookie() {
    return ResponseCookie.from(REFRESH_COOKIE, "")
        .httpOnly(true)
        .secure(cookieSecure)
        .sameSite(cookieSameSite)
        .path("/api/auth")
        .maxAge(Duration.ZERO)
        .build();
  }

  private ResponseCookie refreshCookie(String refreshToken) {
    return ResponseCookie.from(REFRESH_COOKIE, refreshToken)
        .httpOnly(true)
        .secure(cookieSecure)
        .sameSite(cookieSameSite)
        .path("/api/auth")
        .maxAge(Duration.ofMillis(refreshExpirationMs))
        .build();
  }
}
