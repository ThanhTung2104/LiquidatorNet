// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Demo WETH price in USDC, 8 decimals. Not a production price feed.
contract MockOracle {
    uint8 public constant decimals = 8;
    address public immutable owner;
    uint256 public price;
    error OnlyOwner();
    error InvalidPrice();
    event PriceUpdated(uint256 price);

    constructor(uint256 initialPrice) {
        owner = msg.sender;
        _setPrice(initialPrice);
    }

    function setPrice(uint256 newPrice) external {
        if (msg.sender != owner) revert OnlyOwner();
        _setPrice(newPrice);
    }

    function _setPrice(uint256 newPrice) private {
        if (newPrice == 0) revert InvalidPrice();
        price = newPrice;
        emit PriceUpdated(newPrice);
    }
}
