// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.27;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {CMTATStandalone} from "CMTAT/deployment/CMTATStandalone.sol";
import {ICMTATConstructor} from "CMTAT/interfaces/technical/ICMTATConstructor.sol";
import {IERC1643CMTAT} from "CMTAT/interfaces/tokenization/draft-IERC1643CMTAT.sol";
import {IRuleEngine} from "CMTAT/interfaces/engine/IRuleEngine.sol";
import {ISnapshotEngine} from "CMTAT/interfaces/engine/ISnapshotEngine.sol";
import {IERC1643} from "CMTAT/interfaces/tokenization/draft-IERC1643.sol";
import {CommitmentDocumentEngine} from "../CommitmentDocumentEngine.sol";

/// Synthetic values only. Names and commitments below are arbitrary test vectors.
contract CommitmentDocumentEngineTest is Test {
    address internal admin = address(0xAD);
    address internal registrar = address(0xBEEF);
    CommitmentDocumentEngine internal engine;
    CMTATStandalone internal token;

    string internal constant NAME_A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    string internal constant NAME_B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    bytes32 internal constant C1 = keccak256("commitment-1");
    bytes32 internal constant C2 = keccak256("commitment-2");

    function setUp() public {
        engine = new CommitmentDocumentEngine(admin, registrar);
        IERC1643CMTAT.DocumentInfo memory terms;
        token = new CMTATStandalone(
            address(0),
            admin,
            ICMTATConstructor.ERC20Attributes("Pilot Share", "PILOT", 0),
            ICMTATConstructor.ExtraInformationAttributes("PILOT-0001", terms, "Sepolia pilot, no real asset"),
            ICMTATConstructor.Engine(IRuleEngine(address(0)), ISnapshotEngine(address(0)), engine)
        );
    }

    function test_tokenReadsCommitmentThroughEngine() public {
        vm.prank(registrar);
        engine.setCommitment(NAME_A, C1);
        IERC1643.Document memory d = token.getDocument(NAME_A);
        assertEq(d.documentHash, C1);
        assertEq(bytes(d.uri).length, 0);
        assertEq(d.lastModified, block.timestamp);
    }

    function test_onlyRegistrarCanWrite() public {
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, address(this), engine.COMMITMENT_ROLE())
        );
        engine.setCommitment(NAME_A, C1);
    }

    function test_rejectsMalformedInput() public {
        vm.startPrank(registrar);
        vm.expectRevert(CommitmentDocumentEngine.InvalidName.selector);
        engine.setCommitment("subject-001", C1);
        vm.expectRevert(CommitmentDocumentEngine.InvalidCommitment.selector);
        engine.setCommitment(NAME_A, bytes32(0));
        vm.stopPrank();
    }

    function test_updateKeepsOneEntry() public {
        vm.startPrank(registrar);
        engine.setCommitment(NAME_A, C1);
        engine.setCommitment(NAME_A, C2);
        vm.stopPrank();
        assertEq(engine.getAllDocuments().length, 1);
        assertEq(token.getDocument(NAME_A).documentHash, C2);
    }

    function test_removeClearsStateAndKeepsOthers() public {
        vm.startPrank(registrar);
        engine.setCommitment(NAME_A, C1);
        engine.setCommitment(NAME_B, C2);
        engine.removeCommitment(NAME_A);
        vm.stopPrank();
        assertEq(token.getDocument(NAME_A).documentHash, bytes32(0));
        assertEq(token.getDocument(NAME_B).documentHash, C2);
        string[] memory names = engine.getAllDocuments();
        assertEq(names.length, 1);
        assertEq(names[0], NAME_B);
    }

    function test_pagingReturnsBoundedSlices() public {
        vm.startPrank(registrar);
        engine.setCommitment(NAME_A, C1);
        engine.setCommitment(NAME_B, C2);
        vm.stopPrank();
        assertEq(engine.documentCount(), 2);
        string[] memory first = engine.getDocumentNames(0, 1);
        assertEq(first.length, 1);
        assertEq(first[0], NAME_A);
        assertEq(engine.getDocumentNames(1, 10).length, 1);
        assertEq(engine.getDocumentNames(2, 10).length, 0);
        assertEq(engine.getDocumentNames(0, type(uint256).max).length, 2);
    }

    function test_removeUnknownReverts() public {
        vm.prank(registrar);
        vm.expectRevert(CommitmentDocumentEngine.UnknownName.selector);
        engine.removeCommitment(NAME_A);
    }
}
