package com.dashboard.service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.ContextRefreshedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import com.dashboard.dto.devices.PairingMessage;
import com.dashboard.dto.devices.PairingResultMessage;
import com.dashboard.entity.DevicePairingRequest;
import com.dashboard.entity.PairedDevice;
import com.dashboard.enums.PairingFailureReason;
import com.dashboard.enums.PairingStatus;
import com.dashboard.repository.DevicePairingRequestRepository;
import com.dashboard.repository.PairedDeviceRepository;
import com.dashboard.websocket.PairingSessionRegistry;

import lombok.RequiredArgsConstructor;

/**
 * Everything that happens after an admin confirmed a pairing code: pushing the
 * device token over the temporary WebSocket, waiting for the display's ACK and
 * handling every way the pairing can fail.
 *
 * <p>
 * Request status changes are atomic updates in the database; the public
 * methods are additionally {@code synchronized} so that the in-memory state
 * (sessions, ACK timers) and the messages sent to clients can't interleave.
 * This is fine because the backend runs as a single instance.
 * </p>
 */
@Service
@RequiredArgsConstructor
public class PairingLifecycleService {

    private static final Logger log = LoggerFactory.getLogger(PairingLifecycleService.class);

    public static final String PAIRING_TOPIC_PREFIX = "/topic/pairing/";
    public static final String ADMIN_QUEUE = "/queue/pairing";

    // lets the ABORT message reach the display before its connection is closed
    private static final Duration CLOSE_GRACE = Duration.ofSeconds(1);
    private static final Duration FINISHED_REQUEST_RETENTION = Duration.ofDays(1);
    private static final List<PairingStatus> ACTIVE_STATUSES = List.of(PairingStatus.PENDING,
            PairingStatus.DELIVERING);
    private static final List<PairingStatus> FINISHED_STATUSES = List.of(PairingStatus.PAIRED,
            PairingStatus.FAILED, PairingStatus.EXPIRED);

    private final DevicePairingRequestRepository requestRepository;
    private final PairedDeviceRepository deviceRepository;
    private final PairingSessionRegistry registry;
    private final SimpMessagingTemplate messagingTemplate;
    @Qualifier("pairingTaskScheduler")
    private final TaskScheduler scheduler;

    private final Map<String, ScheduledFuture<?>> ackTimers = new ConcurrentHashMap<>();

    @Value("${app.pairing-ack-timeout-seconds:10}")
    private long ackTimeoutSeconds;

    /**
     * Pushes the device token to the display waiting on the confirmed code and
     * starts the ACK deadline. Must be called after the confirm transaction has
     * committed.
     */
    public synchronized void deliverToken(String code) {
        // everything, including the lookup, is inside the try so that no error can leave the
        // request in DELIVERING without an ACK timer while the display keeps waiting
        try {
            DevicePairingRequest request = requestRepository.findByCode(code).orElse(null);
            if (request == null || request.getStatus() != PairingStatus.DELIVERING) {
                // already failed in the meantime, and fail() has told the display
                return;
            }
            if (registry.sessionIdFor(code).isEmpty()) {
                fail(code, PairingFailureReason.DISPLAY_DISCONNECTED);
                return;
            }
            String token = deviceRepository.findById(request.getDeviceUid()).map(PairedDevice::getToken)
                    .orElse(null);
            if (token == null) {
                fail(code, PairingFailureReason.DELIVERY_ERROR);
                return;
            }

            scheduleAckTimeout(code);
            messagingTemplate.convertAndSend(PAIRING_TOPIC_PREFIX + code, PairingMessage.deviceToken(token));
            log.debug("Device token sent for pairing request {}", request.getUid());
        } catch (RuntimeException e) {
            log.error("Failed to deliver device token", e);
            fail(code, PairingFailureReason.DELIVERY_ERROR);
        }
    }

    /** The display confirmed that it saved the device token. */
    public synchronized void acknowledge(String code, String sessionId) {
        boolean fromBoundSession = registry.sessionIdFor(code).filter(sessionId::equals).isPresent();
        // no ACK timer means the token hasn't been sent (or the attempt already ended)
        if (!fromBoundSession || !ackTimers.containsKey(code)) {
            log.debug("Ignoring unexpected pairing ACK");
            return;
        }
        if (requestRepository.transitionFrom(code, List.of(PairingStatus.DELIVERING), PairingStatus.PAIRED) == 0) {
            return;
        }

        cancelAckTimer(code);
        registry.unbindCode(code);
        registry.close(sessionId);

        requestRepository.findByCode(code)
                .ifPresent(request -> notifyAdmin(request, PairingResultMessage.paired(request.getDeviceUid())));
        log.info("Device paired");
    }

