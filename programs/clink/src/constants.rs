use anchor_lang::prelude::*;

// Replace this with your deployer wallet public key.
pub const DEPLOYER: Pubkey =
    anchor_lang::solana_program::pubkey!(
        "5FaER8yXfEujMT7Q7N7BZ8hDdMgh15Vow7LgQpAeiTTy"
    );

// Handle configuration
pub const MIN_HANDLE_LENGTH: usize = 3;
pub const MAX_HANDLE_LENGTH: usize = 16;

// Savings circle configuration
pub const MIN_MEMBERS: usize = 2;
pub const MAX_MEMBERS: usize = 10;

pub const SECONDS_PER_DAY: i64 = 86_400;

pub const MIN_ROUND_LENGTH: i64 = 30 * SECONDS_PER_DAY;
pub const MAX_ROUND_LENGTH: i64 = 365 * SECONDS_PER_DAY;

// PDA seeds
pub const CONFIG_SEED: &[u8] = b"config";
pub const PROFILE_SEED: &[u8] = b"profile";
pub const HANDLE_SEED: &[u8] = b"handle";
pub const REQUEST_SEED: &[u8] = b"request";
pub const REQUEST_COUNTER_SEED: &[u8] = b"request_counter";
pub const CIRCLE_SEED: &[u8] = b"circle";