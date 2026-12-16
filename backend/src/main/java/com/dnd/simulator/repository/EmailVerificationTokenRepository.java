package com.dnd.simulator.repository;

import com.dnd.simulator.entity.EmailVerificationToken;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EmailVerificationTokenRepository
    extends JpaRepository<EmailVerificationToken, String> {
  List<EmailVerificationToken> findByUser_IdAndConsumedAtIsNull(String userId);

  void deleteByUser_Id(String userId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      "select token from EmailVerificationToken token "
          + "where token.tokenHash = :tokenHash")
  Optional<EmailVerificationToken> findByTokenHashForUpdate(
      @Param("tokenHash") String tokenHash);
}
