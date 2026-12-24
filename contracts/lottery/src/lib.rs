#![no_std]
//! No-loss savings lottery on Stellar.
//!
//! Users deposit USDC. The contract supplies all deposits to a Blend lending pool and tracks
//! each user's principal. The interest the pool earns (position value minus total principal)
//! is the prize pot. `draw` withdraws only that pot and pays it to one depositor chosen with
//! probability proportional to their deposit **times how long it was held since the previous
//! draw** (time-weighted, so a deposit made just before a draw barely counts). Principal is never
//! used for prizes.
//!
//! Caveats (also shown to users in the UI):
//! - "No-loss" depends on the Blend pool staying solvent and liquid.
//! - The winner is picked from `sha256(admin secret || host PRNG)` when the admin has committed
//!   to a secret (see RANDOMNESS.md), otherwise from the host PRNG alone after a grace period.
//!   Both are fine for a demo; neither is secure randomness for large prizes.

mod blend;

use blend::{BlendPoolClient, Request, RATE_SCALAR, REQUEST_SUPPLY, REQUEST_WITHDRAW};
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contracterror, contractevent, contractimpl, contracttype, token, vec, Address, Bytes,
    BytesN, Env, IntoVal, Symbol, Vec,
};

/// Keep a little yield in the pool to cover Blend's round-down/round-up on bToken conversion.
const PRIZE_BUFFER: i128 = 1_000;
/// `draw` loops over all depositors, so the set is capped.
const MAX_DEPOSITORS: u32 = 300;
/// Default seconds after a draw becomes due before anyone may settle without the admin secret.
const DEFAULT_FALLBACK_GRACE: u64 = 600;
/// Smallest deposit (1 USDC, 7 decimals). Also the smallest balance a partial withdrawal may leave.
/// Raises the cost of filling the depositor list with dust accounts.
const MIN_DEPOSIT: i128 = 10_000_000;
/// Bounds on admin settings, so a compromised admin cannot freeze or spam draws.
const MIN_DRAW_INTERVAL: u64 = 60;
const MAX_DRAW_INTERVAL: u64 = 30 * 86_400;
const MIN_FALLBACK_GRACE: u64 = 60;
const MAX_FALLBACK_GRACE: u64 = 86_400;

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const TTL_BUMP: u32 = 60 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    InsufficientBalance = 2,
    Paused = 3,
    DrawNotReady = 4,
    NoPrize = 5,
    NoDepositors = 6,
    TooManyDepositors = 7,
    ReserveDisabled = 8,
    Overflow = 9,
    /// The revealed secret does not match the commitment (or none was committed).
    BadReveal = 10,
    /// Settling without the secret is not allowed yet: wait for the fallback grace period.
    RevealPending = 11,
    DepositCapReached = 12,
    NoPendingAdmin = 13,
    /// Every depositor's time-weighted share is zero (all deposits were made in this very second).
    NoEligibleDepositors = 14,
    /// Deposits must be at least `MIN_DEPOSIT`.
    BelowMinimum = 15,
    /// A partial withdrawal may not leave less than `MIN_DEPOSIT`; withdraw everything instead.
    DustLeft = 16,
    /// A setting is outside its allowed range.
    InvalidSetting = 17,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Usdc,
    Pool,
    ReserveIndex,
    Paused,
    TotalPrincipal,
    DrawInterval,
    LastDraw,
    Round,
    Depositors,
    Balance(Address),
    RoundResult(u32),
    Commitment,
    FallbackGrace,
    DepositCap,
    PendingAdmin,
    Keeper,
}

