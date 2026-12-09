package com.dashboard.service;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import org.springframework.stereotype.Service;

import com.dashboard.entity.Board;
import com.dashboard.entity.PairedDevice;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class MockDataService {

    private static final String MOCK_PREFIX = "mock-";

    public String generateMockId() {
        return MOCK_PREFIX + UUID.randomUUID();
    }

    public List<Board> generateMockBoards(int count) {
        return IntStream.range(0, count)
                .mapToObj(i -> Board.builder()
                        .uid(generateMockId())
                        .name(MOCK_PREFIX + "board-" + (i + 1))
                        .build())
                .toList();
    }

    public List<PairedDevice> generateMockPairedDevices(int count) {
        return IntStream.range(0, count)
                .mapToObj(i -> PairedDevice.builder()
                        .uid(generateMockId())
                        .token(MOCK_PREFIX + "token-" + UUID.randomUUID())
                        .name(MOCK_PREFIX + "device-" + (i + 1))
                        .board(generateMockBoards(1).get(0))
                        .build())
                .toList();
    }
}
