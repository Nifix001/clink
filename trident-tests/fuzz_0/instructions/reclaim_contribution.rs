use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([153u8, 192u8, 216u8, 78u8, 248u8, 141u8, 98u8, 162u8])]
pub struct ReclaimContributionInstruction {
    pub accounts: ReclaimContributionInstructionAccounts,
    pub data: ReclaimContributionInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(ReclaimContributionInstructionData)]
#[storage(FuzzAccounts)]
pub struct ReclaimContributionInstructionAccounts {
    #[account(mut, signer)]
    pub member: TridentAccount,

    #[account(mut)]
    pub circle: TridentAccount,

    pub mint: TridentAccount,

    #[account(mut)]
    pub circle_vault: TridentAccount,

    #[account(mut)]
    pub member_ata: TridentAccount,

    #[account(address = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")]
    pub token_program: TridentAccount,

    #[account(address = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")]
    pub associated_token_program: TridentAccount,

    #[account(address = "11111111111111111111111111111111")]
    pub system_program: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct ReclaimContributionInstructionData {}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for ReclaimContributionInstruction {
    type IxAccounts = FuzzAccounts;
}