/// One depositor's principal plus the accumulator behind their time-weighted odds. Stored under
/// `Balance(user)` so the draw reads one entry per depositor.
///
/// weight over the current window `[LastDraw, now]` = balance x seconds held in that window.
/// `acc` is that sum up to `ts`; `win` is the `LastDraw` value `acc` belongs to. If `win` is stale
/// (a draw happened since), the balance has been constant since before the window started.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
struct Position {
    balance: i128,
    acc: u128,
    ts: u64,
    win: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RoundResult {
    pub winner: Address,
    pub amount: i128,
    pub timestamp: u64,
    /// True if the admin's committed secret was mixed into the draw; false for the host-PRNG fallback.
    pub committed: bool,
}

#[contractevent]
pub struct Deposited {
    #[topic]
    pub user: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Withdrawn {
    #[topic]
    pub user: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Drawn {
    #[topic]
    pub round: u32,
    pub winner: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Committed {
    pub commitment: BytesN<32>,
}

#[contract]
pub struct NoLossLottery;

#[contractimpl]
impl NoLossLottery {
    /// `usdc` is the token the Blend pool lends; `pool` is the Blend pool. `draw_interval` is
    /// the minimum number of seconds between draws. `keeper` may only commit draw secrets; the
    /// admin holds every other privileged function (and can replace the keeper).
    pub fn __constructor(
        env: Env,
        admin: Address,
        usdc: Address,
        pool: Address,
        draw_interval: u64,
        keeper: Address,
    ) -> Result<(), Error> {
        if !(MIN_DRAW_INTERVAL..=MAX_DRAW_INTERVAL).contains(&draw_interval) {
            return Err(Error::InvalidSetting);
        }
        let reserve = BlendPoolClient::new(&env, &pool).get_reserve(&usdc);
        if !reserve.config.enabled {
            return Err(Error::ReserveDisabled);
        }
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Keeper, &keeper);
        s.set(&DataKey::Usdc, &usdc);
        s.set(&DataKey::Pool, &pool);
        s.set(&DataKey::ReserveIndex, &reserve.config.index);
        s.set(&DataKey::Paused, &false);
        s.set(&DataKey::TotalPrincipal, &0_i128);
        s.set(&DataKey::DrawInterval, &draw_interval);
        s.set(&DataKey::LastDraw, &env.ledger().timestamp());
        s.set(&DataKey::Round, &0_u32);
        Ok(())
    }

    /// Deposit `amount` USDC (7 decimals). Funds go straight into the Blend pool.
    pub fn deposit(env: Env, user: Address, amount: i128) -> Result<(), Error> {
        user.require_auth();
        bump_instance(&env);
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if amount < MIN_DEPOSIT {
            return Err(Error::BelowMinimum);
        }
        if get_paused(&env) {
            return Err(Error::Paused);
        }
        let cap: i128 = env.storage().instance().get(&DataKey::DepositCap).unwrap_or(i128::MAX);
        let new_total = get_total_principal(&env)
            .checked_add(amount)
            .ok_or(Error::Overflow)?;
        if new_total > cap {
            return Err(Error::DepositCapReached);
        }

        let this = env.current_contract_address();
        let usdc = get_usdc(&env);
        let pool = get_pool(&env);

        let mut pos = get_position(&env, &user);
        if pos.balance == 0 {
            let mut depositors = get_depositors(&env);
            if depositors.len() >= MAX_DEPOSITORS {
                return Err(Error::TooManyDepositors);
            }
            depositors.push_back(user.clone());
            set_depositors(&env, &depositors);
        }

        // user -> this contract
        token::Client::new(&env, &usdc).transfer(&user, &this, &amount);

        // this contract -> Blend pool. The pool pulls the tokens from us (we are the spender),
        // so we pre-authorize that nested `transfer` call.
        env.authorize_as_current_contract(vec![
            &env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: usdc.clone(),
                    fn_name: Symbol::new(&env, "transfer"),
                    args: (this.clone(), pool.clone(), amount).into_val(&env),
                },
                sub_invocations: vec![&env],
            }),
        ]);
        BlendPoolClient::new(&env, &pool).submit(
            &this,
            &this,
            &this,
            &vec![
                &env,
                Request {
                    request_type: REQUEST_SUPPLY,
                    address: usdc,
                    amount,
                },
            ],
        );

        touch(&env, &mut pos);
        pos.balance += amount;
        set_position(&env, &user, &pos);
        set_total_principal(&env, get_total_principal(&env) + amount);
        Deposited { user, amount }.publish(&env);
        Ok(())
    }

