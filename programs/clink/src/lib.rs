#![allow(deprecated)]
#![allow(unexpected_cfgs)]

pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ");

#[program]
pub mod clink {
    use super::*;

    // IX-01: Initialize configuration
    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
    ) -> Result<()> {
        ctx.accounts.initialize_config(&ctx.bumps)
    }

    // IX-02: Register handle
    pub fn register_handle(
        ctx: Context<RegisterHandle>,
        handle: String,
    ) -> Result<()> {
        ctx.accounts.register_handle(
            handle,
            &ctx.bumps,
        )
    }

    // IX-03: Pay by handle
    pub fn pay_by_handle(
        ctx: Context<PayByHandle>,
        handle: String,
        amount: u64,
    ) -> Result<()> {
        ctx.accounts.pay_by_handle(
            handle,
            amount,
        )
    }

    // IX-04: Create payment request

    pub fn create_request(
        ctx: Context<CreateRequest>,
        request_id: u64,
        amount: u64,
    ) -> Result<()> {
        ctx.accounts.create_request(
            request_id,
            amount,
            &ctx.bumps,
        )
    }

    // IX-05: Pay request

    pub fn pay_request(
        ctx: Context<PayRequest>,
    ) -> Result<()> {
        ctx.accounts.pay_request()
    }

    // IX-06: Cancel request

    pub fn cancel_request(
        ctx: Context<CancelRequest>,
    ) -> Result<()> {
        ctx.accounts.cancel_request()
    }

    // IX-07: Create savings circle

    pub fn create_circle(
        ctx: Context<CreateCircle>,
        circle_id: u64,
        contribution: u64,
        round_length: i64,
        members: Vec<Pubkey>,
    ) -> Result<()> {
        ctx.accounts.create_circle(
            circle_id,
            contribution,
            round_length,
            members,
            &ctx.bumps,
        )
    }

    // IX-08: Contribute to circle

    pub fn contribute(
        ctx: Context<Contribute>,
    ) -> Result<()> {
        ctx.accounts.contribute()
    }

    // IX-09: Claim savings pot

    pub fn claim_pot(
        ctx: Context<ClaimPot>,
    ) -> Result<()> {
        ctx.accounts.claim_pot()
    }

    // IX-10: Reclaim contribution

    pub fn reclaim_contribution(
        ctx: Context<ReclaimContribution>,
    ) -> Result<()> {
        ctx.accounts.reclaim_contribution()
    }

}

//==============================================================================
// solana program close 5ETp512UqruC3JZmL5QV3myQgU7TEDaQMvSBN6HYVHxG
// ==============================================================================
// Program Id: 8Sfb2T7Mg5hwUgH5cWUkrY9THvfZNYCDjTyUVRGcdcnJ

// Signature: 3hKn5btU4o33yA6KvGxKJUyvhK6sePHQYHWTyUnjdc5KdN1XKtRqxB472TNrgNzhEVudcLbYjdpUTEoMMANhiFbE