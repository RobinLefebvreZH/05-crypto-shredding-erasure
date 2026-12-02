// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Robin Gregory Lefebvre. See NOTICE and TERMS.md.
pragma solidity ^0.8.27;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IDocumentEngine} from "CMTAT/interfaces/engine/IDocumentEngine.sol";

/**
 * @title CommitmentDocumentEngine
 * @notice Minimal document engine for an unmodified CMTAT v3.0.0 token. It stores one salted
 * commitment per investor and nothing else: no URI, no personal data.
 * @dev Why this contract instead of CMTA's DocumentEngine: CMTAT v3.0.0 is the last formally audited
 * CMTAT release (Halborn, 2025) and reads documents from an external engine. CMTA's own engine is not
 * audited, and is far larger than this purpose requires. This engine implements the same interface
 * (IDocumentEngine, CMTA's ERC-1643 variant), so CMTA's engine can replace it without touching the token.
 *
 * Document name: a 64-character hex string derived from the investor's salt (see src/commitment.js),
 * so that it becomes unlinkable together with the commitment once the salt is destroyed.
 * Document hash: the salted commitment. URI: always empty.
 *
 * Removing an entry clears it from current state (Art. 6 para. 4 FADP: data no longer needed).
 * Past transactions and events stay on the ledger; see docs/ARCHITECTURE.md.
 * Not audited. Do not use with real data.
 */
contract CommitmentDocumentEngine is IDocumentEngine, AccessControl {
    /// @notice Role allowed to write and remove commitments (the registrar service).
    bytes32 public constant COMMITMENT_ROLE = keccak256("COMMITMENT_ROLE");
    uint256 internal constant NAME_LENGTH = 64;

    mapping(bytes32 nameHash => Document) private _documents;
    mapping(bytes32 nameHash => uint256 indexPlusOne) private _index;
    string[] private _names;

    event CommitmentSet(string name, bytes32 commitment);
    event CommitmentRemoved(string name);

    error InvalidName();
    error InvalidCommitment();
    error UnknownName();

    constructor(address admin, address registrar) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(COMMITMENT_ROLE, registrar);
    }

    /* ============ Writes ============ */

    function setCommitment(string calldata name, bytes32 commitment) external onlyRole(COMMITMENT_ROLE) {
        if (bytes(name).length != NAME_LENGTH) revert InvalidName();
        if (commitment == bytes32(0)) revert InvalidCommitment();
        bytes32 key = keccak256(bytes(name));
        if (_index[key] == 0) {
            _names.push(name);
            _index[key] = _names.length;
        }
        _documents[key] = Document({uri: "", documentHash: commitment, lastModified: block.timestamp});
        emit CommitmentSet(name, commitment);
    }

    function removeCommitment(string calldata name) external onlyRole(COMMITMENT_ROLE) {
        bytes32 key = keccak256(bytes(name));
        uint256 i = _index[key];
        if (i == 0) revert UnknownName();
        uint256 last = _names.length;
        if (i != last) {
            string memory moved = _names[last - 1];
            _names[i - 1] = moved;
            _index[keccak256(bytes(moved))] = i;
        }
        _names.pop();
        delete _index[key];
        delete _documents[key];
        emit CommitmentRemoved(name);
    }

    /* ============ IERC1643 (read by the CMTAT token) ============ */

    function getDocument(string memory name) external view override returns (Document memory) {
        return _documents[keccak256(bytes(name))];
    }

    /// @dev Required by the interface. It returns every name at once, so it becomes too costly for
    /// a node to answer once the list is long: use documentCount and getDocumentNames instead.
    function getAllDocuments() external view override returns (string[] memory) {
        return _names;
    }

    /* ============ Paging ============ */

    function documentCount() external view returns (uint256) {
        return _names.length;
    }

    /// @notice Up to `limit` names starting at position `start`. Order changes when an entry is removed.
    function getDocumentNames(uint256 start, uint256 limit) external view returns (string[] memory page) {
        uint256 n = _names.length;
        if (start >= n) return new string[](0);
        uint256 size = n - start;
        if (limit < size) size = limit;
        page = new string[](size);
        for (uint256 i; i < size; ++i) {
            page[i] = _names[start + i];
        }
    }
}
