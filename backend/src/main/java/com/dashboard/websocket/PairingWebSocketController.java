package com.dashboard.websocket;

import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.stereotype.Controller;

import com.dashboard.service.PairingLifecycleService;

import lombok.RequiredArgsConstructor;

@Controller
@RequiredArgsConstructor
public class PairingWebSocketController {

    private final PairingLifecycleService pairingLifecycleService;

    /** Sent by the display after it saved the device token. */
    @MessageMapping("/pairing/{code}/ack")
    public void acknowledge(@DestinationVariable String code,
            @Header(SimpMessageHeaderAccessor.SESSION_ID_HEADER) String sessionId) {
        pairingLifecycleService.acknowledge(code, sessionId);
    }
}
