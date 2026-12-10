import {
  Keypair,
  SystemProgram,
} from "@solana/web3.js";

import { TestEnvironment } from "./setup";

import {
  getConfigPda,
  getProfilePda,
  getHandlePda,
} from "./pda";

import {
  sendTransaction,
  assertSuccess,
} from "./transaction";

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