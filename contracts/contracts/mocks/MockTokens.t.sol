// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {MockUSDC} from "./MockUSDC.sol";
import {MockWETH} from "./MockWETH.sol";

abstract contract TokenChecks is Test {
    ERC20 internal token;
    address internal alice = address(0xA11CE);
    address internal bob = address(0xB0B);
    address internal spender = address(0xCAFE);
    uint256 internal unit;

    function mintTo(address to, uint256 amount) internal virtual;

    function test_SeedAndTransfer() public {
        mintTo(alice, 1500 * unit);
        vm.prank(alice);
        assertTrue(token.transfer(bob, 100 * unit));
        assertEq(token.balanceOf(alice), 1400 * unit);
        assertEq(token.balanceOf(bob), 100 * unit);
        assertEq(token.totalSupply(), 1500 * unit);
    }

    function test_ApproveAndTransferFrom() public {
        mintTo(alice, 15 * unit);
        vm.prank(alice);
        token.approve(spender, 10 * unit);
        assertEq(token.allowance(alice, spender), 10 * unit);
        vm.prank(spender);
        token.transferFrom(alice, bob, 4 * unit);
        assertEq(token.allowance(alice, spender), 6 * unit);
        assertEq(token.balanceOf(alice), 11 * unit);
        assertEq(token.balanceOf(bob), 4 * unit);
    }

    function test_CannotSpendWithoutApproval() public {
        mintTo(alice, unit);
        vm.expectRevert(abi.encodeWithSignature("ERC20InsufficientAllowance(address,uint256,uint256)", spender, 0, unit));
        vm.prank(spender);
        token.transferFrom(alice, bob, unit);
        assertEq(token.balanceOf(alice), unit);
    }

    function test_CannotTransferMoreThanBalance() public {
        mintTo(alice, unit);
        vm.expectRevert(abi.encodeWithSignature("ERC20InsufficientBalance(address,uint256,uint256)", alice, unit, 2 * unit));
        vm.prank(alice);
        token.transfer(bob, 2 * unit);
        assertEq(token.balanceOf(alice), unit);
    }

    function test_OnlyDeployerCanMint() public {
        vm.expectRevert(bytes4(keccak256("OnlyMinter()")));
        vm.prank(alice);
        mintTo(alice, unit);
        assertEq(token.totalSupply(), 0);
    }

    function test_CannotMintToZero() public {
        vm.expectRevert(abi.encodeWithSignature("ERC20InvalidReceiver(address)", address(0)));
        mintTo(address(0), unit);
    }
}

contract MockUSDCTest is TokenChecks {
    function setUp() public { token = new MockUSDC(); unit = 1e6; }
    function mintTo(address to, uint256 amount) internal override { MockUSDC(address(token)).mint(to, amount); }
    function test_Decimals() public view { assertEq(token.decimals(), 6); }
}

contract MockWETHTest is TokenChecks {
    function setUp() public { token = new MockWETH(); unit = 1e18; }
    function mintTo(address to, uint256 amount) internal override { MockWETH(address(token)).mint(to, amount); }
    function test_Decimals() public view { assertEq(token.decimals(), 18); }
}
