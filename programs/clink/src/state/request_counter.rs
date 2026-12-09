use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct RequestCounter {
    pub requester: Pubkey,
    pub next_request_id: u64,
    pub bump: u8,
}