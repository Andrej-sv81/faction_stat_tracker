package com.dnd.simulator.dto;

import jakarta.validation.constraints.*;

public final class AuthDtos {
  public record Credentials(
      @Email @NotBlank String email, @Size(min = 8, max = 100) String password) {}

  public record Token(String token, String email) {}

  public record TokenPair(String accessToken, String tokenType, long expiresIn, String email) {}

  public record CsrfResponse(String headerName, String token) {}

  public record PasswordResetRequest(@Email @NotBlank String email) {}

  public record PasswordResetConfirmation(
      @NotBlank String token,
      @NotBlank @Size(min = 8, max = 100) String newPassword) {}

  public record EmailVerificationRequest(@Email @NotBlank String email) {}

  public record EmailVerificationConfirmation(
      @NotBlank @Size(max = 128) String token) {}
}
