// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice One-way WETH -> USDC constant-product demo, 0.3% fee.
contract MockAMM is ReentrancyGuard {
    using SafeERC20 for IERC20;
    IERC20 public immutable usdc;
    IERC20 public immutable weth;
    address public immutable owner;
    uint256 public reserveWeth;
    uint256 public reserveUsdc;
    bool public seeded;
    bool public failSwap;
    error OnlyOwner();
    error InvalidConfiguration();
    error InvalidSeed();
    error InvalidAmount();
    error ForcedSwapFailure();
    error Slippage();
    event Swapped(address indexed caller, address indexed recipient, uint256 wethIn, uint256 usdcOut);

    constructor(address usdc_, address weth_) {
        if (usdc_ == address(0) || weth_ == address(0) || usdc_ == weth_) revert InvalidConfiguration();
        if (IERC20Metadata(usdc_).decimals() != 6 || IERC20Metadata(weth_).decimals() != 18) revert InvalidConfiguration();
        owner = msg.sender;
        usdc = IERC20(usdc_);
        weth = IERC20(weth_);
    }

    function seed(uint256 wethAmount, uint256 usdcAmount) external nonReentrant {
        if (msg.sender != owner) revert OnlyOwner();
        if (seeded || wethAmount == 0 || usdcAmount == 0) revert InvalidSeed();
        seeded = true;
        reserveWeth = wethAmount;
        reserveUsdc = usdcAmount;
        weth.safeTransferFrom(msg.sender, address(this), wethAmount);
        usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);
    }

    /// @notice Demo fault injection only; not a production AMM feature.
    function setFailSwap(bool fail) external {
        if (msg.sender != owner) revert OnlyOwner();
        failSwap = fail;
    }

    function quote(uint256 wethAmount) public view returns (uint256) {
        if (!seeded || wethAmount == 0) revert InvalidAmount();
        uint256 effective = Math.mulDiv(wethAmount, 997, 1000);
        return Math.mulDiv(reserveUsdc, effective, reserveWeth + effective);
    }

    function swapExactWethForUsdc(uint256 amount, uint256 minOut, address recipient) external nonReentrant returns (uint256 output) {
        if (failSwap) revert ForcedSwapFailure();
        if (recipient == address(0) || recipient == address(this)) revert InvalidAmount();
        output = quote(amount);
        if (output == 0 || output < minOut) revert Slippage();
        reserveWeth += amount;
        reserveUsdc -= output;
        weth.safeTransferFrom(msg.sender, address(this), amount);
        usdc.safeTransfer(recipient, output);
        emit Swapped(msg.sender, recipient, amount, output);
    }
}
