package com.dnd.simulator.service;

import com.dnd.simulator.entity.AppUser;
import com.dnd.simulator.entity.World;
import com.dnd.simulator.repository.AppUserRepository;
import com.dnd.simulator.repository.EmailVerificationTokenRepository;
import com.dnd.simulator.repository.PasswordResetTokenRepository;
import com.dnd.simulator.repository.RefreshTokenRepository;
import java.util.NoSuchElementException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {
  private final AppUserRepository users;
  private final WorldService worlds;
  private final RefreshTokenRepository refreshTokens;
  private final EmailVerificationTokenRepository verificationTokens;
  private final PasswordResetTokenRepository resetTokens;

  public AccountService(
      AppUserRepository users,
      WorldService worlds,
      RefreshTokenRepository refreshTokens,
      EmailVerificationTokenRepository verificationTokens,
      PasswordResetTokenRepository resetTokens) {
    this.users = users;
    this.worlds = worlds;
    this.refreshTokens = refreshTokens;
    this.verificationTokens = verificationTokens;
    this.resetTokens = resetTokens;
  }

  @Transactional
  public void deleteAccount(String userId) {
    AppUser user =
        users.findById(userId).orElseThrow(() -> new NoSuchElementException("Account not found"));

    for (World world : worlds.list(userId)) {
      worlds.delete(world.getId(), userId);
    }

    refreshTokens.deleteByUser_Id(userId);
    verificationTokens.deleteByUser_Id(userId);
    resetTokens.deleteByUser_Id(userId);
    users.delete(user);
  }
}
