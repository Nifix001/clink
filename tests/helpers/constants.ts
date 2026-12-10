import { PublicKey } from "@solana/web3.js";
import path from "path";

export const PROGRAM_ID = new PublicKey(
  "8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ"
);

export const PROGRAM_PATH = path.resolve(
  __dirname,
  "../../target/deploy/clink.so"
);

// Token configuration
export const USDC_DECIMALS = 6;
export const USDC_UNIT = 1_000_000n;

// Circle configuration
export const MIN_MEMBERS = 2;
export const MAX_MEMBERS = 10;

export const SECONDS_PER_DAY = 86_400n;

export const MIN_ROUND_LENGTH =
  30n * SECONDS_PER_DAY;

export const MAX_ROUND_LENGTH =
  365n * SECONDS_PER_DAY;

// PDA seeds
export const CONFIG_SEED = Buffer.from("config");
export const PROFILE_SEED = Buffer.from("profile");
export const HANDLE_SEED = Buffer.from("handle");
export const REQUEST_SEED = Buffer.from("request");

export const REQUEST_COUNTER_SEED =
  Buffer.from("request_counter");

export const CIRCLE_SEED = Buffer.from("circle");

// Initial simulated SOL balance
export const INITIAL_SOL_BALANCE = 10_000_000_000n;