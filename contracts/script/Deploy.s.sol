// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {CMTATStandalone} from "CMTAT/deployment/CMTATStandalone.sol";
import {ICMTATConstructor} from "CMTAT/interfaces/technical/ICMTATConstructor.sol";
import {IERC1643CMTAT} from "CMTAT/interfaces/tokenization/draft-IERC1643CMTAT.sol";
import {IRuleEngine} from "CMTAT/interfaces/engine/IRuleEngine.sol";
import {ISnapshotEngine} from "CMTAT/interfaces/engine/ISnapshotEngine.sol";
import {CommitmentDocumentEngine} from "../CommitmentDocumentEngine.sol";

/// Deploys the engine and an unmodified CMTAT v3.0.0 token that reads from it. Sepolia only.
/// The signing key is never read from .env: pass it with --account (encrypted Foundry keystore).
///   forge script contracts/script/Deploy.s.sol --rpc-url sepolia --account <name> --broadcast
contract Deploy is Script {
    function run() external {
        require(block.chainid == 11155111, "Sepolia only");
        address admin = vm.envAddress("ADMIN_ADDRESS");
        address registrar = vm.envAddress("REGISTRAR_ADDRESS");
        vm.startBroadcast();
        CommitmentDocumentEngine engine = new CommitmentDocumentEngine(admin, registrar);
        IERC1643CMTAT.DocumentInfo memory terms;
        CMTATStandalone token = new CMTATStandalone(
            address(0),
            admin,
            ICMTATConstructor.ERC20Attributes("Crypto-Shredding Pilot", "CSPILOT", 0),
            ICMTATConstructor.ExtraInformationAttributes("CSPILOT", terms, "Sepolia pilot, no real asset"),
            ICMTATConstructor.Engine(IRuleEngine(address(0)), ISnapshotEngine(address(0)), engine)
        );
        vm.stopBroadcast();
        console.log("CommitmentDocumentEngine", address(engine));
        console.log("CMTATStandalone v3.0.0", address(token));
    }
}
