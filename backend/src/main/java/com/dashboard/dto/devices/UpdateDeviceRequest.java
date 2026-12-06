package com.dashboard.dto.devices;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@AllArgsConstructor
public class UpdateDeviceRequest {
    private String name;
    private String boardUid;
}
