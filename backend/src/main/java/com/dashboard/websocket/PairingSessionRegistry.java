package com.dashboard.websocket;

import java.io.IOException;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketSession;

/**
 * In-memory bookkeeping for the temporary pairing connections: which WebSocket
 * session is waiting on which pairing code. Only valid for a single backend
 * instance.
 */
@Component
public class PairingSessionRegistry {

    private static final Logger log = LoggerFactory.getLogger(PairingSessionRegistry.class);

    private final Map<String, WebSocketSession> sessions = new ConcurrentHashMap<>();
    private final Map<String, String> sessionIdByCode = new ConcurrentHashMap<>();
    private final Map<String, String> codeBySessionId = new ConcurrentHashMap<>();

    public void register(WebSocketSession session) {
        sessions.put(session.getId(), session);
    }

    public void forget(String sessionId) {
        sessions.remove(sessionId);
    }

    /**
     * Binds a session to a code. A code can have only one session and a session
     * only one code.
     *
     * @return false if the code or the session is already bound
     */
    public synchronized boolean bind(String code, String sessionId) {
        if (sessionIdByCode.containsKey(code) || codeBySessionId.containsKey(sessionId)) {
            return false;
        }
        sessionIdByCode.put(code, sessionId);
        codeBySessionId.put(sessionId, code);
        return true;
    }

    public synchronized Optional<String> unbindSession(String sessionId) {
        String code = codeBySessionId.remove(sessionId);
        if (code != null) {
            sessionIdByCode.remove(code);
        }
        return Optional.ofNullable(code);
    }

    public synchronized Optional<String> unbindCode(String code) {
        String sessionId = sessionIdByCode.remove(code);
        if (sessionId != null) {
            codeBySessionId.remove(sessionId);
        }
        return Optional.ofNullable(sessionId);
    }

    public Optional<String> sessionIdFor(String code) {
        return Optional.ofNullable(sessionIdByCode.get(code));
    }

    public void close(String sessionId) {
        WebSocketSession session = sessions.get(sessionId);
        if (session == null || !session.isOpen()) {
            return;
        }
        try {
            session.close(CloseStatus.NORMAL);
        } catch (IOException e) {
            log.warn("Failed to close WebSocket session {}: {}", sessionId, e.getMessage());
        }
    }
}
