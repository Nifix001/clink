import { PublicKey } from "@solana/web3.js";

import {
  PROGRAM_ID,
  CONFIG_SEED,
  PROFILE_SEED,
  HANDLE_SEED,
  REQUEST_SEED,
  REQUEST_COUNTER_SEED,
  CIRCLE_SEED,
} from "./constants";

import {
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

export function getConfigPda() {
  return PublicKey.findProgramAddressSync(
    [CONFIG_SEED],
    PROGRAM_ID
  );
}

export function getProfilePda(owner: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [
      PROFILE_SEED,
      owner.toBuffer(),
    ],
    PROGRAM_ID
  );
}

export function getHandlePda(handle: string) {
  return PublicKey.findProgramAddressSync(
    [
      HANDLE_SEED,
      Buffer.from(handle),
    ],
    PROGRAM_ID
  );
}

export function getRequestCounterPda(
  requester: PublicKey
) {
  return PublicKey.findProgramAddressSync(
    [
      REQUEST_COUNTER_SEED,
      requester.toBuffer(),
    ],
    PROGRAM_ID
  );
}

export function getRequestPda(
  requester: PublicKey,
  requestId: bigint
) {
  const requestIdBuffer = Buffer.alloc(8);

  requestIdBuffer.writeBigUInt64LE(requestId);

  return PublicKey.findProgramAddressSync(
    [
      REQUEST_SEED,
      requester.toBuffer(),
      requestIdBuffer,
    ],
    PROGRAM_ID
  );
}

export function getCirclePda(
  organiser: PublicKey,
  circleId: bigint
) {
  const circleIdBuffer = Buffer.alloc(8);

  circleIdBuffer.writeBigUInt64LE(circleId);

  return PublicKey.findProgramAddressSync(
    [
      CIRCLE_SEED,
      organiser.toBuffer(),
      circleIdBuffer,
    ],
    PROGRAM_ID
  );
}

export function getCircleVault(
  circle: PublicKey,
  mint: PublicKey
): PublicKey {
  return getAssociatedTokenAddressSync(
    mint,
    circle,
    true,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );
}