    /// Withdraw up to `amount` of the caller's principal. Always allowed, even when paused.
    pub fn withdraw(env: Env, user: Address, amount: i128) -> Result<(), Error> {
        user.require_auth();
        bump_instance(&env);
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let mut pos = get_position(&env, &user);
        if amount > pos.balance {
            return Err(Error::InsufficientBalance);
        }
        touch(&env, &mut pos);
        pos.balance -= amount;
        if pos.balance > 0 && pos.balance < MIN_DEPOSIT {
            return Err(Error::DustLeft);
        }

        // Update our books before the external call.
        set_position(&env, &user, &pos);
        set_total_principal(&env, get_total_principal(&env) - amount);
        if pos.balance == 0 {
            remove_depositor(&env, &user);
        }

        let this = env.current_contract_address();
        BlendPoolClient::new(&env, &get_pool(&env)).submit(
            &this,
            &this,
            &user,
            &vec![
                &env,
                Request {
                    request_type: REQUEST_WITHDRAW,
                    address: get_usdc(&env),
                    amount,
                },
            ],
        );
        Withdrawn { user, amount }.publish(&env);
        Ok(())
    }

    /// Keeper only. Commit to a secret for the next draw: `commitment = sha256(secret)`.
    /// A new commitment replaces any earlier unused one. Cleared by the next draw.
    pub fn commit_draw(env: Env, commitment: BytesN<32>) {
        get_keeper(&env).require_auth();
        bump_instance(&env);
        env.storage().instance().set(&DataKey::Commitment, &commitment);
        Committed { commitment }.publish(&env);
    }

    /// Anyone may call. Withdraws the accrued yield from Blend and pays it to one depositor,
    /// chosen with probability proportional to their deposit. Returns the winner.
    ///
    /// `Some(secret)`: must hash to the admin's commitment; the winning ticket is
    /// `sha256(secret || host PRNG)`. `None`: host PRNG only, allowed once `fallback_grace`
    /// seconds have passed since the draw became due. It only ever pays `prize_pot()`.
    pub fn draw(env: Env, secret: Option<BytesN<32>>) -> Result<Address, Error> {
        bump_instance(&env);

        let now = env.ledger().timestamp();
        let interval: u64 = env.storage().instance().get(&DataKey::DrawInterval).unwrap();
        let last: u64 = env.storage().instance().get(&DataKey::LastDraw).unwrap();
        let due = last.saturating_add(interval);
        if now < due {
            return Err(Error::DrawNotReady);
        }
        if get_paused(&env) {
            return Err(Error::Paused);
        }

        let prize = Self::prize_pot(env.clone())?;
        if prize <= 0 {
            return Err(Error::NoPrize);
        }

        if get_total_principal(&env) <= 0 {
            return Err(Error::NoDepositors);
        }
        let committed = secret.is_some();
        match &secret {
            Some(secret) => {
                let stored: BytesN<32> = env
                    .storage()
                    .instance()
                    .get(&DataKey::Commitment)
                    .ok_or(Error::BadReveal)?;
                if env.crypto().sha256(&Bytes::from(secret.clone())).to_bytes() != stored {
                    return Err(Error::BadReveal);
                }
            }
            None => {
                if now < due.saturating_add(get_fallback_grace(&env)) {
                    return Err(Error::RevealPending);
                }
            }
        }
        env.storage().instance().remove(&DataKey::Commitment);

        // Time-weighted odds: each depositor's weight is balance x seconds held since the last
        // draw. Walk every depositor (not just up to the winner): each balance's lifetime is
        // extended here, so entries of active depositors cannot be archived while draws happen.
        let depositors = get_depositors(&env);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Depositors, TTL_THRESHOLD, TTL_BUMP);
        let (weights, total_weight) = weights_now(&env, &depositors, true);
        if total_weight == 0 {
            return Err(Error::NoEligibleDepositors);
        }
        let ticket: u128 = match secret {
            Some(secret) => {
                let mut buf = Bytes::from(secret);
                let host: u64 = env.prng().gen();
                buf.extend_from_array(&host.to_be_bytes());
                let digest = env.crypto().sha256(&buf).to_array();
                let mut word = [0_u8; 16];
                word.copy_from_slice(&digest[..16]);
                // Modulo bias is below total_weight / 2^128 (negligible).
                u128::from_be_bytes(word) % total_weight
            }
            None => {
                let hi: u64 = env.prng().gen();
                let lo: u64 = env.prng().gen();
                ((u128::from(hi) << 64) | u128::from(lo)) % total_weight
            }
        };
        let mut cumulative: u128 = 0;
        let mut winner: Option<Address> = None;
        for (i, d) in depositors.iter().enumerate() {
            cumulative += weights.get(i as u32).unwrap_or(0);
            if ticket < cumulative {
                winner = Some(d);
                break;
            }
        }
        let winner = winner.ok_or(Error::NoEligibleDepositors)?;

