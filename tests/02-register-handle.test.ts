import { expect } from "chai";

import {
  Keypair,
  SystemProgram,
} from "@solana/web3.js";

import {
  setupTestEnvironment,
  TestEnvironment,
  fetchProfile,
  fetchHandle,
} from "./helpers/setup";

import {
  getProfilePda,
  getHandlePda,
} from "./helpers/pda";

import {
  sendTransaction,
  assertSuccess,
  assertFailure,
} from "./helpers/transaction";

import {
  registerHandle,
} from "./helpers/instructions";

import {
  PROGRAM_ID,
} from "./helpers/constants";

import { getAccount } from "./helpers/compat";

describe("IX-02: Register Handle", () => {
  let env: TestEnvironment;

  beforeEach(() => {
    env = setupTestEnvironment();
  });

  // ==========================================
  // SUCCESSFUL REGISTRATION
  // ==========================================

  it("registers a valid handle successfully", async () => {
    const result = await registerHandle(
      env,
      env.alice,
      "alice"
    );

    assertSuccess(result);

    const [profilePda] = getProfilePda(
      env.alice.publicKey
    );

    const [handlePda] = getHandlePda("alice");

    expect(
      getAccount(env.svm, profilePda)
    ).to.not.equal(null);

    expect(
      getAccount(env.svm, handlePda)
    ).to.not.equal(null);
  });

  // ==========================================
  // PROFILE ACCOUNT DATA
  // ==========================================

  it("stores the correct profile account data", async () => {
    assertSuccess(
      await registerHandle(
        env,
        env.alice,
        "alice"
      )
    );

    const profile = fetchProfile(
      env,
      env.alice.publicKey
    );

    const [profilePda, profileBump] =
      getProfilePda(env.alice.publicKey);

    const decodedHandle = Buffer.from(
      profile.handle
    )
      .subarray(0, profile.handleLen)
      .toString("utf8");

    expect(
      profile.owner.equals(env.alice.publicKey)
    ).to.equal(true);

    expect(decodedHandle).to.equal("alice");

    expect(profile.handleLen).to.equal(5);

    expect(profile.bump).to.equal(profileBump);

    expect(profile.handle.length).to.equal(16);

    // Verify unused bytes are zero-padded.
    expect(
      Array.from(profile.handle).slice(5)
    ).to.deep.equal(
      new Array(11).fill(0)
    );

    const account = getAccount(
        env.svm,
      profilePda
    );

    expect(
      account!.owner.equals(PROGRAM_ID)
    ).to.equal(true);
  });

  // ==========================================
  // HANDLE ACCOUNT DATA
  // ==========================================

  it("stores the correct handle account data", async () => {
    assertSuccess(
      await registerHandle(
        env,
        env.alice,
        "alice"
      )
    );

    const handle = fetchHandle(
      env,
      "alice"
    );

    const [handlePda, handleBump] =
      getHandlePda("alice");

    expect(
      handle.owner.equals(env.alice.publicKey)
    ).to.equal(true);

    expect(handle.bump).to.equal(handleBump);

    const account = getAccount(
        env.svm,
      handlePda
    );

    expect(
      account!.owner.equals(PROGRAM_ID)
    ).to.equal(true);
  });

  // ==========================================
  // VALID HANDLE BOUNDARIES
  // ==========================================

  const validHandles = [
    "abc",
    "abcdefghijklmnop",
    "alice_123",
    "123",
    "a_b",
  ];

  for (const handle of validHandles) {
    it(`accepts valid handle "${handle}"`, async () => {
      const result = await registerHandle(
        env,
        env.alice,
        handle
      );

      assertSuccess(result);

      const profile = fetchProfile(
        env,
        env.alice.publicKey
      );

      expect(profile.handleLen).to.equal(
        Buffer.byteLength(handle)
      );

      const decodedHandle = Buffer.from(
        profile.handle
      )
        .subarray(0, profile.handleLen)
        .toString("utf8");

      expect(decodedHandle).to.equal(handle);
    });
  }

  // ==========================================
  // INVALID HANDLE VALIDATION
  // ==========================================

  const invalidHandles = [
    "",
    "a",
    "ab",
    "abcdefghijklmnopq",
    "Alice",
    "ALICE",
    "alice bob",
    "alice-bob",
    "alice@123",
    "alice!",
    "álîce",
    "alice😀",
  ];

  for (const handle of invalidHandles) {
    it(`rejects invalid handle "${handle}"`, async () => {
      const result = await registerHandle(
        env,
        env.alice,
        handle
      );

      assertFailure(
        result,
        "InvalidHandle"
      );

      const [profilePda] = getProfilePda(
        env.alice.publicKey
      );

      const [handlePda] = getHandlePda(handle);

      // Failed registration must not create
      // either account.
      expect(
        getAccount(env.svm, profilePda)
      ).to.equal(null);

      expect(
        getAccount(env.svm, handlePda)
      ).to.equal(null);
    });
  }

  // ==========================================
  // ONE HANDLE PER WALLET
  // ==========================================

  it("rejects a second handle for the same wallet", async () => {
    assertSuccess(
      await registerHandle(
        env,
        env.alice,
        "alice"
      )
    );

    const result = await registerHandle(
      env,
      env.alice,
      "alice_new"
    );

    assertFailure(result);

    const profile = fetchProfile(
      env,
      env.alice.publicKey
    );

    const originalHandle = Buffer.from(
      profile.handle
    )
      .subarray(0, profile.handleLen)
      .toString("utf8");

    expect(originalHandle).to.equal("alice");

    const [newHandlePda] = getHandlePda(
      "alice_new"
    );

    expect(
      getAccount(env.svm, newHandlePda)
    ).to.equal(null);
  });

  // ==========================================
  // UNIQUE HANDLE OWNERSHIP
  // ==========================================

  it("rejects an existing handle for another wallet", async () => {
    assertSuccess(
      await registerHandle(
        env,
        env.alice,
        "alice"
      )
    );

    const result = await registerHandle(
      env,
      env.bob,
      "alice"
    );

    assertFailure(result);

    const handle = fetchHandle(
      env,
      "alice"
    );

    expect(
      handle.owner.equals(env.alice.publicKey)
    ).to.equal(true);

    const [bobProfilePda] = getProfilePda(
      env.bob.publicKey
    );

    expect(
      getAccount(env.svm, bobProfilePda)
    ).to.equal(null);
  });

  // ==========================================
  // MULTIPLE UNIQUE USERS
  // ==========================================

  it("allows different wallets to register unique handles", async () => {
    assertSuccess(
      await registerHandle(
        env,
        env.alice,
        "alice"
      )
    );

    assertSuccess(
      await registerHandle(
        env,
        env.bob,
        "bob"
      )
    );

    assertSuccess(
      await registerHandle(
        env,
        env.charlie,
        "charlie"
      )
    );

    expect(
      fetchHandle(env, "alice")
        .owner.equals(env.alice.publicKey)
    ).to.equal(true);

    expect(
      fetchHandle(env, "bob")
        .owner.equals(env.bob.publicKey)
    ).to.equal(true);

    expect(
      fetchHandle(env, "charlie")
        .owner.equals(env.charlie.publicKey)
    ).to.equal(true);
  });

  // ==========================================
  // PDA SECURITY
  // ==========================================

  it("rejects an incorrect profile PDA", async () => {
    const fakeProfile = Keypair.generate();

    const [handlePda] = getHandlePda(
      "alice"
    );

    const instruction = await env.program.methods
      .registerHandle("alice")
      .accountsStrict({
        user: env.alice.publicKey,
        profile: fakeProfile.publicKey,
        handleAccount: handlePda,
        systemProgram: SystemProgram.programId,
      })
      .instruction();

    const result = sendTransaction(
      env.svm,
      env.alice,
      [instruction]
    );

    assertFailure(
      result,
      "ConstraintSeeds"
    );

    expect(
      getAccount(env.svm, handlePda)
    ).to.equal(null);
  });

  it("rejects an incorrect handle PDA", async () => {
    const [profilePda] = getProfilePda(
      env.alice.publicKey
    );

    // Derive a valid PDA for a different handle.
    const [wrongHandlePda] = getHandlePda(
      "bob"
    );

    const instruction = await env.program.methods
      .registerHandle("alice")
      .accountsStrict({
        user: env.alice.publicKey,
        profile: profilePda,
        handleAccount: wrongHandlePda,
        systemProgram: SystemProgram.programId,
      })
      .instruction();

    const result = sendTransaction(
      env.svm,
      env.alice,
      [instruction]
    );

    assertFailure(
      result,
      "ConstraintSeeds"
    );

    expect(
      getAccount(env.svm, profilePda)
    ).to.equal(null);

    expect(
      getAccount(env.svm, wrongHandlePda)
    ).to.equal(null);
  });
});