    @EventListener
    public synchronized void onSessionDisconnect(SessionDisconnectEvent event) {
        registry.unbindSession(event.getSessionId())
                .ifPresent(code -> fail(code, PairingFailureReason.DISPLAY_DISCONNECTED));
    }

    /**
     * Expires codes nobody confirmed, tells the waiting display to stop showing
     * them, and removes old finished requests. The expiry is also enforced when
     * confirming, so this only has to be timely, not exact.
     */
    @Scheduled(fixedDelay = 5000, scheduler = "pairingTaskScheduler")
    public void sweep() {
        LocalDateTime now = LocalDateTime.now();

        for (DevicePairingRequest request : requestRepository
                .findByStatusAndExpiresAtLessThanEqual(PairingStatus.PENDING, now)) {
            try {
                expire(request.getCode());
            } catch (RuntimeException e) {
                log.error("Failed to expire pairing request {}", request.getUid(), e);
            }
        }

        requestRepository.deleteByStatusInAndExpiresAtBefore(FINISHED_STATUSES,
                now.minus(FINISHED_REQUEST_RETENTION));
    }

    /**
     * A restart drops every WebSocket, so deliveries that were in flight can
     * never complete. Runs before the web server starts accepting requests.
     */
    @EventListener(ContextRefreshedEvent.class)
    public synchronized void failOrphanedDeliveries() {
        for (DevicePairingRequest request : requestRepository.findByStatus(PairingStatus.DELIVERING)) {
            fail(request.getCode(), PairingFailureReason.SERVER_RESTART);
        }
    }

    private synchronized void expire(String code) {
        if (requestRepository.transitionFrom(code, List.of(PairingStatus.PENDING), PairingStatus.EXPIRED) == 0) {
            return;
        }
        registry.unbindCode(code).ifPresent(sessionId -> abort(code, sessionId, PairingFailureReason.EXPIRED));
    }

    private synchronized void onAckTimeout(String code) {
        // gone if the ACK or another failure got there first
        if (ackTimers.remove(code) == null) {
            return;
        }
        fail(code, PairingFailureReason.ACK_TIMEOUT);
    }

    // callers must hold the lock
    private void fail(String code, PairingFailureReason reason) {
        if (requestRepository.transitionFrom(code, ACTIVE_STATUSES, PairingStatus.FAILED) == 0) {
            return;
        }

        cancelAckTimer(code);
        Optional<String> sessionId = registry.unbindCode(code);
        Optional<DevicePairingRequest> request = requestRepository.findByCode(code);

        // the device only counts as paired once the display ACKed
        request.map(DevicePairingRequest::getDeviceUid).ifPresent(deviceRepository::deleteById);
        sessionId.ifPresent(id -> abort(code, id, reason));
        request.ifPresent(r -> notifyAdmin(r, PairingResultMessage.failed(r.getDeviceUid(), reason)));
        log.warn("Pairing failed: {}", reason);
    }

    private void abort(String code, String sessionId, PairingFailureReason reason) {
        messagingTemplate.convertAndSend(PAIRING_TOPIC_PREFIX + code, PairingMessage.abort(reason));
        scheduler.schedule(() -> registry.close(sessionId), Instant.now().plus(CLOSE_GRACE));
    }

    private void notifyAdmin(DevicePairingRequest request, PairingResultMessage message) {
        if (request.getConfirmedByUid() != null) {
            messagingTemplate.convertAndSendToUser(request.getConfirmedByUid(), ADMIN_QUEUE, message);
        }
    }

    private void scheduleAckTimeout(String code) {
        ackTimers.put(code, scheduler.schedule(() -> onAckTimeout(code),
                Instant.now().plusSeconds(ackTimeoutSeconds)));
    }

    private void cancelAckTimer(String code) {
        ScheduledFuture<?> timer = ackTimers.remove(code);
        if (timer != null) {
            timer.cancel(false);
        }
    }
}