        let round: u32 = env.storage().instance().get(&DataKey::Round).unwrap();
        let round = round + 1;
        env.storage().instance().set(&DataKey::Round, &round);
        env.storage().instance().set(&DataKey::LastDraw, &now);
        let result = RoundResult {
            winner: winner.clone(),
            amount: prize,
            timestamp: now,
            committed,
        };
        let key = DataKey::RoundResult(round);
        env.storage().persistent().set(&key, &result);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);

        // Pay out: withdraw only the prize from the pool, straight to the winner.
        let this = env.current_contract_address();
        BlendPoolClient::new(&env, &get_pool(&env)).submit(
            &this,
            &this,
            &winner,
            &vec![
                &env,
                Request {
                    request_type: REQUEST_WITHDRAW,
                    address: get_usdc(&env),
                    amount: prize,
                },
            ],
        );
        Drawn {
            round,
            winner: winner.clone(),
            amount: prize,
        }
        .publish(&env);
        Ok(winner)
    }

    /// Current prize pot: value of our Blend position minus all user principal, minus a small
    /// rounding buffer. Zero if there is no yield yet (or the pool lost value).
    pub fn prize_pot(env: Env) -> Result<i128, Error> {
        let value = position_value(&env)?;
        let pot = value - get_total_principal(&env) - PRIZE_BUFFER;
        Ok(if pot > 0 { pot } else { 0 })
    }

    /// Admin only. Pausing blocks deposits and draws; withdrawals stay open.
    pub fn set_paused(env: Env, paused: bool) {
        get_admin(&env).require_auth();
        bump_instance(&env);
        env.storage().instance().set(&DataKey::Paused, &paused);
    }

    /// Admin only. Seconds after a draw becomes due before anyone may settle without the secret.
    pub fn set_fallback_grace(env: Env, seconds: u64) -> Result<(), Error> {
        get_admin(&env).require_auth();
        bump_instance(&env);
        if !(MIN_FALLBACK_GRACE..=MAX_FALLBACK_GRACE).contains(&seconds) {
            return Err(Error::InvalidSetting);
        }
        env.storage().instance().set(&DataKey::FallbackGrace, &seconds);
        Ok(())
    }

    /// Admin only. Limit total principal (USDC stroops) to bound exposure to the Blend pool.
    /// Existing deposits are never affected; the cap only blocks new deposits above it.
    pub fn set_deposit_cap(env: Env, cap: i128) {
        get_admin(&env).require_auth();
        bump_instance(&env);
        env.storage().instance().set(&DataKey::DepositCap, &cap);
    }

    /// Admin only. Step one of an admin handover; `new_admin` must call `accept_admin`.
    pub fn propose_admin(env: Env, new_admin: Address) {
        get_admin(&env).require_auth();
        bump_instance(&env);
        env.storage().instance().set(&DataKey::PendingAdmin, &new_admin);
    }

    /// Step two of an admin handover, signed by the proposed admin.
    pub fn accept_admin(env: Env) -> Result<(), Error> {
        let pending: Address = env
            .storage()
            .instance()
            .get(&DataKey::PendingAdmin)
            .ok_or(Error::NoPendingAdmin)?;
        pending.require_auth();
        bump_instance(&env);
        env.storage().instance().set(&DataKey::Admin, &pending);
        env.storage().instance().remove(&DataKey::PendingAdmin);
        Ok(())
    }

    pub fn admin(env: Env) -> Address {
        get_admin(&env)
    }

    pub fn commitment(env: Env) -> Option<BytesN<32>> {
        env.storage().instance().get(&DataKey::Commitment)
    }

    pub fn fallback_grace(env: Env) -> u64 {
        get_fallback_grace(&env)
    }

    pub fn deposit_cap(env: Env) -> i128 {
        env.storage().instance().get(&DataKey::DepositCap).unwrap_or(i128::MAX)
    }

    /// Admin only. Minimum seconds between draws.
    /// Admin only. Seconds between draws, within `[MIN_DRAW_INTERVAL, MAX_DRAW_INTERVAL]`.
    pub fn set_draw_interval(env: Env, seconds: u64) -> Result<(), Error> {
        get_admin(&env).require_auth();
        bump_instance(&env);
        if !(MIN_DRAW_INTERVAL..=MAX_DRAW_INTERVAL).contains(&seconds) {
            return Err(Error::InvalidSetting);
        }
        env.storage().instance().set(&DataKey::DrawInterval, &seconds);
        Ok(())
    }

    /// Admin only. Replace the keeper, the only account allowed to `commit_draw`.
    pub fn set_keeper(env: Env, new_keeper: Address) {
        get_admin(&env).require_auth();
        bump_instance(&env);
        env.storage().instance().set(&DataKey::Keeper, &new_keeper);
    }

    pub fn keeper(env: Env) -> Address {
        get_keeper(&env)
    }

    pub fn balance_of(env: Env, user: Address) -> i128 {
        get_position(&env, &user).balance
    }

    /// Chance (basis points, 10_000 = 100%) that `user` wins a draw settled right now. Time
    /// weighted: balance x seconds held since the last draw, relative to everyone else.
    pub fn win_chance_bps(env: Env, user: Address) -> u32 {
        let depositors = get_depositors(&env);
        let (weights, total) = weights_now(&env, &depositors, false);
        if total == 0 {
            return 0;
        }
        match depositors.first_index_of(&user) {
            Some(i) => (weights.get(i).unwrap_or(0) * 10_000 / total) as u32,
            None => 0,
        }
    }

    pub fn total_principal(env: Env) -> i128 {
        get_total_principal(&env)
    }

    pub fn depositors(env: Env) -> Vec<Address> {
        get_depositors(&env)
    }

    pub fn round(env: Env) -> u32 {
        env.storage().instance().get(&DataKey::Round).unwrap_or(0)
    }

    pub fn round_result(env: Env, round: u32) -> Option<RoundResult> {
        env.storage().persistent().get(&DataKey::RoundResult(round))
    }

    /// Timestamp after which the next draw is allowed.
    pub fn next_draw_time(env: Env) -> u64 {
        let interval: u64 = env.storage().instance().get(&DataKey::DrawInterval).unwrap_or(0);
        let last: u64 = env.storage().instance().get(&DataKey::LastDraw).unwrap_or(0);
        last.saturating_add(interval)
    }

    pub fn is_paused(env: Env) -> bool {
        get_paused(&env)
    }
}

