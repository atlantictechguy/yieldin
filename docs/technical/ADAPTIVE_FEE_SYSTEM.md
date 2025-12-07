# Adaptive Dynamic Fee System

## Overview

The Yeildin protocol now implements an **adaptive dynamic fee system** that automatically adjusts decay rates based on current fee levels. This prevents fees from growing indefinitely while maintaining responsive market dynamics.

## Key Features

### 1. **Decay Before Charging**
- Fees are **reduced FIRST** before being applied to transactions
- Ensures users always get the benefit of time-based decay
- Prevents stale high fees from being charged

### 2. **Adaptive Decay Rates**
The system uses different decay rates depending on how high fees have grown:

| Fee Multiplier | Decay Rate/Second | Half-Life | Description |
|---------------|-------------------|-----------|-------------|
| **1.0x - 2.0x** | 1% | ~69 seconds | Gentle decay near minimum |
| **2.0x - 11x** | 1% - 25% | ~69s - 3s | Progressive acceleration |
| **11x - 100x+** | 25% - 50% | ~3s - 1.4s | Aggressive decay at high fees |

### 3. **More Frequent Updates**
- **Old System**: Decay every 60 seconds (10% per minute)
- **New System**: Decay every 1 second (adaptive rate)
- Result: 60x more responsive to market conditions

### 4. **Safety Caps**
- **99% Fee Cap**: Fees can never exceed 99% of transaction value
- **Prevents Math Underflow**: Ensures `gross_amount - fee` always succeeds
- **No Multiplier Cap Enforcement**: Growth unlimited, but rapid decay prevents issues

## How It Works

### Fee Lifecycle

```
User initiates transaction (deposit/withdraw/swap)
    ↓
1. Calculate time elapsed since last fee update
    ↓
2. Apply ADAPTIVE DECAY for each elapsed second
   - High fees (>10x): 50% decay per second
   - Medium fees (2-10x): 10-25% decay per second
   - Low fees (1-2x): 1% decay per second
    ↓
3. Calculate fee using REDUCED multiplier
   fee = base_fee_rate × current_multiplier × value
    ↓
4. Cap fee at 99% of value (safety check)
    ↓
5. Charge user the calculated fee
    ↓
6. Increase multiplier for next transaction
   - Deposits: 2x increase
   - Withdrawals: 3x increase
   - Swaps: 3x increase
```

### Adaptive Decay Algorithm

The decay rate is calculated using a **square root curve** for smooth transitions:

```rust
// Simplified pseudocode
fn calculate_decay_rate(multiplier: u64) -> u64 {
    if multiplier <= 1.0x {
        return 0.99  // 1% decay (gentle)
    }
    
    excess = multiplier - 1.0x
    
    if excess < 1.0x {
        // Near minimum: gentle curve
        sqrt_factor = excess / 2
    } else if excess < 10.0x {
        // Moderate: quadratic acceleration
        sqrt_factor = (excess / 10)^2
    } else {
        // High fees: maximum decay
        sqrt_factor = 1.0
    }
    
    // Interpolate between min (99%) and max (50%) decay
    decay_rate = 0.99 - (0.99 - 0.50) × sqrt_factor
    
    return decay_rate
}
```

## Examples

### Example 1: Recovery from High Fees

Starting with a fee multiplier of **100x** (extreme case):

| Time | Multiplier | Effective Fee | Decay Rate |
|------|-----------|---------------|------------|
| 0s | 100.0x | ~10% | 50%/second |
| 1s | 50.0x | ~5% | 50%/second |
| 2s | 25.0x | ~2.5% | 45%/second |
| 3s | 13.8x | ~1.38% | 35%/second |
| 4s | 8.9x | ~0.89% | 25%/second |
| 5s | 6.7x | ~0.67% | 20%/second |
| 10s | 2.1x | ~0.21% | 5%/second |
| 20s | 1.0x | ~0.0001% | 1%/second |

