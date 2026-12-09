use anchor_lang::prelude::*;

use anchor_spl::{
    associated_token::AssociatedToken,
    token::{Mint, Token, TokenAccount},
};

use crate::{
    constants::*,
    error::ClinkError,
    state::{Config, Circle, CircleStatus},
};

#[derive(Accounts)]
#[instruction(circle_id: u64)]
pub struct CreateCircle<'info> {
    #[account(mut)]
    pub organiser: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = mint @ ClinkError::WrongMint
    )]
    pub config: Account<'info, Config>,

    pub mint: Account<'info, Mint>,

    #[account(
        init,
        payer = organiser,
        seeds = [
            CIRCLE_SEED,
            organiser.key().as_ref(),
            &circle_id.to_le_bytes()
        ],
        bump,
        space = 8 + Circle::INIT_SPACE
    )]
    pub circle: Account<'info, Circle>,

    #[account(
        init_if_needed,
        payer = organiser,
        associated_token::mint = mint,
        associated_token::authority = circle,
        associated_token::token_program = token_program
    )]
    pub circle_vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,

    pub associated_token_program:
        Program<'info, AssociatedToken>,

    pub system_program: Program<'info, System>,
}

impl<'info> CreateCircle<'info> {
    pub fn create_circle(
        &mut self,
        circle_id: u64,
        contribution: u64,
        round_length: i64,
        members: Vec<Pubkey>,
        bumps: &CreateCircleBumps,
    ) -> Result<()> {
        require!(
            (MIN_MEMBERS..=MAX_MEMBERS)
                .contains(&members.len()),
            ClinkError::InvalidMemberCount
        );

        require!(
            contribution > 0,
            ClinkError::ZeroAmount
        );

        require!(
            (MIN_ROUND_LENGTH..=MAX_ROUND_LENGTH)
                .contains(&round_length),
            ClinkError::InvalidRoundLength
        );

        // Ensure the total pot cannot overflow.
        contribution
            .checked_mul(members.len() as u64)
            .ok_or(ClinkError::Overflow)?;

        // Check that every member is unique.
        for (index, member) in members.iter().enumerate() {
            require!(
                !members[..index].contains(member),
                ClinkError::DuplicateMember
            );
        }

        let mut member_list = [
            Pubkey::default();
            MAX_MEMBERS
        ];

        member_list[..members.len()]
            .copy_from_slice(&members);

        let current_time = Clock::get()?.unix_timestamp;

        let round_ends_at = current_time
            .checked_add(round_length)
            .ok_or(ClinkError::Overflow)?;

        self.circle.set_inner(Circle {
            organiser: self.organiser.key(),
            circle_id,
            mint: self.mint.key(),
            contribution,
            members: member_list,
            member_count: members.len() as u8,
            paid: [false; MAX_MEMBERS],
            round: 0,
            round_length,
            round_ends_at,
            status: CircleStatus::Active,
            bump: bumps.circle,
        });

        msg!("Savings circle created");
        msg!("Circle ID: {}", circle_id);
        msg!("Member count: {}", members.len());
        msg!("Contribution: {}", contribution);
        msg!("First round deadline: {}", round_ends_at);

        Ok(())
    }
}