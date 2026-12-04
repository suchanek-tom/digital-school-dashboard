package com.dashboard.websocket;

import java.time.LocalDateTime;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;

import com.dashboard.enums.PairingStatus;
import com.dashboard.repository.DevicePairingRequestRepository;

import lombok.RequiredArgsConstructor;

/**
 * Decides what a STOMP client may subscribe to and send.
 *
 * <p>
 * A display that is not paired yet has no JWT, so it connects anonymously. An
 * anonymous client may only wait on exactly one valid pairing code and send
 * the ACK for it; everything else requires an authenticated user. Because the
 * pairing topic carries the device token, wildcard subscriptions are rejected
 * for everyone and each code accepts a single subscriber.
 * </p>
 *
 * <p>
 * Runs after {@link WebSocketAuthInterceptor}, which sets the user on CONNECT.
 * </p>
 */
@Component
@RequiredArgsConstructor
public class WebSocketAccessInterceptor implements ChannelInterceptor {

    private static final String PAIRING_TOPIC_PREFIX = "/topic/pairing";
    private static final Pattern PAIRING_TOPIC = Pattern.compile("^/topic/pairing/([A-Z0-9]{6})$");
    private static final Pattern PAIRING_ACK = Pattern.compile("^/app/pairing/[A-Z0-9]{6}/ack$");

    private final AntPathMatcher pathMatcher = new AntPathMatcher();

    private final DevicePairingRequestRepository requestRepository;
    private final PairingSessionRegistry registry;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null) {
            return message;
        }

        boolean anonymous = accessor.getUser() == null;

        if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            authorizeSubscribe(accessor, anonymous);
        } else if (StompCommand.SEND.equals(accessor.getCommand())) {
            authorizeSend(accessor, anonymous);
        }

        return message;
    }

    private void authorizeSubscribe(StompHeaderAccessor accessor, boolean anonymous) {
        String destination = accessor.getDestination();
        if (destination == null || pathMatcher.isPattern(destination)) {
            throw new MessagingException("Invalid subscription destination");
        }

        if (destination.startsWith(PAIRING_TOPIC_PREFIX)) {
            Matcher matcher = PAIRING_TOPIC.matcher(destination);
            if (!matcher.matches()) {
                throw new MessagingException("Invalid subscription destination");
            }
            bindDisplay(matcher.group(1), accessor.getSessionId());
        } else if (anonymous) {
            throw new MessagingException("Authentication required");
        }
    }

    private void authorizeSend(StompHeaderAccessor accessor, boolean anonymous) {
        String destination = accessor.getDestination();
        if (anonymous && (destination == null || !PAIRING_ACK.matcher(destination).matches())) {
            throw new MessagingException("Authentication required");
        }
    }

    private void bindDisplay(String code, String sessionId) {
        if (!registry.bind(code, sessionId)) {
            throw new MessagingException("Pairing code is already in use");
        }

        // checked after binding so a request that expires or gets confirmed in
        // between is always noticed by whoever changes its status
        boolean valid = requestRepository.existsByCodeAndStatusAndExpiresAtAfter(code, PairingStatus.PENDING,
                LocalDateTime.now());
        if (!valid) {
            registry.unbindSession(sessionId);
            throw new MessagingException("Invalid or expired pairing code");
        }
    }
}
