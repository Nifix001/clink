use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([208u8, 127u8, 21u8, 1u8, 194u8, 190u8, 196u8, 70u8])]
pub struct InitializeConfigInstruction {
    pub accounts: InitializeConfigInstructionAccounts,
    pub data: InitializeConfigInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(InitializeConfigInstructionData)]
#[storage(FuzzAccounts)]
pub struct InitializeConfigInstructionAccounts {
    #[account(mut, signer, address = "5FaER8yXfEujMT7Q7N7BZ8hDdMgh15Vow7LgQpAeiTTy")]
    pub deployer: TridentAccount,

    #[account(mut)]
    pub config: TridentAccount,

    pub mint: TridentAccount,

    #[account(address = "11111111111111111111111111111111")]
    pub system_program: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct InitializeConfigInstructionData {}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for InitializeConfigInstruction {
    type IxAccounts = FuzzAccounts;
}
