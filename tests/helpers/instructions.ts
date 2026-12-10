import {
  Keypair,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";
import { BN } from "@coral-xyz/anchor";

import { TestEnvironment } from "./setup";

import {
  getConfigPda,
  getProfilePda,
  getHandlePda,
  getRequestPda,
  getRequestCounterPda,
  getCirclePda,
  getCircleVault,
} from "./pda";


import {
  sendTransaction,
  assertSuccess,
} from "./transaction";

import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";

export async function initializeConfig(
  env: TestEnvironment
) {
  const [configPda] = getConfigPda();

  const instruction = await env.program.methods
    .initializeConfig()
    .accountsStrict({
      deployer: env.deployer.publicKey,
      config: configPda,
      mint: env.mint,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  return assertSuccess(
    sendTransaction(
      env.svm,
      env.deployer,
      [instruction]
    )
  );
}

export async function registerHandle(
  env: TestEnvironment,
  user: Keypair,
  handle: string
) {
  const [profilePda] = getProfilePda(
    user.publicKey
  );

  const [handlePda] = getHandlePda(handle);

  const instruction = await env.program.methods
    .registerHandle(handle)
    .accountsStrict({
      user: user.publicKey,
      profile: profilePda,
      handleAccount: handlePda,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    user,
    [instruction]
  );
}

export async function payByHandle(
  env: TestEnvironment,
  sender: Keypair,
  recipient: PublicKey,
  handle: string,
  amount: bigint,
  mint: PublicKey = env.mint
) {
  const [configPda] = getConfigPda();

  const [handlePda] = getHandlePda(handle);

  const senderAta = getAssociatedTokenAddressSync(
    mint,
    sender.publicKey
  );

  const recipientAta = getAssociatedTokenAddressSync(
    mint,
    recipient
  );

  const instruction = await env.program.methods
    .payByHandle(
      handle,
      new BN(amount.toString())
    )
    .accountsStrict({
      sender: sender.publicKey,
      config: configPda,
      handleAccount: handlePda,
      recipient,
      mint,
      senderAta,
      recipientAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    sender,
    [instruction]
  );
}

export async function createRequest(
  env: TestEnvironment,
  requester: Keypair,
  payer: PublicKey,
  requestId: bigint,
  amount: bigint
) {
  const [requestPda] = getRequestPda(
    requester.publicKey,
    requestId
  );

  const [requestCounterPda] =
    getRequestCounterPda(requester.publicKey);

  const instruction = await env.program.methods
    .createRequest(
      new BN(requestId.toString()),
      new BN(amount.toString())
    )
    .accountsStrict({
      requester: requester.publicKey,
      payer,
      request: requestPda,
      counter: requestCounterPda,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    requester,
    [instruction]
  );
}

export async function payRequest(
  env: TestEnvironment,
  payer: Keypair,
  requester: PublicKey,
  requestId: bigint,
  mint: PublicKey = env.mint
) {
  const [configPda] = getConfigPda();

  const [requestPda] = getRequestPda(
    requester,
    requestId
  );

  const payerAta = getAssociatedTokenAddressSync(
    mint,
    payer.publicKey
  );

  const requesterAta =
    getAssociatedTokenAddressSync(
      mint,
      requester
    );

  const instruction = await env.program.methods
    .payRequest()
    .accountsStrict({
      payer: payer.publicKey,
      requester,
      request: requestPda,
      config: configPda,
      mint,
      payerAta,
      requesterAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram:
        ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    payer,
    [instruction]
  );
}

export async function cancelRequest(
  env: TestEnvironment,
  requester: Keypair,
  requestId: bigint,
  originalRequester: PublicKey = requester.publicKey
) {
  const [requestPda] = getRequestPda(
    originalRequester,
    requestId
  );

  const instruction = await env.program.methods
    .cancelRequest()
    .accountsStrict({
      requester: requester.publicKey,
      request: requestPda,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    requester,
    [instruction]
  );
}

export async function createCircle(
  env: TestEnvironment,
  organiser: Keypair,
  circleId: bigint,
  contribution: bigint,
  roundLength: bigint,
  members: PublicKey[],
  mint: PublicKey = env.mint
) {
  const [configPda] = getConfigPda();

  const [circlePda] = getCirclePda(
    organiser.publicKey,
    circleId
  );

  const circleVault = getCircleVault(
    circlePda,
    mint
  );

  const instruction = await env.program.methods
    .createCircle(
      new BN(circleId.toString()),
      new BN(contribution.toString()),
      new BN(roundLength.toString()),
      members
    )
    .accountsStrict({
      organiser: organiser.publicKey,
      config: configPda,
      mint,
      circle: circlePda,
      circleVault,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram:
        ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    organiser,
    [instruction]
  );
}

export async function contribute(
  env: TestEnvironment,
  member: Keypair,
  organiser: PublicKey,
  circleId: bigint,
  mint: PublicKey = env.mint
) {
  const [circlePda] = getCirclePda(
    organiser,
    circleId
  );

  const circleVault = getCircleVault(
    circlePda,
    mint
  );

  const memberAta = getAssociatedTokenAddressSync(
    mint,
    member.publicKey
  );

  const instruction = await env.program.methods
    .contribute()
    .accountsStrict({
      member: member.publicKey,
      circle: circlePda,
      mint,
      memberAta,
      circleVault,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    member,
    [instruction]
  );
}

export async function claimPot(
  env: TestEnvironment,
  member: Keypair,
  organiser: PublicKey,
  circleId: bigint,
  mint: PublicKey = env.mint
) {
  const [circlePda] = getCirclePda(
    organiser,
    circleId
  );

  const circleVault = getCircleVault(
    circlePda,
    mint
  );

  const memberAta = getAssociatedTokenAddressSync(
    mint,
    member.publicKey
  );

  const instruction = await env.program.methods
    .claimPot()
    .accountsStrict({
      member: member.publicKey,
      circle: circlePda,
      mint,
      circleVault,
      memberAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram:
        ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    member,
    [instruction]
  );
}

export async function fundRound(
  env: TestEnvironment,
  organiser: PublicKey,
  circleId: bigint,
  members: Keypair[]
) {
  for (const member of members) {
    assertSuccess(
      await contribute(
        env,
        member,
        organiser,
        circleId
      )
    );
  }
}

export async function reclaimContribution(
  env: TestEnvironment,
  member: Keypair,
  organiser: PublicKey,
  circleId: bigint,
  mint: PublicKey = env.mint
) {
  const [circlePda] = getCirclePda(
    organiser,
    circleId
  );

  const circleVault = getCircleVault(
    circlePda,
    mint
  );

  const memberAta = getAssociatedTokenAddressSync(
    mint,
    member.publicKey
  );

  const instruction = await env.program.methods
    .reclaimContribution()
    .accountsStrict({
      member: member.publicKey,
      circle: circlePda,
      mint,
      circleVault,
      memberAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram:
        ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  return sendTransaction(
    env.svm,
    member,
    [instruction]
  );
}