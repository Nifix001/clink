import * as anchor from "@coral-xyz/anchor";

import { LiteSVM } from "litesvm";

import {
  Keypair,
  PublicKey,
} from "@solana/web3.js";

import fs from "fs";
import path from "path";
import os from "os";

import { Clink } from "../../target/types/clink";
import IDL from "../../target/idl/clink.json";

import {
  PROGRAM_ID,
  PROGRAM_PATH,
  INITIAL_SOL_BALANCE,
  USDC_UNIT,
} from "./constants";

import {
  createMockMint,
  createTokenAccount,
  mintTokens,
} from "./token";

import {
  getProfilePda,
  getHandlePda,
} from "./pda";

import {
  toAddress,
  toLamports,
  getAccount,
} from "./compat";
import { execSync } from "child_process";

import { getConfigPda } from "./pda";
import { assertSuccess } from "./transaction";

export function loadDeployer(): Keypair {
  const walletPath = (
  process.env.ANCHOR_WALLET ||
  execSync(
    "solana config get | sed -n 's/^Keypair Path: //p'",
    { encoding: "utf-8" }
  )
).trim();

  const secretKey = JSON.parse(
    fs.readFileSync(walletPath, "utf-8")
  );

  return Keypair.fromSecretKey(
    Uint8Array.from(secretKey)
  );
}

export function createFundedWallet(
  svm: LiteSVM
): Keypair {
  const wallet = Keypair.generate();

  const result = svm.airdrop(
    toAddress(wallet.publicKey),
    toLamports(INITIAL_SOL_BALANCE)
  );

  if (result) {
    assertSuccess(result);
  }

  return wallet;
}

export function setupTestEnvironment() {
  // Create a fresh simulated Solana runtime.
  const svm = new LiteSVM();

  // Load our compiled Clink program.
  svm.addProgramFromFile(
    toAddress(PROGRAM_ID),
    PROGRAM_PATH
  );

  // Load the authorised deployer.
  const deployer = loadDeployer();

  const fundingResult = svm.airdrop(
    toAddress(deployer.publicKey),
    toLamports(INITIAL_SOL_BALANCE)
  );

  if (fundingResult) {
    assertSuccess(fundingResult);
  }

  // Create an Anchor instruction builder.
  const program = new anchor.Program<Clink>(
    IDL as Clink,
    {} as anchor.Provider
  );

  // Generate test participants.
  const alice = createFundedWallet(svm);
  const bob = createFundedWallet(svm);
  const charlie = createFundedWallet(svm);
  const outsider = createFundedWallet(svm);

  // Create mock USDC.
  const mint = createMockMint(
    svm,
    deployer
  );

  // Create each participant's token account.
  const aliceAta = createTokenAccount(
    svm,
    deployer,
    mint,
    alice.publicKey
  );

  const bobAta = createTokenAccount(
    svm,
    deployer,
    mint,
    bob.publicKey
  );

  const charlieAta = createTokenAccount(
    svm,
    deployer,
    mint,
    charlie.publicKey
  );

  // Give each participant 1,000 mock USDC.
  const initialTokens = 1_000n * USDC_UNIT;

  for (const ata of [
    aliceAta,
    bobAta,
    charlieAta,
  ]) {
    mintTokens(
      svm,
      deployer,
      mint,
      ata,
      initialTokens
    );
  }

  const [configPda, configBump] =
    getConfigPda();

  return {
    svm,
    program,
    deployer,
    alice,
    bob,
    charlie,
    outsider,
    mint,
    aliceAta,
    bobAta,
    charlieAta,
    configPda,
    configBump,
  };
}

export type TestEnvironment =
  ReturnType<typeof setupTestEnvironment>;

export function fetchConfig(
  env: TestEnvironment
) {
  const account = getAccount(
    env.svm,
    env.configPda
  );

  if (!account) {
    throw new Error(
      "Config account does not exist"
    );
  }

  return env.program.coder.accounts.decode(
    "config",
    Buffer.from(account.data)
  ) as {
    mint: PublicKey;
    bump: number;
  };
}

export function fetchProfile(
  env: TestEnvironment,
  owner: PublicKey
) {
  const [profilePda] = getProfilePda(owner);

  const account = getAccount(
    env.svm,
    profilePda
  );

  if (!account) {
    throw new Error("Profile account does not exist");
  }

  return env.program.coder.accounts.decode(
    "profile",
    Buffer.from(account.data)
  ) as {
    owner: PublicKey;
    handle: number[];
    handleLen: number;
    bump: number;
  };
}

export function fetchHandle(
  env: TestEnvironment,
  handle: string
) {
  const [handlePda] = getHandlePda(handle);

  const account = getAccount(
    env.svm,
    handlePda
  );

  if (!account) {
    throw new Error("Handle account does not exist");
  }

  return env.program.coder.accounts.decode(
    "handle",
    Buffer.from(account.data)
  ) as {
    owner: PublicKey;
    bump: number;
  };
}

