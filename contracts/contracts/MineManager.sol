// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

import {GoldToken} from "./GoldToken.sol";
import {MineNFT} from "./MineNFT.sol";

contract MineManager is Ownable, ReentrancyGuard, ERC1155Holder {
    struct Mine {
        uint256 baseYield; // token units per second (18 decimals)
        uint256 difficulty; // 1e18 = 100%
        address currentOwner;
        uint256 currentStake; // in wei (ETH)
        uint256 lastUpdateTime;
    }

    uint256 public constant ONE = 1e18;

    GoldToken public immutable gold;
    MineNFT public immutable mineNft;

    uint256 public immutable mineCount;
    uint256 public minStake;

    mapping(uint256 => Mine) public mines;

    event MineOccupied(uint256 indexed mineId, address indexed owner, uint256 stake);
    event MineContested(uint256 indexed mineId, address indexed prevOwner, address indexed newOwner, uint256 newStake);
    event Claimed(uint256 indexed mineId, address indexed owner, uint256 amount);
    event Withdrawn(uint256 indexed mineId, address indexed owner, uint256 stakeReturned, uint256 rewardMinted);

    error InvalidMine();
    error StakeTooLow(uint256 required, uint256 provided);
    error NotOwner();
    error EthTransferFailed();

    constructor(
        address initialOwner,
        GoldToken goldToken,
        MineNFT mineNft_,
        uint256 _mineCount,
        uint256 _minStake,
        uint256[] memory baseYields,
        uint256[] memory difficulties
    ) Ownable(initialOwner) {
        require(_mineCount > 0, "mineCount=0");
        require(baseYields.length == _mineCount, "bad baseYields");
        require(difficulties.length == _mineCount, "bad difficulties");

        gold = goldToken;
        mineNft = mineNft_;
        mineCount = _mineCount;
        minStake = _minStake;

        for (uint256 i = 0; i < _mineCount; i++) {
            mines[i] = Mine({
                baseYield: baseYields[i],
                difficulty: difficulties[i],
                currentOwner: address(0),
                currentStake: 0,
                lastUpdateTime: 0
            });
        }
    }

    function setMinStake(uint256 _minStake) external onlyOwner {
        minStake = _minStake;
    }

    function requiredStake(uint256 mineId) public view returns (uint256) {
        if (mineId >= mineCount) revert InvalidMine();
        Mine memory m = mines[mineId];
        if (m.currentOwner == address(0)) return minStake;
        // currentStake * (1 + difficulty)
        return (m.currentStake * (ONE + m.difficulty)) / ONE;
    }

    function pendingReward(uint256 mineId) public view returns (uint256) {
        if (mineId >= mineCount) revert InvalidMine();
        Mine memory m = mines[mineId];
        if (m.currentOwner == address(0)) return 0;
        if (m.lastUpdateTime == 0) return 0;

        uint256 dt = block.timestamp - m.lastUpdateTime;
        uint256 factor = gold.globalYieldFactor();
        // reward = baseYield * dt * factor / 1e18
        return (m.baseYield * dt * factor) / ONE;
    }

    function occupyMine(uint256 mineId) external payable nonReentrant {
        if (mineId >= mineCount) revert InvalidMine();

        Mine storage m = mines[mineId];
        uint256 req = requiredStake(mineId);
        if (msg.value < req) revert StakeTooLow(req, msg.value);

        // If occupied, settle and return stake to previous owner.
        if (m.currentOwner != address(0)) {
            address prevOwner = m.currentOwner;
            uint256 prevStake = m.currentStake;

            uint256 reward = _settleReward(m);

            // Update mine to new owner first (effects)
            m.currentOwner = msg.sender;
            m.currentStake = msg.value;
            m.lastUpdateTime = block.timestamp;

            // Interactions: return stake
            _sendEth(prevOwner, prevStake);

            emit MineContested(mineId, prevOwner, msg.sender, msg.value);
            // reward already minted in _settleReward
            // silence unused warning
            reward;
        } else {
            m.currentOwner = msg.sender;
            m.currentStake = msg.value;
            m.lastUpdateTime = block.timestamp;
            emit MineOccupied(mineId, msg.sender, msg.value);
        }
    }

    function claim(uint256 mineId) external nonReentrant {
        if (mineId >= mineCount) revert InvalidMine();
        Mine storage m = mines[mineId];
        if (m.currentOwner != msg.sender) revert NotOwner();

        uint256 reward = _settleReward(m);
        m.lastUpdateTime = block.timestamp;
        emit Claimed(mineId, msg.sender, reward);
    }

    function withdraw(uint256 mineId) external nonReentrant {
        if (mineId >= mineCount) revert InvalidMine();
        Mine storage m = mines[mineId];
        if (m.currentOwner != msg.sender) revert NotOwner();

        uint256 stake = m.currentStake;
        uint256 reward = _settleReward(m);

        // clear mine
        m.currentOwner = address(0);
        m.currentStake = 0;
        m.lastUpdateTime = 0;

        _sendEth(msg.sender, stake);

        emit Withdrawn(mineId, msg.sender, stake, reward);
    }

    function _settleReward(Mine storage m) internal returns (uint256) {
        if (m.currentOwner == address(0) || m.lastUpdateTime == 0) return 0;
        uint256 dt = block.timestamp - m.lastUpdateTime;
        if (dt == 0) return 0;

        uint256 factor = gold.globalYieldFactor();
        uint256 reward = (m.baseYield * dt * factor) / ONE;
        if (reward > 0) {
            gold.mint(m.currentOwner, reward);
        }
        return reward;
    }

    function _sendEth(address to, uint256 amount) internal {
        if (amount == 0) return;
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert EthTransferFailed();
    }
}
