// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IMineManager {
    struct Mine {
        uint256 baseYield; // token units per second (18 decimals)
        uint256 difficulty; // 1e18 = 100% (requiredStake = stake * (1 + difficulty))
        address currentOwner;
        uint256 currentStake; // in wei (native ETH stake)
        uint256 lastUpdateTime;
    }

    event MineOccupied(uint256 indexed mineId, address indexed owner, uint256 stake);
    event MineContested(uint256 indexed mineId, address indexed prevOwner, address indexed newOwner, uint256 newStake);
    event Claimed(uint256 indexed mineId, address indexed owner, uint256 amount);
    event Withdrawn(uint256 indexed mineId, address indexed owner, uint256 stakeReturned, uint256 rewardMinted);

    function mines(uint256 mineId) external view returns (
        uint256 baseYield,
        uint256 difficulty,
        address currentOwner,
        uint256 currentStake,
        uint256 lastUpdateTime
    );

    function mineCount() external view returns (uint256);

    function requiredStake(uint256 mineId) external view returns (uint256);
    function pendingReward(uint256 mineId) external view returns (uint256);

    function occupyMine(uint256 mineId) external payable;
    function claim(uint256 mineId) external;
    function withdraw(uint256 mineId) external;
}
