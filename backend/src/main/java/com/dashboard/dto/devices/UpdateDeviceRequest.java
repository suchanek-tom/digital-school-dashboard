package com.dashboard.dto.devices;

import com.fasterxml.jackson.annotation.JsonSetter;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class UpdateDeviceRequest {
    private String name;
    private String boardUid;
    private boolean boardUidPresent;

    public UpdateDeviceRequest(String name, String boardUid) {
        this.name = name;
        this.boardUid = boardUid;
        this.boardUidPresent = true;
    }

    @JsonSetter("boardUid")
    public void setBoardUid(String boardUid) {
        this.boardUid = boardUid;
        this.boardUidPresent = true;
    }
}