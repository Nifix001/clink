import { expect } from "chai";

import {
  setupTestEnvironment,
  TestEnvironment,
} from "./helpers/setup";

import {
  initializeConfig,
  registerHandle,
  payByHandle,
} from "./helpers/instructions";

import {
  assertSuccess,
  assertFailure,
} from "./helpers/transaction";

import {
  getTokenBalance,
} from "./helpers/token";

import { BN } from "@coral-xyz/anchor";

import { SystemProgram } from "@solana/web3.js";

import { address } from "@solana/kit";

import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";

import {
  createMockMint,
  createTokenAccount,
  mintTokens,
} from "./helpers/token";

import {
  getConfigPda,
  getHandlePda,
} from "./helpers/pda";

import {
  sendTransaction,
} from "./helpers/transaction";

import { USDC_UNIT } from "./helpers/constants";

describe("IX-03: Pay by Handle", () => {
  let env: TestEnvironment;

  beforeEach(async () => {
    env = setupTestEnvironment();

    await initializeConfig(env);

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
  });

  // TC-03.01
  it("successfully pays a registered handle", async () => {
    const amount = 100n * USDC_UNIT;

    const result = await payByHandle(
      env,
      env.alice,
      env.bob.publicKey,
      "bob",
      amount
    );

    assertSuccess(result);
  });

  // TC-03.02
  it("deducts the correct amount from the sender", async () => {
    const amount = 100n * USDC_UNIT;

    const balanceBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    assertSuccess(
      await payByHandle(
        env,
        env.alice,
        env.bob.publicKey,
        "bob",
        amount
      )
    );

    const balanceAfter = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    expect(balanceAfter).to.equal(
      balanceBefore - amount
    );
  });

  // TC-03.03
  it("credits the correct amount to the recipient", async () => {
    const amount = 100n * USDC_UNIT;

    const balanceBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    assertSuccess(
      await payByHandle(
        env,
        env.alice,
        env.bob.publicKey,
        "bob",
        amount
      )
    );

    const balanceAfter = getTokenBalance(
      env.svm,
      env.bobAta
    );

    expect(balanceAfter).to.equal(
      balanceBefore + amount
    );
  });

  // TC-03.05
  it("rejects a zero payment amount", async () => {
    const result = await payByHandle(
      env,
      env.alice,
      env.bob.publicKey,
      "bob",
      0n
    );

    assertFailure(result, "ZeroAmount");
  });

  // TC-03.06
  it("rejects payment to a nonexistent handle", async () => {
    const result = await payByHandle(
      env,
      env.alice,
      env.outsider.publicKey,
      "unknown",
      10n * USDC_UNIT
    );

    assertFailure(result);
  });

  // TC-03.07
  it("rejects payment to oneself", async () => {
    const result = await payByHandle(
      env,
      env.alice,
      env.alice.publicKey,
      "alice",
      10n * USDC_UNIT
    );

    assertFailure(result, "SelfPayment");
  });

  // TC-03.08
  it("rejects payment exceeding the sender balance", async () => {
    const balance = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const result = await payByHandle(
      env,
      env.alice,
      env.bob.publicKey,
      "bob",
      balance + 1n
    );

    assertFailure(result);
  });

  // TC-03.10
  it("rejects a recipient that does not own the handle", async () => {
    const result = await payByHandle(
      env,
      env.alice,
      env.charlie.publicKey,
      "bob",
      10n * USDC_UNIT
    );

    assertFailure(result);
  });

  // TC-03.12
  it("preserves total token balances after payment", async () => {
    const senderBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const recipientBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const totalBefore =
      senderBefore + recipientBefore;

    assertSuccess(
      await payByHandle(
        env,
        env.alice,
        env.bob.publicKey,
        "bob",
        250n * USDC_UNIT
      )
    );

    const senderAfter = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const recipientAfter = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const totalAfter =
      senderAfter + recipientAfter;

    expect(totalAfter).to.equal(totalBefore);
  });

  // TC-03.13
  it("preserves token balances when payment fails", async () => {
    const senderBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const recipientBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const result = await payByHandle(
      env,
      env.alice,
      env.bob.publicKey,
      "bob",
      senderBefore + USDC_UNIT
    );

    assertFailure(result);

    expect(
      getTokenBalance(env.svm, env.aliceAta)
    ).to.equal(senderBefore);

    expect(
      getTokenBalance(env.svm, env.bobAta)
    ).to.equal(recipientBefore);
  });

  // TC-03.14
  it("allows multiple payments to the same handle", async () => {
    const senderBefore = getTokenBalance(
      env.svm,
      env.aliceAta
    );

    const recipientBefore = getTokenBalance(
      env.svm,
      env.bobAta
    );

    const amounts = [
      10n * USDC_UNIT,
      20n * USDC_UNIT,
      30n * USDC_UNIT,
    ];

    for (const amount of amounts) {
      assertSuccess(
        await payByHandle(
          env,
          env.alice,
          env.bob.publicKey,
          "bob",
          amount
        )
      );
    }

    const totalPaid = amounts.reduce(
      (total, amount) => total + amount,
      0n
    );

    expect(
      getTokenBalance(env.svm, env.aliceAta)
    ).to.equal(senderBefore - totalPaid);

    expect(
      getTokenBalance(env.svm, env.bobAta)
    ).to.equal(recipientBefore + totalPaid);
  });

  // TC-03.04
it("automatically creates the recipient ATA if missing", async () => {
  const amount = 100n * USDC_UNIT;

  const recipient = env.outsider;

  assertSuccess(
    await registerHandle(
      env,
      recipient,
      "david"
    )
  );

  const recipientAta = getAssociatedTokenAddressSync(
    env.mint,
    recipient.publicKey
  );

  // Confirm that the recipient has no token account.
  const accountBefore = env.svm.getAccount(
    address(recipientAta.toBase58())
  );

  expect(accountBefore.exists).to.equal(false);

  const senderBefore = getTokenBalance(
    env.svm,
    env.aliceAta
  );

  assertSuccess(
    await payByHandle(
      env,
      env.alice,
      recipient.publicKey,
      "david",
      amount
    )
  );

  // Confirm that the ATA was created.
  const accountAfter = env.svm.getAccount(
    address(recipientAta.toBase58())
  );

  expect(accountAfter.exists).to.equal(true);

  // Confirm the recipient received the correct amount.
  expect(
    getTokenBalance(env.svm, recipientAta)
  ).to.equal(amount);

  // Confirm the sender paid the correct amount.
  expect(
    getTokenBalance(env.svm, env.aliceAta)
  ).to.equal(senderBefore - amount);
});

// TC-03.09
it("rejects payment using an unsupported mint", async () => {
  const amount = 100n * USDC_UNIT;

  // Create a different SPL token mint.
  const wrongMint = createMockMint(
    env.svm,
    env.deployer
  );

  // Create Alice's token account for the wrong mint.
  const wrongSenderAta = createTokenAccount(
    env.svm,
    env.deployer,
    wrongMint,
    env.alice.publicKey
  );

  // Create Bob's token account for the wrong mint.
  const wrongRecipientAta = createTokenAccount(
    env.svm,
    env.deployer,
    wrongMint,
    env.bob.publicKey
  );

  // Give Alice enough of the unsupported token.
  mintTokens(
    env.svm,
    env.deployer,
    wrongMint,
    wrongSenderAta,
    1_000n * USDC_UNIT
  );

  const senderBefore = getTokenBalance(
    env.svm,
    wrongSenderAta
  );

  const recipientBefore = getTokenBalance(
    env.svm,
    wrongRecipientAta
  );

  const result = await payByHandle(
    env,
    env.alice,
    env.bob.publicKey,
    "bob",
    amount,
    wrongMint
  );

  assertFailure(result, "WrongMint");

  // Confirm no unsupported tokens were transferred.
  expect(
    getTokenBalance(env.svm, wrongSenderAta)
  ).to.equal(senderBefore);

  expect(
    getTokenBalance(env.svm, wrongRecipientAta)
  ).to.equal(recipientBefore);
});

// TC-03.11
it("rejects payment from another user's token account", async () => {
  const amount = 100n * USDC_UNIT;

  const [configPda] = getConfigPda();

  const [handlePda] = getHandlePda("bob");

  const aliceBefore = getTokenBalance(
    env.svm,
    env.aliceAta
  );

  const bobBefore = getTokenBalance(
    env.svm,
    env.bobAta
  );

  const charlieBefore = getTokenBalance(
    env.svm,
    env.charlieAta
  );

  // Construct a malicious instruction manually.
  const instruction = await env.program.methods
    .payByHandle(
      "bob",
      new BN(amount.toString())
    )
    .accountsStrict({
      sender: env.alice.publicKey,

      config: configPda,

      handleAccount: handlePda,

      recipient: env.bob.publicKey,

      mint: env.mint,

      // Malicious account substitution.
      senderAta: env.charlieAta,

      recipientAta: env.bobAta,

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

  // Alice's balance remains unchanged.
  expect(
    getTokenBalance(env.svm, env.aliceAta)
  ).to.equal(aliceBefore);

  // Bob receives nothing.
  expect(
    getTokenBalance(env.svm, env.bobAta)
  ).to.equal(bobBefore);

  // Charlie loses nothing.
  expect(
    getTokenBalance(env.svm, env.charlieAta)
  ).to.equal(charlieBefore);
});

});