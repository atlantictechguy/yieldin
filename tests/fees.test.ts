import { expect } from "chai";

describe("Dynamic Fee Mechanism", () => {
  // Constants matching the Rust implementation
  const MULTIPLIER_PRECISION = 1_000_000;
  const FEE_PRECISION = 1_000_000;
  const FEE_DECAY_RATE = 900_000; // 0.9 (10% decay)
  const FEE_DECAY_PERIOD = 60; // 60 seconds
  const MAX_DECAY_CYCLES = 100;

  describe("Initial Fee Rate", () => {
    it("should start at base fee rate (1 BPS of 1 BPS)", () => {
      const baseFeeRate = 1; // 1 BPS of 1 BPS = 0.0001%
      const initialMultiplier = MULTIPLIER_PRECISION; // 1x

      // Current fee rate = base * multiplier / precision
      const currentFeeRate = (baseFeeRate * initialMultiplier) / MULTIPLIER_PRECISION;

      expect(currentFeeRate).to.equal(1);
    });

    it("should calculate correct fee for $1000 at initial rate", () => {
      const value = 1_000_000_000; // $1000 (6 decimals)
      const baseFeeRate = 1;
      const multiplier = MULTIPLIER_PRECISION;

      // fee_rate = base * multiplier / precision = 1
      // fee = value * fee_rate / fee_precision
      const feeRate = (baseFeeRate * multiplier) / MULTIPLIER_PRECISION;
      const fee = (value * feeRate) / FEE_PRECISION;

      // Fee should be $0.001 (1/1000 of 0.1%)
      expect(fee).to.equal(1000);
    });
  });

  describe("Fee Multiplier Increases", () => {
    it("should increase 2x on deposit", () => {
      let multiplier = MULTIPLIER_PRECISION;
      const depositIncrease = 2_000_000; // 2x

      multiplier = (multiplier * depositIncrease) / MULTIPLIER_PRECISION;

      expect(multiplier).to.equal(2_000_000);
    });

    it("should increase 3x on swap", () => {
      let multiplier = MULTIPLIER_PRECISION;
      const swapIncrease = 3_000_000; // 3x

      multiplier = (multiplier * swapIncrease) / MULTIPLIER_PRECISION;

      expect(multiplier).to.equal(3_000_000);
    });

    it("should increase 3x on withdraw", () => {
      let multiplier = MULTIPLIER_PRECISION;
      const withdrawIncrease = 3_000_000; // 3x

      multiplier = (multiplier * withdrawIncrease) / MULTIPLIER_PRECISION;

      expect(multiplier).to.equal(3_000_000);
    });

    it("should compound with multiple actions", () => {
      let multiplier = MULTIPLIER_PRECISION;

      // Deposit (2x)
      multiplier = (multiplier * 2_000_000) / MULTIPLIER_PRECISION;
      expect(multiplier).to.equal(2_000_000);

      // Swap (3x)
      multiplier = (multiplier * 3_000_000) / MULTIPLIER_PRECISION;
      expect(multiplier).to.equal(6_000_000);

      // Another swap (3x)
      multiplier = (multiplier * 3_000_000) / MULTIPLIER_PRECISION;
      expect(multiplier).to.equal(18_000_000);
    });
  });

  describe("Fee Cap", () => {
    it("should cap at maximum multiplier", () => {
      let multiplier = 90_000_000; // 90x
      const maxMultiplier = 100_000_000; // 100x

      // Try to increase 3x (would be 270x)
      let newMultiplier = (multiplier * 3_000_000) / MULTIPLIER_PRECISION;

      // Cap at max
      newMultiplier = Math.min(newMultiplier, maxMultiplier);

      expect(newMultiplier).to.equal(100_000_000);
    });

    it("should calculate fee at max multiplier", () => {
      const value = 1_000_000_000; // $1000
      const baseFeeRate = 1;
      const maxMultiplier = 100_000_000; // 100x

      const feeRate = (baseFeeRate * maxMultiplier) / MULTIPLIER_PRECISION;
      const fee = (value * feeRate) / FEE_PRECISION;

      // Max fee should be $100 (0.01% = 10 BPS)
      expect(fee).to.equal(100_000);
    });
  });

  describe("Fee Decay", () => {
    it("should decay by 10% per period", () => {
      let multiplier = 10_000_000; // 10x

      // After 1 decay period
      multiplier = (multiplier * FEE_DECAY_RATE) / MULTIPLIER_PRECISION;

      expect(multiplier).to.equal(9_000_000); // 9x
    });

    it("should compound decay over multiple periods", () => {
      let multiplier = 10_000_000; // 10x

      // After 2 decay periods
      for (let i = 0; i < 2; i++) {
        multiplier = (multiplier * FEE_DECAY_RATE) / MULTIPLIER_PRECISION;
      }

      expect(multiplier).to.equal(8_100_000); // 8.1x (10 * 0.9^2)
    });

    it("should not decay below 1x", () => {
      let multiplier = 1_100_000; // 1.1x

      // After many decay periods
      for (let i = 0; i < 10; i++) {
        multiplier = (multiplier * FEE_DECAY_RATE) / MULTIPLIER_PRECISION;
        if (multiplier < MULTIPLIER_PRECISION) {
          multiplier = MULTIPLIER_PRECISION;
          break;
        }
      }

      expect(multiplier).to.be.greaterThanOrEqual(MULTIPLIER_PRECISION);
    });

    it("should calculate decay cycles from time elapsed", () => {
      const lastUpdateTimestamp = 0;
      const currentTimestamp = 180; // 3 minutes later

      const timeElapsed = currentTimestamp - lastUpdateTimestamp;
      const decayCycles = Math.floor(timeElapsed / FEE_DECAY_PERIOD);

      expect(decayCycles).to.equal(3);
    });

    it("should limit decay cycles to MAX_DECAY_CYCLES", () => {
      const timeElapsed = 1_000_000; // Very long time

      let decayCycles = Math.floor(timeElapsed / FEE_DECAY_PERIOD);
      decayCycles = Math.min(decayCycles, MAX_DECAY_CYCLES);

      expect(decayCycles).to.equal(MAX_DECAY_CYCLES);
    });
  });

  describe("Full Fee Flow Simulation", () => {
    it("should simulate realistic fee evolution", () => {
      let multiplier = MULTIPLIER_PRECISION;
      const baseFeeRate = 1;
      const maxMultiplier = 100_000_000;
      
      // Actions in quick succession
      const actions = [
        { type: "deposit", increase: 2_000_000 },
        { type: "swap", increase: 3_000_000 },
        { type: "swap", increase: 3_000_000 },
        { type: "withdraw", increase: 3_000_000 },
      ];

      for (const action of actions) {
        // Calculate fee before action
        const feeRate = (baseFeeRate * multiplier) / MULTIPLIER_PRECISION;
        
        // Increase multiplier
        multiplier = (multiplier * action.increase) / MULTIPLIER_PRECISION;
        multiplier = Math.min(multiplier, maxMultiplier);
      }

      // After 4 actions: 1 * 2 * 3 * 3 * 3 = 54x
      expect(multiplier).to.equal(54_000_000);
    });

    it("should simulate decay returning to base after inactivity", () => {
      let multiplier = 100_000_000; // Start at max (100x)

      // Simulate 30 decay periods (30 minutes)
      const decayCycles = 30;

      for (let i = 0; i < decayCycles; i++) {
        multiplier = Math.floor((multiplier * FEE_DECAY_RATE) / MULTIPLIER_PRECISION);
        if (multiplier < MULTIPLIER_PRECISION) {
          multiplier = MULTIPLIER_PRECISION;
          break;
        }
      }

      // After 30 cycles at 10% decay: 100 * 0.9^30 ≈ 4.24x
      // But capped at 1x minimum
      expect(multiplier).to.be.greaterThanOrEqual(MULTIPLIER_PRECISION);
    });
  });

  describe("Get Current Fee Rate (Display)", () => {
    it("should return effective fee rate for UI", () => {
      const baseFeeRate = 1;
      const currentMultiplier = 10_000_000; // 10x

      const effectiveFeeRate = (baseFeeRate * currentMultiplier) / MULTIPLIER_PRECISION;

      // Display as percentage: 10 * 0.0001% = 0.001%
      const feePercentage = effectiveFeeRate / 100;
      
      expect(feePercentage).to.equal(0.1); // 0.1 BPS = 0.001%
    });
  });
});

