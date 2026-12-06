package com.dashboard.config;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;
import org.springframework.web.socket.handler.WebSocketHandlerDecorator;

import com.dashboard.websocket.PairingSessionRegistry;
import com.dashboard.websocket.WebSocketAccessInterceptor;
import com.dashboard.websocket.WebSocketAuthInterceptor;
import com.dashboard.websocket.WebSocketHandshakeInterceptor;

import lombok.RequiredArgsConstructor;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private static final long HEARTBEAT_MS = 10_000;

    private final WebSocketAuthInterceptor webSocketAuthInterceptor;
    private final WebSocketAccessInterceptor webSocketAccessInterceptor;
    private final PairingSessionRegistry pairingSessionRegistry;
    @Qualifier("pairingTaskScheduler")
    private final TaskScheduler pairingTaskScheduler;

    @Value("${application.cors.allowed-origins}")
    private String[] allowedOrigins;

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns(allowedOrigins)
                .withSockJS()
                .setInterceptors(new WebSocketHandshakeInterceptor());
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.setApplicationDestinationPrefixes("/app");
        // heartbeats let the server notice a display that vanished without closing the
        // connection
        registry.enableSimpleBroker("/topic", "/queue")
                .setHeartbeatValue(new long[] { HEARTBEAT_MS, HEARTBEAT_MS })
                .setTaskScheduler(pairingTaskScheduler);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(webSocketAuthInterceptor, webSocketAccessInterceptor);
    }

    // gives the server a handle to close connections, e.g. the temporary pairing
    // connection
    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        registration.addDecoratorFactory(handler -> new WebSocketHandlerDecorator(handler) {
            @Override
            public void afterConnectionEstablished(WebSocketSession session) throws Exception {
                pairingSessionRegistry.register(session);
                super.afterConnectionEstablished(session);
            }

            @Override
            public void afterConnectionClosed(WebSocketSession session, CloseStatus closeStatus) throws Exception {
                pairingSessionRegistry.forget(session.getId());
                super.afterConnectionClosed(session, closeStatus);
            }
        });
    }
}