// ---- helpers ----

/// Value (in USDC) of this contract's supply position in the Blend pool, rounded down.
fn position_value(env: &Env) -> Result<i128, Error> {
    let this = env.current_contract_address();
    let pool = BlendPoolClient::new(env, &get_pool(env));
    let index: u32 = env.storage().instance().get(&DataKey::ReserveIndex).unwrap();
    let b_tokens = pool
        .get_positions(&this)
        .supply
        .get(index)
        .unwrap_or(0);
    let reserve = pool.get_reserve(&get_usdc(env));
    b_tokens
        .checked_mul(reserve.data.b_rate)
        .map(|v| v / RATE_SCALAR)
        .ok_or(Error::Overflow)
}

fn bump_instance(env: &Env) {
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

fn get_admin(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Admin).unwrap()
}

fn get_fallback_grace(env: &Env) -> u64 {
    env.storage()
        .instance()
        .get(&DataKey::FallbackGrace)
        .unwrap_or(DEFAULT_FALLBACK_GRACE)
}

fn get_usdc(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Usdc).unwrap()
}

fn get_pool(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Pool).unwrap()
}

fn get_paused(env: &Env) -> bool {
    env.storage().instance().get(&DataKey::Paused).unwrap_or(false)
}

fn get_total_principal(env: &Env) -> i128 {
    env.storage()
        .instance()
        .get(&DataKey::TotalPrincipal)
        .unwrap_or(0)
}

