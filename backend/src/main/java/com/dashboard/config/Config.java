package com.dashboard.config;

import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import com.dashboard.entity.User;
import com.dashboard.repository.UserRepository;
import com.dashboard.service.DatabaseSeedService;

import lombok.RequiredArgsConstructor;

@Configuration
@RequiredArgsConstructor
public class Config {

    private static final Logger log = LoggerFactory.getLogger(Config.class);

    @Value("${spring.profiles.active:}")
    private String activeSpringProfile;
    @Value("${app.docker-profile:}")
    private String activeDockerProfile;
    private final UserRepository userRepository;
    private final DatabaseSeedService databaseSeedService;

    @Bean
    CommandLineRunner commandLineRunner() {
        return args -> {
            initializeTestUsers();
            databaseSeedService.seedBoards();
            databaseSeedService.seedPairedDevices();
        };
    }

    @Transactional
    public void initializeTestUsers() {
        if (activeDockerProfile.equals("docker_dev") || activeSpringProfile.equals("dev")) {

            Optional<User> testUserOneOptional = userRepository.findByEmail("test1@email.com");
            Optional<User> testUserTwoOptional = userRepository.findByEmail("test2@email.com");

            if (!testUserOneOptional.isPresent()) {
                User testUser = new User("Test User One", this.passwordEncoder().encode("testuserone"),
                        "test1@email.com");
                userRepository.save(testUser);
                log.info("adding missing test user 1");
            }

            if (!testUserTwoOptional.isPresent()) {
                User testUser2 = new User("Test User Two", this.passwordEncoder().encode("testusertwo"),
                        "test2@email.com");
                userRepository.save(testUser2);
                log.info("adding missing test user 2");
            }
        }
    }

    @Bean
    public UserDetailsService userDetailsService() {
        return username -> userRepository.findByEmail(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider(userDetailsService());
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
