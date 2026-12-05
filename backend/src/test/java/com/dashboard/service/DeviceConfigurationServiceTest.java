package com.dashboard.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.dashboard.dto.devices.DeviceConfigurationResponse;
import com.dashboard.dto.devices.UpdateDeviceRequest;
import com.dashboard.entity.Board;
import com.dashboard.entity.PairedDevice;
import com.dashboard.exception.InvalidRequestException;
import com.dashboard.exception.ResourceNotFoundException;
import com.dashboard.repository.BoardRepository;
import com.dashboard.repository.PairedDeviceRepository;

@ExtendWith(MockitoExtension.class)
class DeviceConfigurationServiceTest {
    @Mock
    PairedDeviceRepository devices;
    @Mock
    BoardRepository boards;

    DeviceConfigurationService service;
    PairedDevice device;
    Board original;

    @BeforeEach
    void setUp() {
        service = new DeviceConfigurationService(devices, boards);
        original = Board.builder().uid("original").name("Original").build();
        device = PairedDevice.builder().uid("device-1").token("secret").name("Old").board(original).build();
    }

    @Test
    void updatesNameWithoutChangingTheBoard() {
        when(devices.findById("device-1")).thenReturn(Optional.of(device));
        UpdateDeviceRequest request = new UpdateDeviceRequest();
        request.setName("  Chodba 1. patro  ");

        DeviceConfigurationResponse response = service.update("device-1", request);

        assertEquals("Chodba 1. patro", response.name());
        assertEquals("original", response.boardUid());
        assertSame(original, device.getBoard());
        verifyNoInteractions(boards);
    }

    @Test
    void assignsAndClearsBoardWithoutChangingName() {
        when(devices.findById("device-1")).thenReturn(Optional.of(device));
        Board replacement = Board.builder().uid("new").name("New").build();
        when(boards.findById("new")).thenReturn(Optional.of(replacement));
        UpdateDeviceRequest assign = new UpdateDeviceRequest();
        assign.setBoardUid("new");
        assertEquals("new", service.update("device-1", assign).boardUid());
        assertEquals("Old", device.getName());

        UpdateDeviceRequest clear = new UpdateDeviceRequest();
        clear.setBoardUid(null);
        assertNull(service.update("device-1", clear).boardUid());
    }

    @Test
    void rejectsInvalidInputWithoutChangingDevice() {
        when(devices.findById("device-1")).thenReturn(Optional.of(device));
        UpdateDeviceRequest request = new UpdateDeviceRequest();
        request.setName("new");
        request.setBoardUid("missing");
        assertThrows(ResourceNotFoundException.class, () -> service.update("device-1", request));
        assertEquals("Old", device.getName());
        assertSame(original, device.getBoard());

        for (String invalid : new String[] { null, "  ", "x".repeat(256) }) {
            UpdateDeviceRequest badName = new UpdateDeviceRequest();
            badName.setName(invalid);
            assertThrows(InvalidRequestException.class, () -> service.update("device-1", badName));
        }
        UpdateDeviceRequest badBoard = new UpdateDeviceRequest();
        badBoard.setBoardUid(" ");
        assertThrows(InvalidRequestException.class, () -> service.update("device-1", badBoard));
        assertThrows(InvalidRequestException.class, () -> service.update("device-1", new UpdateDeviceRequest()));
    }

    @Test
    void missingDeviceIsNotFound() {
        UpdateDeviceRequest request = new UpdateDeviceRequest();
        request.setName("New");
        assertThrows(ResourceNotFoundException.class, () -> service.update("missing", request));
        assertThrows(ResourceNotFoundException.class, () -> service.get("missing"));
    }
}
