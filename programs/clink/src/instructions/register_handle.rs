use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::ClinkError,
    state::{Profile, Handle},
};

#[derive(Accounts)]
#[instruction(handle: String)]
pub struct RegisterHandle<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(
        init,
        payer = user,
        seeds = [
            PROFILE_SEED,
            user.key().as_ref()
        ],
        bump,
        space = 8 + Profile::INIT_SPACE
    )]
    pub profile: Account<'info, Profile>,

    #[account(
        init,
        payer = user,
        seeds = [
            HANDLE_SEED,
            handle.as_bytes()
        ],
        bump,
        space = 8 + Handle::INIT_SPACE
    )]
    pub handle_account: Account<'info, Handle>,

    pub system_program: Program<'info, System>,
}

impl<'info> RegisterHandle<'info> {
    pub fn register_handle(
        &mut self,
        handle: String,
        bumps: &RegisterHandleBumps,
    ) -> Result<()> {
        let bytes = handle.as_bytes();

        require!(
            (MIN_HANDLE_LENGTH..=MAX_HANDLE_LENGTH)
                .contains(&bytes.len()),
            ClinkError::InvalidHandle
        );

        require!(
            bytes.iter().all(|character| {
                character.is_ascii_lowercase()
                    || character.is_ascii_digit()
                    || *character == b'_'
            }),
            ClinkError::InvalidHandle
        );

        let owner = self.user.key();

        let mut padded_handle = [0u8; MAX_HANDLE_LENGTH];

        padded_handle[..bytes.len()]
            .copy_from_slice(bytes);

        self.profile.set_inner(Profile {
            owner,
            handle: padded_handle,
            handle_len: bytes.len() as u8,
            bump: bumps.profile,
        });

        self.handle_account.set_inner(Handle {
            owner,
            bump: bumps.handle_account,
        });

        msg!("Handle registered: {}", handle);
        msg!("Owner: {}", owner);

        Ok(())
    }
}