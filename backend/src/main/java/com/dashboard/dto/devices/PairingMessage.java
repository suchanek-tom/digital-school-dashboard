package com.dashboard.dto.devices;

import com.dashboard.enums.PairingFailureReason;
import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.AllArgsConstructor;
import lombok.Getter;

/** Message pushed to the display on {@code /topic/pairing/{code}}. */
@Getter
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class PairingMessage {

    public enum Type {
        DEVICE_TOKEN,
        ABORT
    }

    private final Type type;

    private final String deviceToken;

    private final PairingFailureReason reason;

    public static PairingMessage deviceToken(String deviceToken) {
        return new PairingMessage(Type.DEVICE_TOKEN, deviceToken, null);
    }

    public static PairingMessage abort(PairingFailureReason reason) {
        return new PairingMessage(Type.ABORT, null, reason);
    }
}
