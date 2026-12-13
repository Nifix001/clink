import { BN } from "@coral-xyz/anchor";

import {
  Keypair,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";

import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";

import { expect } from "chai";

import { DevnetEnvironment } from "./setup";

import {
  getProfilePda,
  getHandlePda,
  getRequestPda,
  getRequestCounterPda,
  getCirclePda,
  getCircleVault,
} from "../../tests/helpers/pda";

const bn = (value: bigint) =>
  new BN(value.toString());

function getAta(
  mint: PublicKey,
  owner: PublicKey
): PublicKey {
  return getAssociatedTokenAddressSync(
    mint,
    owner,
    true,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );
}

function logSignature(
  instruction: string,
  signature: string
): string {
  console.log(`      ${instruction}: ${signature}`);

  return signature;
}

// IX-02
export async function registerHandle(
  env: DevnetEnvironment,
  user: Keypair,
  handle: string
) {
  const [profile] = getProfilePda(user.publicKey);
  const [handleAccount] = getHandlePda(handle);

  const signature = await env.program.methods
    .registerHandle(handle)
    .accountsStrict({
      user: user.publicKey,
      profile,
      handleAccount,
      systemProgram: SystemProgram.programId,
    })
    .signers([user])
    .rpc();

  return logSignature("register_handle", signature);
}

// IX-03
export async function payByHandle(
  env: DevnetEnvironment,
  sender: Keypair,
  recipient: PublicKey,
  handle: string,
  amount: bigint
) {
  const [handleAccount] = getHandlePda(handle);

  const signature = await env.program.methods
    .payByHandle(handle, bn(amount))
    .accountsStrict({
      sender: sender.publicKey,
      config: env.configPda,
      handleAccount,
      recipient,
      mint: env.mint,
      senderAta: getAta(env.mint, sender.publicKey),
      recipientAta: getAta(env.mint, recipient),
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .signers([sender])
    .rpc();

  return logSignature("pay_by_handle", signature);
}

// IX-04
export async function createRequest(
  env: DevnetEnvironment,
  requester: Keypair,
  payer: PublicKey,
  requestId: bigint,
  amount: bigint
) {
  const [request] = getRequestPda(
    requester.publicKey,
    requestId
  );

  const [counter] = getRequestCounterPda(
    requester.publicKey
  );

  const signature = await env.program.methods
    .createRequest(bn(requestId), bn(amount))
    .accountsStrict({
      requester: requester.publicKey,
      payer,
      counter,
      request,
      systemProgram: SystemProgram.programId,
    })
    .signers([requester])
    .rpc();

  return logSignature("create_request", signature);
}

// IX-05
export async function payRequest(
  env: DevnetEnvironment,
  payer: Keypair,
  requester: PublicKey,
  requestId: bigint
) {
  const [request] = getRequestPda(
    requester,
    requestId
  );

  const signature = await env.program.methods
    .payRequest()
    .accountsStrict({
      payer: payer.publicKey,
      requester,
      request,
      config: env.configPda,
      mint: env.mint,
      payerAta: getAta(env.mint, payer.publicKey),
      requesterAta: getAta(env.mint, requester),
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .signers([payer])
    .rpc();

  return logSignature("pay_request", signature);
}

// IX-06
export async function cancelRequest(
  env: DevnetEnvironment,
  requester: Keypair,
  requestId: bigint,
  originalRequester = requester.publicKey
) {
  const [request] = getRequestPda(
    originalRequester,
    requestId
  );

  const signature = await env.program.methods
    .cancelRequest()
    .accountsStrict({
      requester: requester.publicKey,
      request,
    })
    .signers([requester])
    .rpc();

  return logSignature("cancel_request", signature);
}

// IX-07
export async function createCircle(
  env: DevnetEnvironment,
  organiser: Keypair,
  circleId: bigint,
  contribution: bigint,
  roundLength: bigint,
  members: PublicKey[]
) {
  const [circle] = getCirclePda(
    organiser.publicKey,
    circleId
  );

  const circleVault = getCircleVault(
    circle,
    env.mint
  );

  const signature = await env.program.methods
    .createCircle(
      bn(circleId),
      bn(contribution),
      bn(roundLength),
      members
    )
    .accountsStrict({
      organiser: organiser.publicKey,
      config: env.configPda,
      mint: env.mint,
      circle,
      circleVault,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .signers([organiser])
    .rpc();

  return logSignature("create_circle", signature);
}

// IX-08
export async function contribute(
  env: DevnetEnvironment,
  member: Keypair,
  organiser: PublicKey,
  circleId: bigint
) {
  const [circle] = getCirclePda(
    organiser,
    circleId
  );

  const signature = await env.program.methods
    .contribute()
    .accountsStrict({
      member: member.publicKey,
      circle,
      mint: env.mint,
      memberAta: getAta(env.mint, member.publicKey),
      circleVault: getCircleVault(circle, env.mint),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .signers([member])
    .rpc();

  return logSignature("contribute", signature);
}

// IX-09
export async function claimPot(
  env: DevnetEnvironment,
  member: Keypair,
  organiser: PublicKey,
  circleId: bigint
) {
  const [circle] = getCirclePda(
    organiser,
    circleId
  );

  const signature = await env.program.methods
    .claimPot()
    .accountsStrict({
      member: member.publicKey,
      circle,
      mint: env.mint,
      circleVault: getCircleVault(circle, env.mint),
      memberAta: getAta(env.mint, member.publicKey),
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .signers([member])
    .rpc();

  return logSignature("claim_pot", signature);
}

// IX-10
export async function reclaimContribution(
  env: DevnetEnvironment,
  member: Keypair,
  organiser: PublicKey,
  circleId: bigint
) {
  const [circle] = getCirclePda(
    organiser,
    circleId
  );

  const signature = await env.program.methods
    .reclaimContribution()
    .accountsStrict({
      member: member.publicKey,
      circle,
      mint: env.mint,
      circleVault: getCircleVault(circle, env.mint),
      memberAta: getAta(env.mint, member.publicKey),
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .signers([member])
    .rpc();

  return logSignature(
    "reclaim_contribution",
    signature
  );
}

// Account fetchers

export async function fetchProfile(
  env: DevnetEnvironment,
  owner: PublicKey
) {
  const [profile] = getProfilePda(owner);

  return env.program.account.profile.fetch(profile);
}

export async function fetchHandle(
  env: DevnetEnvironment,
  handle: string
) {
  const [handleAccount] = getHandlePda(handle);

  return env.program.account.handle.fetch(
    handleAccount
  );
}

export async function fetchRequest(
  env: DevnetEnvironment,
  requester: PublicKey,
  requestId: bigint
) {
  const [request] = getRequestPda(
    requester,
    requestId
  );

  return env.program.account.request.fetch(request);
}

export async function fetchCircle(
  env: DevnetEnvironment,
  organiser: PublicKey,
  circleId: bigint
) {
  const [circle] = getCirclePda(
    organiser,
    circleId
  );

  return env.program.account.circle.fetch(circle);
}

// Negative test helper

export async function expectFailure(
  action: () => Promise<unknown>,
  expectedError: string | RegExp
): Promise<void> {
  let caught: unknown;

  try {
    await action();
  } catch (error) {
    caught = error;
  }

  expect(
    caught,
    "Expected transaction to fail"
  ).not.to.equal(undefined);

  const error = caught as {
    message?: string;
    logs?: string[];
    error?: {
      errorCode?: {
        code?: string;
      };
    };
  };

  const details = [
    String(caught),
    error.message,
    error.error?.errorCode?.code,
    ...(error.logs || []),
  ].join("\n");

  if (typeof expectedError === "string") {
    expect(details).to.include(expectedError);
  } else {
    expect(details).to.match(expectedError);
  }
}