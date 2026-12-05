package com.dashboard.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

import com.dashboard.dto.devices.UpdateDeviceRequest;
import com.dashboard.entity.Board;
import com.dashboard.entity.PairedDevice;
import com.dashboard.repository.BoardRepository;
import com.dashboard.repository.PairedDeviceRepository;

import jakarta.persistence.EntityManager;

@EnabledIfEnvironmentVariable(named = "DEVICE_CONFIGURATION_TEST_DATABASE_URL", matches = ".+")
@DataJpaTest(properties = {
        "spring.datasource.url=${DEVICE_CONFIGURATION_TEST_DATABASE_URL}",
        "spring.datasource.username=${DEVICE_CONFIGURATION_TEST_DATABASE_USER}",
        "spring.datasource.password=${DEVICE_CONFIGURATION_TEST_DATABASE_PASSWORD}",
        "spring.jpa.hibernate.ddl-auto=update",
        "spring.docker.compose.enabled=false"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
@Import(DeviceConfigurationService.class)
class DeviceConfigurationPersistenceTest {
    @Autowired
    DeviceConfigurationService service;
    @Autowired
    BoardRepository boards;
    @Autowired
    PairedDeviceRepository devices;
    @Autowired
    EntityManager entityManager;

    @Test
    void configurationSurvivesFlushAndReload() {
        Board board = boards.saveAndFlush(Board.builder().name("Board").build());
        PairedDevice device = devices.saveAndFlush(PairedDevice.builder().token("test-token").build());
        UpdateDeviceRequest request = new UpdateDeviceRequest();
        request.setName("Chodba");
        request.setBoardUid(board.getUid());
        service.update(device.getUid(), request);
        entityManager.flush();
        entityManager.clear();

        assertEquals("Chodba", service.get(device.getUid()).name());
        assertEquals(board.getUid(), service.get(device.getUid()).boardUid());

        UpdateDeviceRequest clear = new UpdateDeviceRequest();
        clear.setBoardUid(null);
        service.update(device.getUid(), clear);
        entityManager.flush();
        entityManager.clear();
        assertNull(service.get(device.getUid()).boardUid());
        assertEquals("Chodba", service.get(device.getUid()).name());
    }
}
