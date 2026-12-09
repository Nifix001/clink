use anchor_lang::prelude::*;

use anchor_spl::token::{
    self,
    Mint,
    Token,
    TokenAccount,
    TransferChecked,
};

use crate::{
    constants::*,
    error::ClinkError,
    state::Circle,
};

#[derive(Accounts)]
pub struct Contribute<'info> {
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
        associated_token::authority = member,
        associated_token::token_program = token_program
    )]
    pub member_ata: Account<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = circle,
        associated_token::token_program = token_program
    )]
    pub circle_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

impl<'info> Contribute<'info> {
    pub fn contribute(&mut self) -> Result<()> {
        self.circle.ensure_active()?;

        let member_index = self.circle.member_index(
            self.member.key()
        )?;

        let current_time = Clock::get()?.unix_timestamp;

        require!(
            current_time < self.circle.round_ends_at,
            ClinkError::RoundEnded
        );

        require!(
            !self.circle.paid[member_index],
            ClinkError::AlreadyPaid
        );

        require!(
            self.circle_vault.amount
                >= self.circle.accounted_balance()?,
            ClinkError::InvalidVaultBalance
        );

        let amount = self.circle.contribution;

        let cpi_accounts = TransferChecked {
            from: self.member_ata.to_account_info(),
            mint: self.mint.to_account_info(),
            to: self.circle_vault.to_account_info(),
            authority: self.member.to_account_info(),
        };

        let cpi_ctx = CpiContext::new(
            self.token_program.to_account_info(),
            cpi_accounts,
        );

        token::transfer_checked(
            cpi_ctx,
            amount,
            self.mint.decimals,
        )?;

        self.circle.paid[member_index] = true;

        msg!("Contribution successful");
        msg!("Member: {}", self.member.key());
        msg!("Round: {}", self.circle.round + 1);
        msg!("Amount: {}", amount);

        Ok(())
    }
}