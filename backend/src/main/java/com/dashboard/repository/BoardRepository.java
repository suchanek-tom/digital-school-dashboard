package com.dashboard.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.dashboard.entity.Board;

public interface BoardRepository extends JpaRepository<Board, String> {
}
