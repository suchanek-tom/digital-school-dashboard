package com.dashboard.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.dashboard.dto.devices.PairConfirmRequest;
import com.dashboard.dto.devices.PairConfirmResponse;
import com.dashboard.dto.devices.PairInitResponse;
import com.dashboard.entity.User;
import com.dashboard.service.DevicePairingService;
import com.dashboard.service.PairingLifecycleService;
import com.dashboard.service.auth.AuthUtilService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/devices/pair")
@RequiredArgsConstructor
public class DevicePairingController {

    private static final Logger log = LoggerFactory.getLogger(DevicePairingController.class);

    private final DevicePairingService devicePairingService;
    private final PairingLifecycleService pairingLifecycleService;
    private final AuthUtilService authUtilService;

    @PostMapping("/init")
    public ResponseEntity<PairInitResponse> init() {
        log.debug("Device pairing init requested");
        PairInitResponse response = devicePairingService.initPairing();
        log.info("[{}] device pairing initialized", 200);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/confirm")
    public ResponseEntity<PairConfirmResponse> confirm(@Valid @RequestBody PairConfirmRequest request) {
        User admin = authUtilService.getAuthenticatedUser();
        PairConfirmResponse response = devicePairingService.confirmPairing(request, admin.getUid());
        // runs after the confirm transaction has committed
        pairingLifecycleService.deliverToken(request.getCode().toUpperCase());
        log.info("[{}] device pairing confirmed", HttpStatus.ACCEPTED.value());
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(response);
    }
}
