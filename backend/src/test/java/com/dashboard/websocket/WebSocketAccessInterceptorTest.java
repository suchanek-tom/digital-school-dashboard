package com.dashboard.websocket;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;

import com.dashboard.enums.PairingStatus;
import com.dashboard.repository.DevicePairingRequestRepository;

class WebSocketAccessInterceptorTest {

    DevicePairingRequestRepository requests = mock(DevicePairingRequestRepository.class);
    PairingSessionRegistry registry = new PairingSessionRegistry();
    WebSocketAccessInterceptor interceptor = new WebSocketAccessInterceptor(requests, registry);

    @BeforeEach
    void setUp() {
        when(requests.existsByCodeAndStatusAndExpiresAtAfter(eq("X7K9P2"), eq(PairingStatus.PENDING),
                any(LocalDateTime.class))).thenReturn(true);
    }

    @Test
    void anonymousDisplayCanWaitOnAValidCode() {
        interceptor.preSend(message(StompCommand.SUBSCRIBE, "/topic/pairing/X7K9P2", "s1", false), null);

        assertEquals("s1", registry.sessionIdFor("X7K9P2").orElseThrow());
    }

    @Test
    void unknownOrExpiredCodeIsRejectedAndNotBound() {
        assertThrows(MessagingException.class,
                () -> interceptor.preSend(message(StompCommand.SUBSCRIBE, "/topic/pairing/ZZZZZZ", "s1", false), null));

        assertTrue(registry.sessionIdFor("ZZZZZZ").isEmpty());
        // and the session is free to try another code
        interceptor.preSend(message(StompCommand.SUBSCRIBE, "/topic/pairing/X7K9P2", "s1", false), null);
    }

    @Test
    void aCodeAcceptsOnlyOneSessionAndASessionOnlyOneCode() {
        interceptor.preSend(message(StompCommand.SUBSCRIBE, "/topic/pairing/X7K9P2", "s1", false), null);

        assertThrows(MessagingException.class,
                () -> interceptor.preSend(message(StompCommand.SUBSCRIBE, "/topic/pairing/X7K9P2", "s2", false), null));
        assertEquals("s1", registry.sessionIdFor("X7K9P2").orElseThrow());
    }

    @Test
    void wildcardsAndMalformedPairingTopicsAreRejectedForEveryone() {
        for (String destination : new String[] { "/topic/**", "/topic/pairing/*", "/topic/pairing/**",
                "/topic/pairing/x7k9p2", "/topic/pairing/X7K9P2/extra", "/topic/pairing" }) {
            for (boolean authenticated : new boolean[] { false, true }) {
                assertThrows(MessagingException.class,
                        () -> interceptor.preSend(message(StompCommand.SUBSCRIBE, destination, "s1", authenticated),
                                null),
                        destination);
            }
        }
    }

    @Test
    void anonymousClientCannotSubscribeOrSendAnythingElse() {
        assertThrows(MessagingException.class,
                () -> interceptor.preSend(message(StompCommand.SUBSCRIBE, "/user/queue/pairing", "s1", false), null));
        assertThrows(MessagingException.class,
                () -> interceptor.preSend(message(StompCommand.SEND, "/app/anything", "s1", false), null));

        interceptor.preSend(message(StompCommand.SEND, "/app/pairing/X7K9P2/ack", "s1", false), null);
    }

    @Test
    void authenticatedUserCanSubscribeToItsOwnQueue() {
        interceptor.preSend(message(StompCommand.SUBSCRIBE, "/user/queue/pairing", "s1", true), null);
        interceptor.preSend(message(StompCommand.SEND, "/app/anything", "s1", true), null);
    }

    private Message<byte[]> message(StompCommand command, String destination, String sessionId,
            boolean authenticated) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
        accessor.setDestination(destination);
        accessor.setSessionId(sessionId);
        if (authenticated) {
            accessor.setUser(() -> "user-1");
        }
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }
}
