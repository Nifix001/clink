import { expect } from "chai";

import {
  Keypair,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";

import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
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
  claimPot,
  fundRound,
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
  MAX_MEMBERS,
} from "./helpers/constants";

describe("IX-09: Claim Pot", () => {
  let env: TestEnvironment;

  let circlePda: PublicKey;
  let circleVault: PublicKey;

  let members: Keypair[];

  const CIRCLE_ID = 0n;

  const CONTRIBUTION = 100n * USDC_UNIT;

  const ROUND_LENGTH = MIN_ROUND_LENGTH;

  const POT_AMOUNT = CONTRIBUTION * 3n;

  beforeEach(async () => {
    env = setupTestEnvironment();

    await initializeConfig(env);

    members = [
      env.alice,
      env.bob,
      env.charlie,
    ];

    assertSuccess(
      await createCircle(
        env,
        env.alice,
        CIRCLE_ID,
        CONTRIBUTION,
        ROUND_LENGTH,
        members.map(
          (member) => member.publicKey
        )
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

  async function fundCurrentRound() {
    await fundRound(
      env,
      env.alice.publicKey,
      CIRCLE_ID,
      members
    );
  }

  async function claimAs(member: Keypair) {
    return assertSuccess(
      await claimPot(
        env,
        member,
        env.alice.publicKey,
        CIRCLE_ID
      )
    );
  }

  async function completeCircle() {
    for (const recipient of members) {
      // Ensure repeated contribution instructions
      // have different transaction signatures.
      env.svm.expireBlockhash();

      await fundCurrentRound();

      await claimAs(recipient);
    }
  }

  // ==========================================
  // SUCCESSFUL POT CLAIMS
  // ==========================================

  // TC-09.01
  it("allows the designated recipient to claim a funded pot", async () => {
    await fundCurrentRound();

    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    await claimAs(env.alice);
  });

  // TC-09.02
  it("credits the exact pot amount to the recipient", async () => {
    await fundCurrentRound();

    const balanceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    await claimAs(env.alice);

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(
      balanceBefore + POT_AMOUNT
    );
  });

  // TC-09.03
  it("deducts the exact pot amount from the vault", async () => {
    await fundCurrentRound();

    const vaultBefore = vaultBalance();

    await claimAs(env.alice);

    expect(vaultBalance()).to.equal(
      vaultBefore - POT_AMOUNT
    );

    expect(vaultBalance()).to.equal(0n);
  });

  // TC-09.04
  it("resets all contribution flags after a successful claim", async () => {
    await fundCurrentRound();

    expect(
      readCircle().paid.slice(0, 3)
    ).to.deep.equal([
      true,
      true,
      true,
    ]);

    await claimAs(env.alice);

    expect(
      readCircle().paid
    ).to.deep.equal(
      Array(MAX_MEMBERS).fill(false)
    );
  });

  // TC-09.05
  it("advances the circle to the next recipient", async () => {
    await fundCurrentRound();

    await claimAs(env.alice);

    const circle = readCircle();

    expect(circle.round).to.equal(1);

    expect(circle.status).to.deep.equal({
      active: {},
    });

    expect(
      circle.members[circle.round].equals(
        env.bob.publicKey
      )
    ).to.equal(true);
  });

  // TC-09.06
  it("sets the next deadline relative to the claim timestamp", async () => {
    await fundCurrentRound();

    const previousDeadline = BigInt(
      readCircle().roundEndsAt.toString()
    );

    advanceTime(
      env.svm,
      5n * SECONDS_PER_DAY
    );

    const claimTimestamp = getTimestamp(
      env.svm
    );

    await claimAs(env.alice);

    const newDeadline = BigInt(
      readCircle().roundEndsAt.toString()
    );

    expect(newDeadline).to.equal(
      claimTimestamp + ROUND_LENGTH
    );

    expect(newDeadline).to.equal(
      previousDeadline +
        5n * SECONDS_PER_DAY
    );
  });

  // ==========================================
  // AUTHORIZATION AND ROUND VALIDATION
  // ==========================================

  // TC-09.07
  it("rejects claiming an incomplete pot", async () => {
    assertSuccess(
      await contribute(
        env,
        env.alice,
        env.alice.publicKey,
        CIRCLE_ID
      )
    );

    const vaultBefore = vaultBalance();

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const result = await claimPot(
      env,
      env.alice,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "RoundIncomplete");

    expect(vaultBalance()).to.equal(
      vaultBefore
    );

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(aliceBefore);

    expect(readCircle().round).to.equal(0);

    expect(
      readCircle().paid.slice(0, 3)
    ).to.deep.equal([
      true,
      false,
      false,
    ]);
  });

  // TC-09.08
  it("rejects a member whose payout turn has not arrived", async () => {
    await fundCurrentRound();

    const bobBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const result = await claimPot(
      env,
      env.bob,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "NotYourTurn");

    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    expect(
      getTokenBalance(
        env.svm,
        env.bobAta
      )
    ).to.equal(bobBefore);

    expect(readCircle().round).to.equal(0);
  });

  // TC-09.09
  it("rejects a claim by a non-member", async () => {
    await fundCurrentRound();

    const outsiderAta = createTokenAccount(
      env.svm,
      env.deployer,
      env.mint,
      env.outsider.publicKey
    );

    const result = await claimPot(
      env,
      env.outsider,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result);

    expect(
      getTokenBalance(
        env.svm,
        outsiderAta
      )
    ).to.equal(0n);

    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    expect(readCircle().round).to.equal(0);
  });

  // TC-09.10
  it("prevents the previous recipient from claiming twice", async () => {
    await fundCurrentRound();

    await claimAs(env.alice);

    env.svm.expireBlockhash();

    // Fund Bob's round to isolate the
    // recipient authorization check.
    await fundCurrentRound();

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const result = await claimPot(
      env,
      env.alice,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "NotYourTurn");

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(aliceBefore);

    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    expect(readCircle().round).to.equal(1);
  });

  // ==========================================
  // DEADLINE BEHAVIOUR
  // ==========================================

  // TC-09.11
  it("allows a fully funded pot to be claimed before the deadline", async () => {
    await fundCurrentRound();

    const deadline = BigInt(
      readCircle().roundEndsAt.toString()
    );

    setTimestamp(
      env.svm,
      deadline - 1n
    );

    await claimAs(env.alice);

    expect(readCircle().round).to.equal(1);

    expect(vaultBalance()).to.equal(0n);
  });

  // TC-09.12
  it("allows a fully funded pot to be claimed exactly at the deadline", async () => {
    await fundCurrentRound();

    const deadline = BigInt(
      readCircle().roundEndsAt.toString()
    );

    setTimestamp(
      env.svm,
      deadline
    );

    await claimAs(env.alice);

    expect(readCircle().round).to.equal(1);

    expect(vaultBalance()).to.equal(0n);
  });

  // TC-09.13
  it("allows a fully funded pot to be claimed after the deadline", async () => {
    await fundCurrentRound();

    const deadline = BigInt(
      readCircle().roundEndsAt.toString()
    );

    setTimestamp(
      env.svm,
      deadline + 7n * SECONDS_PER_DAY
    );

    const claimTimestamp = getTimestamp(
      env.svm
    );

    await claimAs(env.alice);

    const circle = readCircle();

    expect(circle.round).to.equal(1);

    expect(
      BigInt(circle.roundEndsAt.toString())
    ).to.equal(
      claimTimestamp + ROUND_LENGTH
    );

    expect(vaultBalance()).to.equal(0n);
  });

  // ==========================================
  // MINT AND TOKEN ACCOUNT SECURITY
  // ==========================================

  // TC-09.14
  it("rejects claiming a pot using an incorrect mint", async () => {
    await fundCurrentRound();

    const wrongMint = createMockMint(
      env.svm,
      env.deployer
    );

    const wrongVault = createTokenAccount(
      env.svm,
      env.deployer,
      wrongMint,
      circlePda
    );

    const wrongRecipientAta =
      createTokenAccount(
        env.svm,
        env.deployer,
        wrongMint,
        env.alice.publicKey
      );

    mintTokens(
      env.svm,
      env.deployer,
      wrongMint,
      wrongVault,
      POT_AMOUNT
    );

    const result = await claimPot(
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
        wrongVault
      )
    ).to.equal(POT_AMOUNT);

    expect(
      getTokenBalance(
        env.svm,
        wrongRecipientAta
      )
    ).to.equal(0n);

    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    expect(readCircle().round).to.equal(0);
  });

  // TC-09.15
  it("rejects redirecting a pot to an unauthorized token account", async () => {
    await fundCurrentRound();

    const bobBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const instruction = await env.program.methods
      .claimPot()
      .accountsStrict({
        member: env.alice.publicKey,
        circle: circlePda,
        mint: env.mint,
        circleVault,

        // Unauthorized payout destination.
        memberAta: env.bobAta,

        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram:
          ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();

    const result = sendTransaction(
      env.svm,
      env.alice,
      [instruction]
    );

    assertFailure(result);

    expect(
      getTokenBalance(
        env.svm,
        env.bobAta
      )
    ).to.equal(bobBefore);

    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    expect(readCircle().round).to.equal(0);
  });

  // TC-09.16
  it("rejects substituting another circle's vault", async () => {
    await fundCurrentRound();

    const otherCircleId = 1n;

    assertSuccess(
      await createCircle(
        env,
        env.alice,
        otherCircleId,
        CONTRIBUTION,
        ROUND_LENGTH,
        members.map(
          (member) => member.publicKey
        )
      )
    );

    await fundRound(
      env,
      env.alice.publicKey,
      otherCircleId,
      members
    );

    const [otherCirclePda] = getCirclePda(
      env.alice.publicKey,
      otherCircleId
    );

    const otherVault = getCircleVault(
      otherCirclePda,
      env.mint
    );

    const instruction = await env.program.methods
      .claimPot()
      .accountsStrict({
        member: env.alice.publicKey,
        circle: circlePda,
        mint: env.mint,

        // Substitute another funded vault.
        circleVault: otherVault,

        memberAta: env.aliceAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram:
          ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();

    const result = sendTransaction(
      env.svm,
      env.alice,
      [instruction]
    );

    assertFailure(result);

    expect(
      getTokenBalance(
        env.svm,
        otherVault
      )
    ).to.equal(POT_AMOUNT);

    expect(vaultBalance()).to.equal(
      POT_AMOUNT
    );

    expect(readCircle().round).to.equal(0);

    expect(
      fetchCircle(
        env,
        env.alice.publicKey,
        otherCircleId
      ).round
    ).to.equal(0);
  });

  // ==========================================
  // ACCOUNTING INVARIANTS
  // ==========================================

  // TC-09.17
  it("pays only the recorded pot and preserves unsolicited donations", async () => {
    const donation = 50n * USDC_UNIT;

    mintTokens(
      env.svm,
      env.deployer,
      env.mint,
      circleVault,
      donation
    );

    await fundCurrentRound();

    expect(vaultBalance()).to.equal(
      POT_AMOUNT + donation
    );

    const aliceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    await claimAs(env.alice);

    expect(
      getTokenBalance(
        env.svm,
        env.aliceAta
      )
    ).to.equal(
      aliceBefore + POT_AMOUNT
    );

    expect(vaultBalance()).to.equal(
      donation
    );

    expect(
      readCircle().paid.every(
        (paid) => paid === false
      )
    ).to.equal(true);
  });

  // TC-09.18
  it("preserves total token balances during a pot claim", async () => {
    await fundCurrentRound();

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

    const bobBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const charlieBefore = getTokenBalance(
      env.svm,
      env.charlieAta
    );

    await claimAs(env.alice);

    expect(totalBalance()).to.equal(before);

    expect(
      getTokenBalance(
        env.svm,
        env.bobAta
      )
    ).to.equal(bobBefore);

    expect(
      getTokenBalance(
        env.svm,
        env.charlieAta
      )
    ).to.equal(charlieBefore);
  });

  // ==========================================
  // CIRCLE COMPLETION
  // ==========================================

  // TC-09.19
  it("marks the circle as completed after the final payout", async () => {
    const initialBalances = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ].map(
      (ata) => getTokenBalance(env.svm, ata)
    );

    await completeCircle();

    const circle = readCircle();

    expect(circle.status).to.deep.equal({
      completed: {},
    });

    // Final round remains at index 2.
    expect(circle.round).to.equal(2);

    expect(
      circle.paid.every(
        (paid) => paid === false
      )
    ).to.equal(true);

    expect(vaultBalance()).to.equal(0n);

    const finalBalances = [
      env.aliceAta,
      env.bobAta,
      env.charlieAta,
    ].map(
      (ata) => getTokenBalance(env.svm, ata)
    );

    expect(finalBalances).to.deep.equal(
      initialBalances
    );
  });

  // TC-09.20
  it("rejects further claims after circle completion", async () => {
    await completeCircle();

    env.svm.expireBlockhash();

    const charlieBefore = getTokenBalance(
      env.svm,
      env.charlieAta
    );

    const result = await claimPot(
      env,
      env.charlie,
      env.alice.publicKey,
      CIRCLE_ID
    );

    assertFailure(result, "CircleCompleted");

    expect(
      getTokenBalance(
        env.svm,
        env.charlieAta
      )
    ).to.equal(charlieBefore);

    expect(vaultBalance()).to.equal(0n);

    expect(
      readCircle().status
    ).to.deep.equal({
      completed: {},
    });
  });
});