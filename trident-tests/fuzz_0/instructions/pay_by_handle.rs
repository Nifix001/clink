use crate::fuzz_accounts::FuzzAccounts;
use crate::types::*;
use borsh::{BorshDeserialize, BorshSerialize};
use trident_fuzz::fuzzing::*;

#[derive(TridentInstruction, Default)]
#[program_id("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ")]
#[discriminator([232u8, 98u8, 226u8, 15u8, 82u8, 167u8, 210u8, 32u8])]
pub struct PayByHandleInstruction {
    pub accounts: PayByHandleInstructionAccounts,
    pub data: PayByHandleInstructionData,
}

/// Instruction Accounts
#[derive(Debug, Clone, TridentAccounts, Default)]
#[instruction_data(PayByHandleInstructionData)]
#[storage(FuzzAccounts)]
pub struct PayByHandleInstructionAccounts {
    #[account(mut, signer)]
    pub sender: TridentAccount,

    pub config: TridentAccount,

    pub handle_account: TridentAccount,

    pub recipient: TridentAccount,

    pub mint: TridentAccount,

    #[account(mut)]
    pub sender_ata: TridentAccount,

    #[account(mut)]
    pub recipient_ata: TridentAccount,

    #[account(address = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")]
    pub token_program: TridentAccount,

    #[account(address = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")]
    pub associated_token_program: TridentAccount,

    #[account(address = "11111111111111111111111111111111")]
    pub system_program: TridentAccount,
}

/// Instruction Data
#[derive(Debug, BorshDeserialize, BorshSerialize, Clone, Default)]
pub struct PayByHandleInstructionData {
    pub handle: String,

    pub amount: u64,
}

/// Implementation of instruction setters for fuzzing
///
/// Provides methods to:
/// - Set instruction data during fuzzing
/// - Configure instruction accounts during fuzzing
/// - (Optional) Set remaining accounts during fuzzing
///
/// Docs: https://ackee.xyz/trident/docs/latest/start-fuzzing/writting-fuzz-test/
impl InstructionHooks for PayByHandleInstruction {
    type IxAccounts = FuzzAccounts;
}
