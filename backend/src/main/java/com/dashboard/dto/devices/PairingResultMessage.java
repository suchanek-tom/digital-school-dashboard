package com.dashboard.dto.devices;

import com.dashboard.enums.PairingFailureReason;
import com.dashboard.enums.PairingStatus;
import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.AllArgsConstructor;
import lombok.Getter;

/** Final pairing outcome pushed to the confirming admin on {@code /user/queue/pairing}. */
@Getter
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class PairingResultMessage {

    // same uid that the confirm endpoint returned
    private final String uid;

    // PAIRED or FAILED
    private final PairingStatus status;

    private final PairingFailureReason reason;

    public static PairingResultMessage paired(String uid) {
        return new PairingResultMessage(uid, PairingStatus.PAIRED, null);
    }

    public static PairingResultMessage failed(String uid, PairingFailureReason reason) {
        return new PairingResultMessage(uid, PairingStatus.FAILED, reason);
    }
}
