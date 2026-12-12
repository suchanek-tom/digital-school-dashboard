package com.dashboard.dto.boards;

import com.dashboard.entity.Board;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class BoardResponse {

    private String uid;
    private String name;

    public static BoardResponse from(Board board) {
        return new BoardResponse(board.getUid(), board.getName());
    }
}
