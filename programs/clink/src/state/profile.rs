use anchor_lang::prelude::*;

use crate::MAX_HANDLE_LENGTH;

#[account]
#[derive(InitSpace)]
pub struct Profile {
    pub owner: Pubkey,
    pub handle: [u8; MAX_HANDLE_LENGTH],
    pub handle_len: u8,
    pub bump: u8,
}