**Result**: Fees drop from 10% to baseline in ~20 seconds

### Example 2: Normal Operations

Starting at baseline **1.0x**, user makes 3 withdrawals:

| Action | Time | Multiplier Before | Multiplier After | Fee Charged |
|--------|------|------------------|------------------|-------------|
| Withdraw 1 | 0s | 1.0x | 3.0x | 0.0001% |
| Withdraw 2 | 30s | 2.1x (decayed) | 6.3x | 0.0002% |
| Withdraw 3 | 60s | 3.6x (decayed) | 10.8x | 0.0004% |
| Wait | 90s | 7.7x (decayed) | - | - |
| Wait | 120s | 5.5x (decayed) | - | - |
| Wait | 150s | 4.0x (decayed) | - | - |
| Wait | 180s | 2.9x (decayed) | - | - |

**Result**: Fees rise but quickly decay during inactivity

## Configuration Constants

Located in `programs/yeildin/src/math/dynamic_fees.rs`:

```rust
/// Decay period (now per second instead of per minute)
pub const FEE_DECAY_PERIOD: i64 = 1;

/// Minimum decay rate (gentle, near baseline)
pub const BASE_DECAY_RATE: u64 = 990_000;  // 1% per second

/// Maximum decay rate (aggressive, at high fees)
pub const MAX_DECAY_RATE: u64 = 500_000;   // 50% per second

/// Maximum decay cycles per update (5 minutes max)
pub const MAX_DECAY_CYCLES: u64 = 300;
```

## Benefits

### For Users
- ✅ **Lower Fees**: Time decay works much faster
- ✅ **Predictable**: Fees can't stay high indefinitely
- ✅ **Fair**: Recent activity causes fees, but they clear quickly
- ✅ **Safe**: 99% cap prevents any transaction from being all fees

### For Protocol
- ✅ **Self-Correcting**: Extreme fees auto-correct within seconds
- ✅ **No Manual Intervention**: Fully algorithmic management
- ✅ **MEV Protection**: High fees during volatility, but decay rapidly
- ✅ **Gas Efficient**: Computation scales with time, capped at 300 cycles

## Testing

The new system includes comprehensive unit tests:

```bash
cd programs/yeildin
cargo test dynamic_fees
```

Key test cases:
- ✅ Adaptive decay at various multiplier levels
- ✅ Fee cap enforcement at 99%
- ✅ Decay applied before fee calculation
- ✅ Multiplier increases work correctly
- ✅ Gentle decay near minimum
- ✅ Aggressive decay at high fees

## Migration Notes

**IMPORTANT**: The adaptive fee system changes the account layout and fee calculation logic. Existing pool states with corrupted data **MUST be reinitialized**.

### Redeployment Checklist
- [ ] Build program with new fee logic
- [ ] Deploy to mainnet
- [ ] Close old pool state account
- [ ] Initialize new pool state with:
  - `current_fee_multiplier = 1_000_000` (1.0x)
  - `max_fee_multiplier = 0` (unlimited, decay prevents issues)
  - `last_fee_update_timestamp = current_time`
- [ ] Register tokens again
- [ ] Test with small deposits/withdrawals

## Future Enhancements

Potential improvements for future versions:

1. **Volatility-Adjusted Decay**: Slower decay during high volatility periods
2. **Time-of-Day Multipliers**: Different base rates for peak/off-peak
3. **Token-Specific Rates**: Different fee curves for different assets
4. **Oracle Integration**: Fee adjustments based on network congestion
5. **Governance Controls**: DAO-controlled decay parameters

## References

- Implementation: `programs/yeildin/src/math/dynamic_fees.rs`
- Tests: `programs/yeildin/src/math/dynamic_fees.rs#tests`
- Pool State: `programs/yeildin/src/state/unified_pool.rs`
- Deposit Logic: `programs/yeildin/src/instructions/deposit.rs`
- Withdraw Logic: `programs/yeildin/src/instructions/withdraw.rs`
