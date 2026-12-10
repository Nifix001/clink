import { expect } from "chai";

import {
  PublicKey,
} from "@solana/web3.js";

import {
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

import {
  setupTestEnvironment,
  TestEnvironment,
  fetchCircle,
} from "./helpers/setup";

import {
  initializeConfig,
  createCircle,
  contribute,
} from "./helpers/instructions";

import {
  sendTransaction,
  assertSuccess,
  assertFailure,
} from "./helpers/transaction";

import {
  getCirclePda,
  getCircleVault,
} from "./helpers/pda";

import {
  getTokenBalance,
  createMockMint,
  createTokenAccount,
  mintTokens,
} from "./helpers/token";

import {
  getTimestamp,
  setTimestamp,
  advanceTime,
} from "./helpers/clock";

import {
  USDC_UNIT,
  MIN_ROUND_LENGTH,
  SECONDS_PER_DAY,
} from "./helpers/constants";

describe("IX-08: Contribute", () => {
  let env: TestEnvironment;

  let circlePda: PublicKey;
  let circleVault: PublicKey;

  const CIRCLE_ID = 0n;

  const CONTRIBUTION = 100n * USDC_UNIT;

  const ROUND_LENGTH = MIN_ROUND_LENGTH;

  beforeEach(async () => {
    env = setupTestEnvironment();

    await initializeConfig(env);

    const members = [
      env.alice.publicKey,
      env.bob.publicKey,
      env.charlie.publicKey,
    ];

    assertSuccess(
      await createCircle(
        env,
        env.alice,
        CIRCLE_ID,
        CONTRIBUTION,
        ROUND_LENGTH,
        members
      )
    );

    [circlePda] = getCirclePda(
      env.alice.publicKey,
      CIRCLE_ID
    );

    circleVault = getCircleVault(
      circlePda,
      env.mint
    );
  });

  function readCircle() {
    return fetchCircle(
      env,
      env.alice.publicKey,
      CIRCLE_ID
    );
  }

  function vaultBalance(): bigint {
    return getTokenBalance(
      env.svm,
      circleVault
    );
  }

  async function contributeAlice() {
    return assertSuccess(
      await contribute(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      )
    );
  }

  // ==========================================
  // SUCCESSFUL CONTRIBUTIONS
  // ==========================================

  // TC-08.01
  it("allows a circle member to contribute", async () => {
    await contributeAlice();

    expect(vaultBalance()).to.equal(
      CONTRIBUTION
    );
  });

  // TC-08.02
  it("deducts the exact contribution from the member", async () => {
    const balanceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    await contributeAlice();

    expect(
      getTokenBalance(env.svm, env.aliceAta)
    ).to.equal(
      balanceBefore - CONTRIBUTION
    );
  });

  // TC-08.03
  it("credits the exact contribution to the vault", async () => {
    const before = vaultBalance();

    await contributeAlice();

    expect(vaultBalance()).to.equal(
      before + CONTRIBUTION
    );
  });

  // TC-08.04
  it("marks the contributing member as paid", async () => {
    await contributeAlice();

    const circle = readCircle();

    expect(circle.paid[0]).to.equal(true);
  });

  // TC-08.05
  it("does not mark other members as paid", async () => {
    await contributeAlice();

    const circle = readCircle();

    expect(
      circle.paid.slice(0, 3)
    ).to.deep.equal([
      true,
      false,
      false,
    ]);
  });

  // TC-08.06
  it("accepts contributions from multiple members", async () => {
    await contributeAlice();

    assertSuccess(
      await contribute(
        env,
        env.bob,
        env.alice.publicKey,
        CIRCLE_ID
      )
    );

    expect(vaultBalance()).to.equal(
      CONTRIBUTION * 2n
    );

    expect(
      readCircle().paid.slice(0, 3)
    ).to.deep.equal([
      true,
      true,
      false,
    ]);
  });

  // TC-08.07
  it("accepts contributions from all circle members", async () => {
    for (const member of [
      env.alice,
      env.bob,
      env.charlie,
    ]) {
      assertSuccess(
        await contribute(
          env,
          member,
          env.alice.publicKey,
          CIRCLE_ID
        )
      );
    }

    const circle = readCircle();

    expect(
      circle.paid
        .slice(0, circle.memberCount)
        .every(Boolean)
    ).to.equal(true);

    expect(vaultBalance()).to.equal(
      CONTRIBUTION * 3n
    );

    // Contribution must not automatically
    // advance the round.
    expect(circle.round).to.equal(0);

    expect(circle.status).to.deep.equal({
      active: {},
    });
  });

  // ==========================================
  // AUTHORIZATION AND VALIDATION
  // ==========================================

  // TC-08.08
  it("rejects a second contribution in the same round", async () => {
    await contributeAlice();

    const memberBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const vaultBefore = vaultBalance();

    env.svm.expireBlockhash();

    const result = await contribute(
      env,
      env.alice,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "AlreadyPaid");

    expect(
      getTokenBalance(env.svm, env.aliceAta)
    ).to.equal(memberBefore);

    expect(vaultBalance()).to.equal(
      vaultBefore
    );
  });

  // TC-08.09
  it("rejects contributions from non-members", async () => {
    // Give the outsider a valid, funded ATA.
    // This isolates the membership check.
    const outsiderAta = createTokenAccount(
      env.svm,
      env.deployer,
      env.mint,
      env.outsider.publicKey
    );

    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      outsiderAta,
      1_000n * USDC_UNIT
    );

    const balanceBefore = getTokenBalance(
      env.svm,
      outsiderAta
    );

    const result = await contribute(
      env,
      env.outsider,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "NotAMember");

    expect(
      getTokenBalance(env.svm, outsiderAta)
    ).to.equal(balanceBefore);

    expect(vaultBalance()).to.equal(0n);
  });

  // TC-08.10
  it("rejects contributions when the member has insufficient tokens", async () => {
    const expensiveCircleId = 1n;

    const balance = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    assertSuccess(
      await createCircle(
        env,
        env.alice,
        expensiveCircleId,
        balance + USDC_UNIT,
        ROUND_LENGTH,
        [
          env.alice.publicKey,
          env.bob.publicKey,
        ]
      )
    );

    const result = await contribute(
      env,
      env.alice,
      env.alice.publicKey,
      expensiveCircleId
    );

    assertFailure(result);

    const circle = fetchCircle(
      env,
      env.alice.publicKey,
      expensiveCircleId
    );

    expect(circle.paid[0]).to.equal(false);

    expect(
      getTokenBalance(env.svm, env.aliceAta)
    ).to.equal(balance);
  });

  // TC-08.11
  it("rejects contributions using an unsupported mint", async () => {
    const wrongMint = createMockMint(
      env.svm,
      env.deployer
    );

    const wrongMemberAta = createTokenAccount(
      env.svm,
      env.deployer,
      wrongMint,
      env.alice.publicKey
    );

    const wrongVault = createTokenAccount(
      env.svm,
      env.deployer,
      wrongMint,
      circlePda
    );

    mintTokens(
      env.svm,
      env.deployer,
      wrongMint,
      wrongMemberAta,
      1_000n * USDC_UNIT
    );

    const before = getTokenBalance(
      env.svm,
      wrongMemberAta
    );

    const result = await contribute(
      env,
      env.alice,
      env.alice.publicKey,
      CIRCLE_ID,
      wrongMint
    );

    assertFailure(result, "WrongMint");

    expect(
      getTokenBalance(
        env.svm,
        wrongMemberAta
      )
    ).to.equal(before);

    expect(
      getTokenBalance(env.svm, wrongVault)
    ).to.equal(0n);

    expect(vaultBalance()).to.equal(0n);

    expect(readCircle().paid[0]).to.equal(
      false
    );
  });

  // TC-08.12
  it("rejects contributions from another member's token account", async () => {
    const bobBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const instruction = await env.program.methods
      .contribute()
      .accountsStrict({
        member: env.alice.publicKey,
        circle: circlePda,
        mint: env.mint,

        // Unauthorized token account.
        memberAta: env.bobAta,

        circleVault,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();

    const result = sendTransaction(
      env.svm,
      env.alice,
      [instruction]
    );

    assertFailure(result);

    expect(
      getTokenBalance(env.svm, env.bobAta)
    ).to.equal(bobBefore);

    expect(vaultBalance()).to.equal(0n);

    expect(readCircle().paid[0]).to.equal(
      false
    );
  });

  // TC-08.13
  it("rejects contributions directed to an incorrect vault", async () => {
    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const bobBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const instruction = await env.program.methods
      .contribute()
      .accountsStrict({
        member: env.alice.publicKey,
        circle: circlePda,
        mint: env.mint,
        memberAta: env.aliceAta,

        // Substitute Bob's personal ATA
        // for the actual circle vault.
        circleVault: env.bobAta,

        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();

    const result = sendTransaction(
      env.svm,
      env.alice,
      [instruction]
    );

    assertFailure(result);

    expect(
      getTokenBalance(env.svm, env.aliceAta)
    ).to.equal(aliceBefore);

    expect(
      getTokenBalance(env.svm, env.bobAta)
    ).to.equal(bobBefore);

    expect(vaultBalance()).to.equal(0n);

    expect(readCircle().paid[0]).to.equal(
      false
    );
  });

  // ==========================================
  // DEADLINE ENFORCEMENT
  // ==========================================

  // TC-08.14
  it("accepts contributions one second before the deadline", async () => {
    const deadline = BigInt(
      readCircle().roundEndsAt.toString()
    );

    setTimestamp(
      env.svm,
      deadline - 1n
    );

    expect(
      getTimestamp(env.svm)
    ).to.equal(deadline - 1n);

    await contributeAlice();

    expect(readCircle().paid[0]).to.equal(
      true
    );

    expect(vaultBalance()).to.equal(
      CONTRIBUTION
    );
  });

  // TC-08.15
  it("rejects contributions exactly at the deadline", async () => {
    const deadline = BigInt(
      readCircle().roundEndsAt.toString()
    );

    setTimestamp(
      env.svm,
      deadline
    );

    const result = await contribute(
      env,
      env.alice,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "RoundEnded");

    expect(readCircle().paid[0]).to.equal(
      false
    );

    expect(vaultBalance()).to.equal(0n);
  });

  // TC-08.16
  it("rejects contributions after the deadline", async () => {
    advanceTime(
      env.svm,
      ROUND_LENGTH + SECONDS_PER_DAY
    );

    const result = await contribute(
      env,
      env.alice,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "RoundEnded");

    expect(vaultBalance()).to.equal(0n);
  });

  // ==========================================
  // ACCOUNTING AND SECURITY INVARIANTS
  // ==========================================

  // TC-08.17
  it("preserves total token balances during contributions", async () => {
    const tokenAccounts = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
      circleVault,
    ];

    function totalBalance(): bigint {
      return tokenAccounts.reduce(
        (total, ata) =>
          total + getTokenBalance(
            env.svm,
            ata
          ),
        0n
      );
    }

    const before = totalBalance();

    for (const member of [
      env.alice,
      env.bob,
      env.charlie,
    ]) {
      assertSuccess(
        await contribute(
          env,
          member,
          env.alice.publicKey,
          CIRCLE_ID
        )
      );
    }

    expect(totalBalance()).to.equal(before);
  });

  // TC-08.18
  it("preserves circle state after a failed contribution", async () => {
    await contributeAlice();

    const circleBefore = readCircle();

    const vaultBefore = vaultBalance();

    const bobBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const deadline = BigInt(
      circleBefore.roundEndsAt.toString()
    );

    setTimestamp(
      env.svm,
      deadline + 1n
    );

    const result = await contribute(
      env,
      env.bob,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "RoundEnded");

    const circleAfter = readCircle();

    expect(circleAfter.paid).to.deep.equal(
      circleBefore.paid
    );

    expect(circleAfter.round).to.equal(
      circleBefore.round
    );

    expect(circleAfter.status).to.deep.equal(
      circleBefore.status
    );

    expect(vaultBalance()).to.equal(
      vaultBefore
    );

    expect(
      getTokenBalance(env.svm, env.bobAta)
    ).to.equal(bobBefore);
  });

  // TC-08.19
  it("does not count unsolicited vault tokens as member contributions", async () => {
    const donation = 50n * USDC_UNIT;

    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      circleVault,
      donation
    );

    expect(vaultBalance()).to.equal(
      donation
    );

    expect(
      readCircle().paid.every(
        (paid) => paid === false
      )
    ).to.equal(true);

    await contributeAlice();

    expect(vaultBalance()).to.equal(
      donation + CONTRIBUTION
    );

    expect(
      readCircle().paid.slice(0, 3)
    ).to.deep.equal([
      true,
      false,
      false,
    ]);
  });

  // TC-08.20
  it("maintains the vault accounting invariant after every contribution", async () => {
    const donation = 25n * USDC_UNIT;

    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      circleVault,
      donation
    );

    for (const member of [
      env.alice,
      env.bob,
      env.charlie,
    ]) {
      assertSuccess(
        await contribute(
          env,
          member,
          env.alice.publicKey,
          CIRCLE_ID
        )
      );

      const circle = readCircle();

      const paidCount = circle.paid
        .slice(0, circle.memberCount)
        .filter(Boolean)
        .length;

      const accountedBalance =
        BigInt(paidCount) * CONTRIBUTION;

      const actualBalance = vaultBalance();

      expect(
        actualBalance >= accountedBalance
      ).to.equal(true);

      expect(actualBalance).to.equal(
        accountedBalance + donation
      );
    }
  });
});