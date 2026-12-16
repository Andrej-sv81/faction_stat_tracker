package com.dnd.simulator;

import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dnd.simulator.entity.AppUser;
import com.dnd.simulator.entity.World;
import com.dnd.simulator.repository.AppUserRepository;
import com.dnd.simulator.repository.EmailVerificationTokenRepository;
import com.dnd.simulator.repository.PasswordResetTokenRepository;
import com.dnd.simulator.repository.RefreshTokenRepository;
import com.dnd.simulator.service.AccountService;
import com.dnd.simulator.service.WorldService;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

class AccountServiceTest {
  @Test
  void deletesOwnedWorldsAndAccountAuthenticationDataBeforeUser() {
    AppUserRepository users = mock(AppUserRepository.class);
    WorldService worlds = mock(WorldService.class);
    RefreshTokenRepository refreshTokens = mock(RefreshTokenRepository.class);
    EmailVerificationTokenRepository verificationTokens =
        mock(EmailVerificationTokenRepository.class);
    PasswordResetTokenRepository resetTokens = mock(PasswordResetTokenRepository.class);
    AccountService service =
        new AccountService(users, worlds, refreshTokens, verificationTokens, resetTokens);
    AppUser user = new AppUser("keeper@example.test", "password-hash");
    World world = mock(World.class);

    when(users.findById("user-1")).thenReturn(Optional.of(user));
    when(worlds.list("user-1")).thenReturn(List.of(world));
    when(world.getId()).thenReturn("world-1");

    service.deleteAccount("user-1");

    InOrder deletionOrder =
        inOrder(worlds, refreshTokens, verificationTokens, resetTokens, users);
    deletionOrder.verify(worlds).delete(world.getId(), "user-1");
    deletionOrder.verify(refreshTokens).deleteByUser_Id("user-1");
    deletionOrder.verify(verificationTokens).deleteByUser_Id("user-1");
    deletionOrder.verify(resetTokens).deleteByUser_Id("user-1");
    deletionOrder.verify(users).delete(user);
  }
}