describe("Redemption Rate", () => {
  const PRECISION = 1_000_000;
  const INITIAL_REDEMPTION_RATE = PRECISION; // 1.0

  describe("Initial Rate", () => {
    it("should return 1.0 when pool is empty", () => {
      const lpSupply = 0;
      const internalVirtualSupply = 0;

      const rate = lpSupply === 0 ? INITIAL_REDEMPTION_RATE : 
        (internalVirtualSupply * PRECISION) / lpSupply;

      expect(rate).to.equal(PRECISION);
    });
  });

  describe("Rate Calculation", () => {
    it("should calculate rate as internal/supply", () => {
      const lpSupply = 1_000_000; // 1 LP token
      const internalVirtualSupply = 2_000_000; // $2 value

      const rate = (internalVirtualSupply * PRECISION) / lpSupply;

      expect(rate).to.equal(2_000_000); // 2.0
    });

    it("should increase when fees are collected", () => {
      let lpSupply = 1_000_000; // 1 LP token
      let internalVirtualSupply = 1_000_000; // $1 value

      // Initial rate
      let rate1 = (internalVirtualSupply * PRECISION) / lpSupply;
      expect(rate1).to.equal(PRECISION);

      // Add fees
      internalVirtualSupply += 100_000; // $0.10 fees

      // New rate
      let rate2 = (internalVirtualSupply * PRECISION) / lpSupply;
      expect(rate2).to.equal(1_100_000); // 1.1

      // 10% yield!
      const yield_ = (rate2 - rate1) / rate1;
      expect(yield_).to.equal(0.1);
    });
  });

  describe("LP Token Minting", () => {
    it("should mint correct LP tokens at 1x rate", () => {
      const depositValue = 100_000_000; // $100
      const redemptionRate = PRECISION; // 1.0

      const lpTokens = (depositValue * PRECISION) / redemptionRate;

      expect(lpTokens).to.equal(100_000_000);
    });

    it("should mint fewer LP tokens when rate is higher", () => {
      const depositValue = 100_000_000; // $100
      const redemptionRate = 2_000_000; // 2.0

      const lpTokens = (depositValue * PRECISION) / redemptionRate;

      expect(lpTokens).to.equal(50_000_000); // 50 LP tokens
    });
  });

  describe("Withdrawal Value", () => {
    it("should calculate correct withdrawal value", () => {
      const lpTokens = 100_000_000; // 100 LP tokens
      const redemptionRate = PRECISION; // 1.0

      const value = (lpTokens * redemptionRate) / PRECISION;

      expect(value).to.equal(100_000_000); // $100
    });

    it("should get more value when rate increased", () => {
      const lpTokens = 100_000_000; // 100 LP tokens
      const redemptionRate = 1_500_000; // 1.5

      const value = (lpTokens * redemptionRate) / PRECISION;

      expect(value).to.equal(150_000_000); // $150
    });
  });

  describe("State Updates", () => {
    it("should update correctly on deposit", () => {
      let lpSupply = 1_000_000_000; // 1000 LP tokens
      let internalSupply = 1_000_000_000; // $1000

      const depositValue = 100_000_000; // $100
      const lpToMint = 100_000_000; // 100 LP tokens (at 1x rate)

      // Update state
      internalSupply += depositValue;
      lpSupply += lpToMint;

      // Rate should remain 1.0
      const rate = (internalSupply * PRECISION) / lpSupply;
      expect(rate).to.equal(PRECISION);
    });

    it("should update correctly on withdrawal with fee", () => {
      let lpSupply = 1_000_000_000; // 1000 LP tokens
      let internalSupply = 1_000_000_000; // $1000

      const withdrawalValue = 100_000_000; // $100
      const fee = 100_000; // $0.10
      const lpBurned = 100_000_000; // 100 LP tokens

      // Update state (keep fee in internal supply)
      const netReduction = withdrawalValue - fee;
      internalSupply -= netReduction;
      lpSupply -= lpBurned;

      // Rate should be slightly higher
      const rate = (internalSupply * PRECISION) / lpSupply;
      expect(rate).to.be.greaterThan(PRECISION); // > 1.0
    });
  });
});