fn set_total_principal(env: &Env, v: i128) {
    env.storage().instance().set(&DataKey::TotalPrincipal, &v);
}

fn last_draw(env: &Env) -> u64 {
    env.storage().instance().get(&DataKey::LastDraw).unwrap_or(0)
}

fn get_keeper(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Keeper).unwrap()
}

fn get_position(env: &Env, user: &Address) -> Position {
    env.storage()
        .persistent()
        .get(&DataKey::Balance(user.clone()))
        .unwrap_or(Position {
            balance: 0,
            acc: 0,
            ts: env.ledger().timestamp(),
            win: last_draw(env),
        })
}

fn set_position(env: &Env, user: &Address, p: &Position) {
    let key = DataKey::Balance(user.clone());
    if p.balance == 0 {
        env.storage().persistent().remove(&key);
    } else {
        env.storage().persistent().set(&key, p);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
    }
}

/// Balance x seconds held in the window that started at `w0`, evaluated at `now`.
fn weight_at(p: &Position, w0: u64, now: u64) -> u128 {
    let bal = if p.balance > 0 { p.balance as u128 } else { 0 };
    if p.win == w0 {
        p.acc + bal * u128::from(now.saturating_sub(p.ts))
    } else {
        // A draw happened since the last update: the balance was constant through the whole window.
        bal * u128::from(now.saturating_sub(w0.max(p.ts)))
    }
}

/// Bring `p`'s accumulator up to now, before its balance changes.
fn touch(env: &Env, p: &mut Position) {
    let now = env.ledger().timestamp();
    let w0 = last_draw(env);
    p.acc = weight_at(p, w0, now);
    p.ts = now;
    p.win = w0;
}

/// Time-weighted weight of every depositor, in list order, and their sum.
fn weights_now(env: &Env, depositors: &Vec<Address>, bump: bool) -> (Vec<u128>, u128) {
    let now = env.ledger().timestamp();
    let w0 = last_draw(env);
    let mut weights: Vec<u128> = Vec::new(env);
    let mut total: u128 = 0;
    for d in depositors.iter() {
        let key = DataKey::Balance(d);
        let w = match env.storage().persistent().get::<DataKey, Position>(&key) {
            Some(p) => {
                if bump {
                    env.storage().persistent().extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
                }
                weight_at(&p, w0, now)
            }
            None => 0,
        };
        total += w;
        weights.push_back(w);
    }
    (weights, total)
}

fn get_depositors(env: &Env) -> Vec<Address> {
    env.storage()
        .persistent()
        .get(&DataKey::Depositors)
        .unwrap_or(Vec::new(env))
}

fn set_depositors(env: &Env, v: &Vec<Address>) {
    env.storage().persistent().set(&DataKey::Depositors, v);
    env.storage()
        .persistent()
        .extend_ttl(&DataKey::Depositors, TTL_THRESHOLD, TTL_BUMP);
}

fn remove_depositor(env: &Env, user: &Address) {
    let mut depositors = get_depositors(env);
    if let Some(i) = depositors.first_index_of(user) {
        depositors.remove(i);
        set_depositors(env, &depositors);
    }
}

#[cfg(test)]
mod test;
