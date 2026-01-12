// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract GoldToken is ERC20, Ownable {
    address public minter;

    uint256 public totalMinted;

    // 1e18 = 1.0
    uint256 public globalYieldFactor;

    // When totalMinted reaches a threshold, reduce globalYieldFactor to the next factor.
    uint256[] public yieldThresholds;
    uint256[] public yieldFactors;

    error NotMinter();
    error InvalidSchedule();

    constructor(address initialOwner, uint256 initialGlobalYieldFactor) ERC20("GoldToken", "GOLD") Ownable(initialOwner) {
        globalYieldFactor = initialGlobalYieldFactor;
    }

    function setMinter(address _minter) external onlyOwner {
        minter = _minter;
    }

    function setYieldSchedule(uint256[] calldata thresholds, uint256[] calldata factors) external onlyOwner {
        if (thresholds.length != factors.length) revert InvalidSchedule();
        // Must be strictly increasing thresholds.
        for (uint256 i = 1; i < thresholds.length; i++) {
            if (thresholds[i] <= thresholds[i - 1]) revert InvalidSchedule();
        }
        yieldThresholds = thresholds;
        yieldFactors = factors;
        _refreshYieldFactor();
    }

    function mint(address to, uint256 amount) external {
        if (msg.sender != minter) revert NotMinter();
        _mint(to, amount);
        totalMinted += amount;
        _refreshYieldFactor();
    }

    function yieldScheduleLength() external view returns (uint256) {
        return yieldThresholds.length;
    }

    function _refreshYieldFactor() internal {
        uint256 len = yieldThresholds.length;
        if (len == 0) return;

        uint256 current = globalYieldFactor;
        uint256 minted = totalMinted;

        // Pick the last factor whose threshold <= minted.
        for (uint256 i = 0; i < len; i++) {
            if (minted >= yieldThresholds[i]) {
                current = yieldFactors[i];
            } else {
                break;
            }
        }
        globalYieldFactor = current;
    }
}
