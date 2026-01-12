// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract MineNFT is ERC1155, Ownable {
    uint256 public immutable mineCount;

    error NonTransferable();

    constructor(address initialOwner, uint256 _mineCount, string memory uri_) ERC1155(uri_) Ownable(initialOwner) {
        mineCount = _mineCount;
    }

    function mintAll(address to) external onlyOwner {
        for (uint256 i = 0; i < mineCount; i++) {
            _mint(to, i, 1, "");
        }
    }

    function _update(address from, address to, uint256[] memory ids, uint256[] memory values)
        internal
        override
    {
        // Allow mint (from == 0) and burn (to == 0) only.
        if (from != address(0) && to != address(0)) revert NonTransferable();
        super._update(from, to, ids, values);
    }
}
