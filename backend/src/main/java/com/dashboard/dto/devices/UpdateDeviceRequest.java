package com.dashboard.dto.devices;

import com.fasterxml.jackson.annotation.JsonIgnore;

import lombok.Getter;

@Getter
public class UpdateDeviceRequest {
    private String name;
    private String boardUid;

    @JsonIgnore
    private boolean namePresent;
    @JsonIgnore
    private boolean boardUidPresent;

    public void setName(String name) {
        this.name = name;
        this.namePresent = true;
    }

    public void setBoardUid(String boardUid) {
        this.boardUid = boardUid;
        this.boardUidPresent = true;
    }
}
