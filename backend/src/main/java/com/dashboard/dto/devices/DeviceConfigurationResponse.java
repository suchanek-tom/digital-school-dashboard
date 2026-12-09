package com.dashboard.dto.devices;

import com.dashboard.entity.PairedDevice;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DeviceConfigurationResponse {

    private String uid;
    private String name;
    private String boardUid;

    public static DeviceConfigurationResponse from(PairedDevice device) {
        return new DeviceConfigurationResponse(device.getUid(), device.getName(),
                device.getBoard() == null ? null : device.getBoard().getUid());
    }
}
