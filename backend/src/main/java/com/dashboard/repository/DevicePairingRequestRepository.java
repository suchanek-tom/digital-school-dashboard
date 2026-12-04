package com.dashboard.repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.dashboard.entity.DevicePairingRequest;
import com.dashboard.enums.PairingStatus;

@Repository
public interface DevicePairingRequestRepository extends JpaRepository<DevicePairingRequest, String> {

    boolean existsByCode(String code);

    Optional<DevicePairingRequest> findByCode(String code);

    Optional<DevicePairingRequest> findByDeviceUid(String deviceUid);

    boolean existsByCodeAndStatusAndExpiresAtAfter(String code, PairingStatus status, LocalDateTime now);

    List<DevicePairingRequest> findByStatus(PairingStatus status);

    List<DevicePairingRequest> findByStatusAndExpiresAtLessThanEqual(PairingStatus status, LocalDateTime now);

    // atomic transition, returns 1 only for the single caller that wins
    @Modifying(clearAutomatically = true)
    @Query("update DevicePairingRequest r set r.status = :to "
            + "where r.code = :code and r.status = :from and r.expiresAt > :now")
    int transitionStatus(@Param("code") String code, @Param("from") PairingStatus from,
            @Param("to") PairingStatus to, @Param("now") LocalDateTime now);

    // same atomic transition as above, but without the expiry condition
    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("update DevicePairingRequest r set r.status = :to where r.code = :code and r.status in :from")
    int transitionFrom(@Param("code") String code, @Param("from") Collection<PairingStatus> from,
            @Param("to") PairingStatus to);

    @Transactional
    @Modifying
    @Query("delete from DevicePairingRequest r where r.status in :statuses and r.expiresAt < :before")
    int deleteByStatusInAndExpiresAtBefore(@Param("statuses") Collection<PairingStatus> statuses,
            @Param("before") LocalDateTime before);
}
