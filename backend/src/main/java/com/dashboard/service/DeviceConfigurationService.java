package com.dashboard.service;

import java.util.List;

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
        return DeviceConfigurationResponse.from(findDevice(uid));
    }

    @Transactional(readOnly = true)
    public List<DeviceConfigurationResponse> getAllPairedDevices() {
        return pairedDeviceRepository.findAll().stream()
                .map(DeviceConfigurationResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public DeviceConfigurationResponse getDeviceByUid(String uid) {
        return DeviceConfigurationResponse.from(findDevice(uid));
    }

    @Transactional
    public DeviceConfigurationResponse update(String uid, UpdateDeviceRequest request) {
        PairedDevice device = findDevice(uid);

        boolean isNamePresent = request.getName() != null
                && !request.getName().isBlank();

        boolean isBoardUidPresent = request.isBoardUidPresent();

        if (!isNamePresent && !isBoardUidPresent) {
            throw new InvalidRequestException("At least one field must be provided");
        }

        if (isNamePresent) {
            if (request.getName().length() <= 255) {
                device.setName(request.getName().strip());
            } else {
                throw new InvalidRequestException("Name must not be more than 255 characters");
            }
        }

        if (isBoardUidPresent) {
            if (request.getBoardUid() == null) {
                device.setBoard(null);
            } else {
                Board boardFromRequest = boardRepository.findById(request.getBoardUid())
                        .orElseThrow(() -> new ResourceNotFoundException(request.getBoardUid()));

                device.setBoard(boardFromRequest);
            }
        }

        pairedDeviceRepository.save(device);

        return DeviceConfigurationResponse.from(device);
    }

    private PairedDevice findDevice(String uid) {
        return pairedDeviceRepository.findById(uid)
                .orElseThrow(() -> new ResourceNotFoundException("Device not found"));
    }
}