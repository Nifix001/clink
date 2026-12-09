use anchor_lang::prelude::*;

use crate::{MAX_MEMBERS, error::ClinkError};

#[derive(
    AnchorSerialize,
    AnchorDeserialize,
    Clone,
    Copy,
    PartialEq,
    Eq,
    InitSpace
)]
pub enum CircleStatus {
    Active,
    Completed,
}

#[account]
#[derive(InitSpace)]
pub struct Circle {
    pub organiser: Pubkey,
    pub circle_id: u64,
    pub mint: Pubkey,
    pub contribution: u64,

    pub members: [Pubkey; MAX_MEMBERS],
    pub member_count: u8,

    pub paid: [bool; MAX_MEMBERS],

    // Zero-based round index
    pub round: u8,

    // Duration in seconds
    pub round_length: i64,

    // Unix timestamp
    pub round_ends_at: i64,

    pub status: CircleStatus,
    pub bump: u8,
}

impl Circle {
    pub fn ensure_active(&self) -> Result<()> {
        require!(
            self.status == CircleStatus::Active,
            ClinkError::CircleCompleted
        );

        Ok(())
    }

    pub fn member_index(&self, member: Pubkey) -> Result<usize> {
        self.members[..self.member_count as usize]
            .iter()
            .position(|wallet| *wallet == member)
            .ok_or_else(|| error!(ClinkError::NotAMember))
    }

    pub fn all_paid(&self) -> bool {
        self.paid[..self.member_count as usize]
            .iter()
            .all(|paid| *paid)
    }

    pub fn paid_count(&self) -> usize {
        self.paid[..self.member_count as usize]
            .iter()
            .filter(|paid| **paid)
            .count()
    }

    pub fn pot_amount(&self) -> Result<u64> {
        self.contribution
            .checked_mul(self.member_count as u64)
            .ok_or_else(|| error!(ClinkError::Overflow))
    }

    pub fn accounted_balance(&self) -> Result<u64> {
        self.contribution
            .checked_mul(self.paid_count() as u64)
            .ok_or_else(|| error!(ClinkError::Overflow))
    }

    pub fn current_recipient(&self) -> Pubkey {
        self.members[self.round as usize]
    }

    pub fn is_final_round(&self) -> bool {
        self.round + 1 == self.member_count
    }
}