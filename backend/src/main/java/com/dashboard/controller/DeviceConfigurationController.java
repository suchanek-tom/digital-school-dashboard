package com.dashboard.controller;

import java.security.Principal;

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

    private final DeviceConfigurationService configurations;

    @PatchMapping("/{uid}")
    public DeviceConfigurationResponse update(@PathVariable String uid, @RequestBody UpdateDeviceRequest request) {
        return configurations.update(uid, request);
    }

    @GetMapping("/{uid}")
    public DeviceConfigurationResponse get(@PathVariable String uid) {
        return configurations.get(uid);
    }

    @GetMapping("/me/configuration")
    public DeviceConfigurationResponse getOwnConfiguration(Principal principal) {
        return configurations.get(principal.getName());
    }
}
