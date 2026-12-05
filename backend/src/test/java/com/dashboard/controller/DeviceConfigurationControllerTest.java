package com.dashboard.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.dashboard.dto.devices.DeviceConfigurationResponse;
import com.dashboard.dto.devices.UpdateDeviceRequest;
import com.dashboard.entity.Board;
import com.dashboard.entity.PairedDevice;
import com.dashboard.exception.GlobalExceptionHandler;
import com.dashboard.repository.BoardRepository;
import com.dashboard.repository.PairedDeviceRepository;
import com.dashboard.service.DeviceConfigurationService;

class DeviceConfigurationControllerTest {
    @Test
    void patchIsVisibleToTheDeviceAndValidatesBoard() throws Exception {
        PairedDeviceRepository devices = mock(PairedDeviceRepository.class);
        BoardRepository boards = mock(BoardRepository.class);
        PairedDevice device = PairedDevice.builder().uid("device-1").token("secret").build();
        when(devices.findById("device-1")).thenReturn(Optional.of(device));
        when(boards.findById("board-1")).thenReturn(
                Optional.of(Board.builder().uid("board-1").name("Board").build()));
        DeviceConfigurationService service = new DeviceConfigurationService(devices, boards);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new DeviceConfigurationController(service))
                .setControllerAdvice(new GlobalExceptionHandler()).build();

        mvc.perform(patch("/api/v1/devices/device-1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Chodba\",\"boardUid\":\"board-1\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/devices/me/configuration").principal(() -> "device-1"))
                .andExpect(status().isOk())
                .andExpect(content().json("{\"uid\":\"device-1\",\"name\":\"Chodba\",\"boardUid\":\"board-1\"}",
                        true));
        mvc.perform(patch("/api/v1/devices/device-1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"boardUid\":\"missing\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/v1/devices/device-1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"  \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void patchDistinguishesOmittedFieldsFromExplicitNull() throws Exception {
        DeviceConfigurationService service = mock(DeviceConfigurationService.class);
        when(service.update(eq("device-1"), any(UpdateDeviceRequest.class))).thenAnswer(invocation -> {
            UpdateDeviceRequest request = invocation.getArgument(1);
            if (!request.isBoardUidPresent() || request.isNamePresent() || request.getBoardUid() != null) {
                throw new AssertionError("PATCH field presence was not preserved");
            }
            return new DeviceConfigurationResponse("device-1", "Chodba", null);
        });
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new DeviceConfigurationController(service))
                .setControllerAdvice(new GlobalExceptionHandler()).build();

        mvc.perform(patch("/api/v1/devices/device-1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"boardUid\":null}"))
                .andExpect(status().isOk())
                .andExpect(content().json("{\"uid\":\"device-1\",\"name\":\"Chodba\",\"boardUid\":null}"));
        mvc.perform(patch("/api/v1/devices/device-1").contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest());
    }
}
