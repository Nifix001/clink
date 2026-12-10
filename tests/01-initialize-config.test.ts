import { expect } from "chai";

import {
  SystemProgram,
} from "@solana/web3.js";

import {
  setupTestEnvironment,
  fetchConfig,
  TestEnvironment,
} from "./helpers/setup";

import {
  sendTransaction,
  assertSuccess,
  assertFailure,
} from "./helpers/transaction";

import {
  createMockMint,
  getTokenBalance,
} from "./helpers/token";

import {
  PROGRAM_ID,
  USDC_UNIT,
} from "./helpers/constants";

import { getAccount } from "./helpers/compat";

describe("IX-01: Initialize Configuration", () => {
  let env: TestEnvironment;

  beforeEach(() => {
    env = setupTestEnvironment();
  });

  it("sets up the test environment correctly", () => {
    expect(
      getAccount(env.svm, PROGRAM_ID)
        ?.executable
    ).to.equal(true);

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(1_000n * USDC_UNIT);

    expect(
      getTokenBalance(
        env.svm,
        env.bobAta
      )
    ).to.equal(1_000n * USDC_UNIT);

    expect(
      getTokenBalance(
        env.svm,
        env.charlieAta
      )
    ).to.equal(1_000n * USDC_UNIT);

    expect(
      getAccount(env.svm, env.configPda)
    ).to.equal(null);
  });

  it("allows the authorised deployer to initialize config", async () => {
    const instruction =
      await env.program.methods
        .initializeConfig()
        .accountsStrict({
          deployer: env.deployer.publicKey,
          config: env.configPda,
          mint: env.mint,
          systemProgram: SystemProgram.programId,
        })
        .instruction();

    const result = sendTransaction(
      env.svm,
      env.deployer,
      [instruction]
    );

    assertSuccess(result);

    const config = fetchConfig(env);

    expect(
      config.mint.equals(env.mint)
    ).to.equal(true);

    expect(
      config.bump
    ).to.equal(env.configBump);

    const configAccount =
      getAccount(env.svm, env.configPda)

    expect(configAccount).to.not.equal(null);

    expect(
      configAccount!.owner.equals(PROGRAM_ID)
    ).to.equal(true);
  });

  it("rejects initialization by an unauthorized wallet", async () => {
    const instruction =
      await env.program.methods
        .initializeConfig()
        .accountsStrict({
          deployer: env.outsider.publicKey,
          config: env.configPda,
          mint: env.mint,
          systemProgram: SystemProgram.programId,
        })
        .instruction();

    const result = sendTransaction(
      env.svm,
      env.outsider,
      [instruction]
    );

    assertFailure(
      result,
      "NotDeployer"
    );

    expect(
      getAccount(env.svm, env.configPda)
    ).to.equal(null);
  });

  it("rejects initialization of config a second time", async () => {
    const firstInstruction =
      await env.program.methods
        .initializeConfig()
        .accountsStrict({
          deployer: env.deployer.publicKey,
          config: env.configPda,
          mint: env.mint,
          systemProgram: SystemProgram.programId,
        })
        .instruction();

    assertSuccess(
      sendTransaction(
        env.svm,
        env.deployer,
        [firstInstruction]
      )
    );

    // Create a different mint to attempt
    // changing the accepted token.
    const anotherMint = createMockMint(
      env.svm,
      env.deployer
    );

    const secondInstruction =
      await env.program.methods
        .initializeConfig()
        .accountsStrict({
          deployer: env.deployer.publicKey,
          config: env.configPda,
          mint: anotherMint,
          systemProgram: SystemProgram.programId,
        })
        .instruction();

    const result = sendTransaction(
      env.svm,
      env.deployer,
      [secondInstruction]
    );

    assertFailure(result);

    // Verify the original mint was not changed.
    const config = fetchConfig(env);

    expect(
      config.mint.equals(env.mint)
    ).to.equal(true);

    expect(
      config.mint.equals(anotherMint)
    ).to.equal(false);
  });

  it("rejects a non-mint account as the accepted mint", async () => {
    const instruction =
      await env.program.methods
        .initializeConfig()
        .accountsStrict({
          deployer: env.deployer.publicKey,
          config: env.configPda,

          // Alice's wallet is not an SPL mint.
          mint: env.alice.publicKey,

          systemProgram: SystemProgram.programId,
        })
        .instruction();

    const result = sendTransaction(
      env.svm,
      env.deployer,
      [instruction]
    );

    assertFailure(
      result,
      "AccountOwnedByWrongProgram"
    );

    expect(
      getAccount(env.svm, env.configPda)
    ).to.equal(null);
  });
});