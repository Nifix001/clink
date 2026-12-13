use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([82u8, 33u8, 68u8, 131u8, 32u8, 0u8, 205u8, 95u8])]
pub struct ContributeInstruction {
    pub accounts: ContributeInstructionAccounts,
    pub data: ContributeInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(ContributeInstructionData)]
#[storage(FuzzAccounts)]
pub struct ContributeInstructionAccounts {
    #[account(signer)]
    pub member: TridentAccount,

    #[account(mut)]
    pub circle: TridentAccount,

    pub mint: TridentAccount,

    #[account(mut)]
    pub member_ata: TridentAccount,

    #[account(mut)]
    pub circle_vault: TridentAccount,

    #[account(address = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")]
    pub token_program: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct ContributeInstructionData {}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for ContributeInstruction {
    type IxAccounts = FuzzAccounts;
}
