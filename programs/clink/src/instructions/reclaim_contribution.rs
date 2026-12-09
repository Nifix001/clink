use anchor_lang::prelude::*;

use anchor_spl::{
    associated_token::AssociatedToken,
    token::{
        self,
        Mint,
        Token,
        TokenAccount,
        TransferChecked,
    },
};

use crate::{
    constants::*,
    error::ClinkError,
    state::Circle,
};

#[derive(Accounts)]
pub struct ReclaimContribution<'info> {
    #[account(mut)]
    pub member: Signer<'info>,

    #[account(
        mut,
        seeds = [
            CIRCLE_SEED,
            circle.organiser.as_ref(),
            &circle.circle_id.to_le_bytes()
        ],
        bump = circle.bump,
        has_one = mint @ ClinkError::WrongMint
    )]
    pub circle: Account<'info, Circle>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = circle,
        associated_token::token_program = token_program
    )]
    pub circle_vault: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = member,
        associated_token::mint = mint,
        associated_token::authority = member,
        associated_token::token_program = token_program
    )]
    pub member_ata: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,

    pub associated_token_program:
        Program<'info, AssociatedToken>,

    pub system_program: Program<'info, System>,
}

impl<'info> ReclaimContribution<'info> {
    pub fn reclaim_contribution(&mut self) -> Result<()> {
        self.circle.ensure_active()?;

        let member_index = self.circle.member_index(
            self.member.key()
        )?;

        let current_time = Clock::get()?.unix_timestamp;

        require!(
            current_time >= self.circle.round_ends_at,
            ClinkError::RoundNotEnded
        );

        require!(
            !self.circle.all_paid(),
            ClinkError::RoundComplete
        );

        require!(
            self.circle.paid[member_index],
            ClinkError::NotPaid
        );

        require!(
            self.circle_vault.amount
                >= self.circle.accounted_balance()?,
            ClinkError::InvalidVaultBalance
        );

        let amount = self.circle.contribution;

        let organiser = self.circle.organiser;
        let circle_id = self.circle.circle_id.to_le_bytes();
        let bump = [self.circle.bump];

        let seeds: &[&[u8]] = &[
            CIRCLE_SEED,
            organiser.as_ref(),
            &circle_id,
            &bump,
        ];

        let signer_seeds = &[seeds];

        let cpi_accounts = TransferChecked {
            from: self.circle_vault.to_account_info(),
            mint: self.mint.to_account_info(),
            to: self.member_ata.to_account_info(),
            authority: self.circle.to_account_info(),
        };

        let cpi_ctx = CpiContext::new_with_signer(
            self.token_program.to_account_info(),
            cpi_accounts,
            signer_seeds,
        );

        token::transfer_checked(
            cpi_ctx,
            amount,
            self.mint.decimals,
        )?;

        // Prevent the member from reclaiming twice.
        self.circle.paid[member_index] = false;

        msg!("Contribution reclaimed successfully");
        msg!("Member: {}", self.member.key());
        msg!("Amount: {}", amount);

        Ok(())
    }
}