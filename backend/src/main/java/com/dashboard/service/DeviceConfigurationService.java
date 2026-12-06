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

    private final PairedDeviceRepository pairedDeviceRepository;
    private final BoardRepository boardRepository;

    @Transactional(readOnly = true)
    public DeviceConfigurationResponse get(String uid) {
        return toResponse(findDevice(uid));
    }

    @Transactional
    public DeviceConfigurationResponse update(String uid, UpdateDeviceRequest request) {
        PairedDevice device = findDevice(uid);

        Boolean isNamePresent = (!request.getName().isBlank() || request.getName() != null);
        Boolean isBoardUidPresent = (!request.getBoardUid().isBlank() || request.getBoardUid() != null);

        if (!isNamePresent && !isBoardUidPresent) {
            throw new InvalidRequestException("At least one field must be provided");
        }

        if (isNamePresent) {
            if (request.getName().length() > 255) {
                device.setName(request.getName().strip());
            } else {
                throw new InvalidRequestException("Name must not be more than 255 characters");
            }
        }

        if (isBoardUidPresent) {
            Board boardFromRequest = boardRepository.findById(request.getBoardUid())
                    .orElseThrow(() -> new ResourceNotFoundException(uid));
            device.setBoard(boardFromRequest);
        }

        pairedDeviceRepository.save(device);

        return toResponse(device);
    }

    private PairedDevice findDevice(String uid) {
        return pairedDeviceRepository.findById(uid)
                .orElseThrow(() -> new ResourceNotFoundException("Device not found"));
    }

    private DeviceConfigurationResponse toResponse(PairedDevice device) {
        return new DeviceConfigurationResponse(device.getUid(), device.getName(),
                device.getBoard() == null ? null : device.getBoard().getUid());
    }
}
