use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Handle {
    pub owner: Pubkey,
    pub bump: u8,
}
