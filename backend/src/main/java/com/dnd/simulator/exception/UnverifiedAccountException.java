package com.dnd.simulator.exception;

public class UnverifiedAccountException extends AuthenticationException {
  public UnverifiedAccountException(String message) {
    super(message);
  }
}
