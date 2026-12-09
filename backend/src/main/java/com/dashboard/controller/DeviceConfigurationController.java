package com.dashboard.controller;

import java.security.Principal;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.dashboard.dto.devices.DeviceConfigurationResponse;
import com.dashboard.dto.devices.UpdateDeviceRequest;
import com.dashboard.service.DeviceConfigurationService;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/devices")
@RequiredArgsConstructor
public class DeviceConfigurationController {

    private static final Logger log = LoggerFactory.getLogger(DeviceConfigurationController.class);

    private final DeviceConfigurationService deviceConfigurationService;

    @GetMapping
    public List<DeviceConfigurationResponse> getAllPairedDevices() {
        List<DeviceConfigurationResponse> response = deviceConfigurationService.getAllPairedDevices();
        log.info("[{}] device configurations returned", 200);
        return response;
    }

    @GetMapping("/{uid}")
    public DeviceConfigurationResponse getDeviceByUid(@PathVariable String uid) {
        DeviceConfigurationResponse response = deviceConfigurationService.getDeviceByUid(uid);
        log.info("[{}] device configuration returned", 200);
        return response;
    }

    @PatchMapping("/{uid}")
    public DeviceConfigurationResponse update(@PathVariable String uid, @RequestBody UpdateDeviceRequest request) {
        DeviceConfigurationResponse response = deviceConfigurationService.update(uid, request);
        log.info("[{}] device configuration updated", 200);
        return response;
    }

    @GetMapping("/me/configuration")
    public DeviceConfigurationResponse getOwnConfiguration(Principal principal) {
        DeviceConfigurationResponse response = deviceConfigurationService.get(principal.getName());
        log.info("[{}] device configuration retrieved", 200);
        return response;
    }
}
