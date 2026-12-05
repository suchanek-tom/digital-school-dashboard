package com.dashboard.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.dashboard.dto.devices.DeviceConfigurationResponse;
import com.dashboard.dto.devices.UpdateDeviceRequest;
import com.dashboard.entity.Board;
import com.dashboard.entity.PairedDevice;
import com.dashboard.exception.InvalidRequestException;
import com.dashboard.exception.ResourceNotFoundException;
import com.dashboard.repository.BoardRepository;
import com.dashboard.repository.PairedDeviceRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class DeviceConfigurationService {

    private final PairedDeviceRepository devices;
    private final BoardRepository boards;

    @Transactional(readOnly = true)
    public DeviceConfigurationResponse get(String uid) {
        return toResponse(findDevice(uid));
    }

    @Transactional
    public DeviceConfigurationResponse update(String uid, UpdateDeviceRequest request) {
        if (!request.isNamePresent() && !request.isBoardUidPresent()) {
            throw new InvalidRequestException("At least one field must be provided");
        }

        PairedDevice device = findDevice(uid);
        if (request.isNamePresent()) {
            String name = request.getName();
            if (name == null || name.isBlank() || name.length() > 255) {
                throw new InvalidRequestException("Name must not be blank and must be at most 255 characters");
            }
        }

        Board board = device.getBoard();
        if (request.isBoardUidPresent()) {
            String boardUid = request.getBoardUid();
            if (boardUid != null) {
                if (boardUid.isBlank()) {
                    throw new InvalidRequestException("Board uid must not be blank");
                }
                board = boards.findById(boardUid)
                        .orElseThrow(() -> new ResourceNotFoundException("Board not found"));
            } else {
                board = null;
            }
        }

        if (request.isNamePresent()) {
            device.setName(request.getName().strip());
        }
        if (request.isBoardUidPresent()) {
            device.setBoard(board);
        }
        return toResponse(device);
    }

    private PairedDevice findDevice(String uid) {
        return devices.findById(uid).orElseThrow(() -> new ResourceNotFoundException("Device not found"));
    }

    private DeviceConfigurationResponse toResponse(PairedDevice device) {
        return new DeviceConfigurationResponse(device.getUid(), device.getName(),
                device.getBoard() == null ? null : device.getBoard().getUid());
    }
}
