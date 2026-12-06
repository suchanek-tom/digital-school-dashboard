package com.dashboard.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ScheduledFuture;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.messaging.MessageHeaders;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.socket.CloseStatus;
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

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PairingLifecycleServiceTest {

    private static final String CODE = "X7K9P2";
    private static final String TOPIC = "/topic/pairing/" + CODE;
    private static final String DEVICE_UID = "device-1";
    private static final String ADMIN_UID = "admin-1";
    private static final String SESSION = "session-1";

    @Mock
    DevicePairingRequestRepository requests;
    @Mock
    PairedDeviceRepository devices;
    @Mock
    SimpMessagingTemplate messaging;
    @Mock
    TaskScheduler scheduler;
    @Mock
    ScheduledFuture<Object> ackTimer;

    PairingSessionRegistry registry = new PairingSessionRegistry();
    PairingLifecycleService service;

    @BeforeEach
    void setUp() {
        service = new PairingLifecycleService(requests, devices, registry, messaging, scheduler);
        ReflectionTestUtils.setField(service, "ackTimeoutSeconds", 10L);

        DevicePairingRequest request = DevicePairingRequest.builder().code(CODE).status(PairingStatus.DELIVERING)
                .deviceUid(DEVICE_UID).confirmedByUid(ADMIN_UID).build();
        when(requests.findByCode(CODE)).thenReturn(Optional.of(request));
        when(devices.findById(DEVICE_UID))
                .thenReturn(Optional.of(PairedDevice.builder().uid(DEVICE_UID).token("jwt").build()));
        when(scheduler.schedule(any(Runnable.class), any(Instant.class))).thenAnswer(i -> ackTimer);
    }

    @Test
    void deliverTokenSendsTheTokenAndStartsTheAckTimer() {
        registry.bind(CODE, SESSION);

        service.deliverToken(CODE);

        ArgumentCaptor<PairingMessage> sent = ArgumentCaptor.forClass(PairingMessage.class);
        verify(messaging).convertAndSend(eq(TOPIC), sent.capture());
        assertEquals(PairingMessage.Type.DEVICE_TOKEN, sent.getValue().getType());
        assertEquals("jwt", sent.getValue().getDeviceToken());
        verify(scheduler).schedule(any(Runnable.class), any(Instant.class));
    }

    @Test
    void deliverTokenFailsWhenTheDisplayIsNotConnected() {
        failTransitionWins();

        service.deliverToken(CODE);

        verify(devices).deleteById(DEVICE_UID);
        verify(messaging, never()).convertAndSend(eq(TOPIC), any(PairingMessage.class));
        assertAdminNotified(PairingStatus.FAILED, PairingFailureReason.DISPLAY_DISCONNECTED);
    }

    @Test
    void deliverTokenFailsThePairingWhenTheLookupThrows() {
        registry.bind(CODE, SESSION);
        when(requests.findByCode(CODE)).thenThrow(new IllegalStateException("db down"))
                .thenReturn(Optional.of(DevicePairingRequest.builder().code(CODE)
                        .status(PairingStatus.DELIVERING).deviceUid(DEVICE_UID).confirmedByUid(ADMIN_UID).build()));
        failTransitionWins();

        service.deliverToken(CODE);

        ArgumentCaptor<PairingMessage> sent = ArgumentCaptor.forClass(PairingMessage.class);
        verify(messaging).convertAndSend(eq(TOPIC), sent.capture());
        assertEquals(PairingMessage.Type.ABORT, sent.getValue().getType());
        assertEquals(PairingFailureReason.DELIVERY_ERROR, sent.getValue().getReason());
        assertAdminNotified(PairingStatus.FAILED, PairingFailureReason.DELIVERY_ERROR);
    }

    @Test
    void ackFromTheDisplayPairsTheDevice() {
        registry.bind(CODE, SESSION);
        service.deliverToken(CODE);
        when(requests.transitionFrom(CODE, List.of(PairingStatus.DELIVERING), PairingStatus.PAIRED)).thenReturn(1);

        service.acknowledge(CODE, SESSION);

        verify(ackTimer).cancel(false);
        verify(devices, never()).deleteById(any());
        assertAdminNotified(PairingStatus.PAIRED, null);
        assertTrue(registry.sessionIdFor(CODE).isEmpty());
    }

    @Test
    void ackIsIgnoredBeforeTheTokenWasSentOrFromAnotherSession() {
        registry.bind(CODE, SESSION);
        service.acknowledge(CODE, SESSION);
        service.deliverToken(CODE);
        service.acknowledge(CODE, "other-session");

        verify(requests, never()).transitionFrom(any(), any(), eq(PairingStatus.PAIRED));
    }

    @Test
    void missingAckFailsThePairingAndAbortsTheDisplay() {
        registry.bind(CODE, SESSION);
        service.deliverToken(CODE);
        ArgumentCaptor<Runnable> timeout = ArgumentCaptor.forClass(Runnable.class);
        verify(scheduler).schedule(timeout.capture(), any(Instant.class));
        failTransitionWins();

        timeout.getValue().run();

        verify(devices).deleteById(DEVICE_UID);
        ArgumentCaptor<PairingMessage> sent = ArgumentCaptor.forClass(PairingMessage.class);
        verify(messaging, times(2)).convertAndSend(eq(TOPIC), sent.capture());
        PairingMessage abort = sent.getAllValues().get(1);
        assertEquals(PairingMessage.Type.ABORT, abort.getType());
        assertEquals(PairingFailureReason.ACK_TIMEOUT, abort.getReason());
        assertAdminNotified(PairingStatus.FAILED, PairingFailureReason.ACK_TIMEOUT);
    }

    @Test
    void displayDisconnectingFailsTheActivePairing() {
        registry.bind(CODE, SESSION);
        service.deliverToken(CODE);
        failTransitionWins();

        service.onSessionDisconnect(disconnectEvent(SESSION));

        verify(ackTimer).cancel(false);
        verify(devices).deleteById(DEVICE_UID);
        assertAdminNotified(PairingStatus.FAILED, PairingFailureReason.DISPLAY_DISCONNECTED);
    }

    @Test
    void unrelatedDisconnectDoesNothing() {
        registry.bind(CODE, SESSION);

        service.onSessionDisconnect(disconnectEvent("unrelated"));

        verify(requests, never()).transitionFrom(any(), any(), any());
    }

    private void failTransitionWins() {
        when(requests.transitionFrom(eq(CODE), any(), eq(PairingStatus.FAILED))).thenReturn(1);
    }

    private SessionDisconnectEvent disconnectEvent(String sessionId) {
        return new SessionDisconnectEvent(this,
                MessageBuilder.createMessage(new byte[0], new MessageHeaders(Map.of())), sessionId,
                CloseStatus.NORMAL);
    }

    private void assertAdminNotified(PairingStatus status, PairingFailureReason reason) {
        ArgumentCaptor<PairingResultMessage> result = ArgumentCaptor.forClass(PairingResultMessage.class);
        verify(messaging).convertAndSendToUser(eq(ADMIN_UID), eq("/queue/pairing"), result.capture());
        assertEquals(DEVICE_UID, result.getValue().getUid());
        assertEquals(status, result.getValue().getStatus());
        assertEquals(reason, result.getValue().getReason());
    }
}
