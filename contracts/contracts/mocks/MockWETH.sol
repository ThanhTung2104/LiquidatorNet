// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Demo collateral only: not backed by ETH; no wrapping/unwrapping.
/// Native ETH pays gas separately. Only the deployer can seed balances.
contract MockWETH is ERC20 {
    address public immutable minter;
    error OnlyMinter();

    constructor() ERC20("Mock WETH", "mWETH") {
        minter = msg.sender;
    }

    function mint(address to, uint256 amount) external {
        if (msg.sender != minter) revert OnlyMinter();
        _mint(to, amount);
    }
}
