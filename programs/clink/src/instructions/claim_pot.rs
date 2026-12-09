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
    state::{Circle, CircleStatus},
};

#[derive(Accounts)]
pub struct ClaimPot<'info> {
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

impl<'info> ClaimPot<'info> {
    pub fn claim_pot(&mut self) -> Result<()> {
        self.circle.ensure_active()?;

        require_keys_eq!(
            self.circle.current_recipient(),
            self.member.key(),
            ClinkError::NotYourTurn
        );

        require!(
            self.circle.all_paid(),
            ClinkError::RoundIncomplete
        );

        let amount = self.circle.pot_amount()?;

        require!(
            self.circle_vault.amount >= amount,
            ClinkError::InvalidVaultBalance
        );

        // Store the values used to derive the Circle PDA.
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

        msg!("Pot claimed successfully");
        msg!("Recipient: {}", self.member.key());
        msg!("Amount: {}", amount);
        msg!("Completed round: {}", self.circle.round + 1);

        // Reset all contribution records.
        self.circle.paid = [false; MAX_MEMBERS];

        if self.circle.is_final_round() {
            self.circle.status = CircleStatus::Completed;

            msg!("Savings circle completed");
        } else {
            self.circle.round = self.circle.round
                .checked_add(1)
                .ok_or(ClinkError::Overflow)?;

            self.circle.round_ends_at = Clock::get()?
                .unix_timestamp
                .checked_add(self.circle.round_length)
                .ok_or(ClinkError::Overflow)?;

            msg!("Next round: {}", self.circle.round + 1);
            msg!("Next deadline: {}", self.circle.round_ends_at);
        }

        Ok(())
    }
}