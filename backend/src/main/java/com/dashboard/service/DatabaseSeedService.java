package com.dashboard.service;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.dashboard.entity.Board;
import com.dashboard.entity.PairedDevice;
import com.dashboard.repository.BoardRepository;
import com.dashboard.repository.PairedDeviceRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class DatabaseSeedService {

    private static final Logger log = LoggerFactory.getLogger(DatabaseSeedService.class);
    private static final String SEED_PREFIX = "SEEDED-";

    private final BoardRepository boardRepository;
    private final PairedDeviceRepository pairedDeviceRepository;

    @Value("${app.seed.boards-count:5}")
    private int boardsCount;
    @Value("${app.seed.paired-devices-count:5}")
    private int pairedDevicesCount;

    @Transactional
    public void seedBoards() {
        if (boardRepository.count() > 0 || boardsCount <= 0) {
            return;
        }
        List<Board> boards = IntStream.rangeClosed(1, boardsCount)
                .mapToObj(i -> Board.builder().name(SEED_PREFIX + "board-" + i).build())
                .toList();
        boardRepository.saveAll(boards);
        log.info("seeded {} boards", boards.size());
    }

    @Transactional
    public void seedPairedDevices() {
        if (pairedDeviceRepository.count() > 0 || pairedDevicesCount <= 0) {
            return;
        }
        List<Board> boards = boardRepository.findAll();
        List<PairedDevice> devices = IntStream.rangeClosed(1, pairedDevicesCount)
                .mapToObj(i -> PairedDevice.builder()
                        .token(UUID.randomUUID().toString())
                        .name(SEED_PREFIX + "device-" + i)
                        .board(boards.isEmpty() ? null : boards.get((i - 1) % boards.size()))
                        .build())
                .toList();
        pairedDeviceRepository.saveAll(devices);
        log.info("seeded {} paired devices", devices.size());
    }
}
