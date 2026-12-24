//! Minimal interface to a Blend v2 lending pool.
//!
//! The struct layouts below must match Blend's `pool` contract exactly (field names and
//! types), because Soroban encodes structs as maps keyed by field name. Source:
//! blend-capital/blend-contracts-v2, `pool/src/storage.rs`, `pool/src/pool/reserve.rs`,
//! `pool/src/pool/user.rs`.

use soroban_sdk::{contractclient, contracttype, Address, Env, Map, Vec};

/// Request type: supply (non-collateral) an asset to the pool.
pub const REQUEST_SUPPLY: u32 = 0;
/// Request type: withdraw (non-collateral) supply from the pool.
pub const REQUEST_WITHDRAW: u32 = 1;

/// bToken/dToken exchange rates are scaled to 12 decimals.
pub const RATE_SCALAR: i128 = 1_000_000_000_000;

#[derive(Clone, Debug)]
#[contracttype]
pub struct Request {
    pub request_type: u32,
    pub address: Address,
    pub amount: i128,
}

#[derive(Clone, Debug)]
#[contracttype]
pub struct Positions {
    pub liabilities: Map<u32, i128>,
    pub collateral: Map<u32, i128>,
    pub supply: Map<u32, i128>,
}

#[derive(Clone, Debug)]
#[contracttype]
pub struct ReserveConfig {
    pub index: u32,
    pub decimals: u32,
    pub c_factor: u32,
    pub l_factor: u32,
    pub util: u32,
    pub max_util: u32,
    pub r_base: u32,
    pub r_one: u32,
    pub r_two: u32,
    pub r_three: u32,
    pub reactivity: u32,
    pub supply_cap: i128,
    pub enabled: bool,
}

#[derive(Clone, Debug)]
#[contracttype]
pub struct ReserveData {
    pub d_rate: i128,
    pub b_rate: i128,
    pub ir_mod: i128,
    pub b_supply: i128,
    pub d_supply: i128,
    pub backstop_credit: i128,
    pub last_time: u64,
}

#[derive(Clone, Debug)]
#[contracttype]
pub struct Reserve {
    pub asset: Address,
    pub config: ReserveConfig,
    pub data: ReserveData,
    pub scalar: i128,
}

/// The subset of the Blend pool contract this lottery calls.
#[allow(dead_code)]
#[contractclient(name = "BlendPoolClient")]
pub trait BlendPool {
    /// Reserve info, accrued to the current ledger.
    fn get_reserve(env: Env, asset: Address) -> Reserve;

    /// Positions for an address, keyed by reserve index.
    fn get_positions(env: Env, address: Address) -> Positions;

    /// `from` takes on the position, `spender` sends tokens to the pool, `to` receives tokens.
    fn submit(
        env: Env,
        from: Address,
        spender: Address,
        to: Address,
        requests: Vec<Request>,
    ) -> Positions;
}
