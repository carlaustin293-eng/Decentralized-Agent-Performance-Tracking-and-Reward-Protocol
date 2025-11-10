// RewardDistributor.test.ts

import { describe, it, expect, beforeEach } from "vitest";
import { 
  principalCV, 
  uintCV, 
  stringAsciiCV, 
  listCV, 
  tupleCV, 
  noneCV, 
  someCV,
  ClarityValue,
  cvToValue
} from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_EPOCH = 101;
const ERR_INVALID_REWARD_AMOUNT = 102;
const ERR_INVALID_THRESHOLD = 103;
const ERR_DISTRIBUTION_NOT_READY = 104;
const ERR_CLAIM_NOT_ELIGIBLE = 105;
const ERR_POOL_INSUFFICIENT = 106;
const ERR_INVALID_SOLVER = 107;
const ERR_EPOCH_ALREADY_RUN = 108;
const ERR_INVALID_PERCENTAGE = 109;
const ERR_MAX_SOLVERS_EXCEEDED = 110;
const ERR_INVALID_DISTRIBUTION_CAP = 111;
const ERR_CLAIM_PERIOD_EXPIRED = 112;
const ERR_REWARD_CLAIMED = 113;

interface SolverEntry {
  solver: string;
  score: number;
}

interface RewardEntry {
  amount: number;
  claimed: boolean;
  score: number;
}

interface EpochDistribution {
  totalDistributed: number;
  solversCount: number;
  startBlock: number;
  endBlock: number;
}

interface SolverEligibility {
  totalScore: number;
  epochsParticipated: number;
  lastClaimEpoch: number;
}

interface Result<T> {
  ok: boolean;
  value: T | number;
}

class RewardDistributorMock {
  state: {
    nextEpoch: number;
    currentEpoch: number;
    epochDuration: number;
    rewardThreshold: number;
    maxSolvers: number;
    distributionCap: number;
    totalRewardsDistributed: number;
    authority: string;
    rewardPool: Map<string, number>;
    solverRewards: Map<string, RewardEntry>;
    epochDistributions: Map<number, EpochDistribution>;
    solverEligibility: Map<string, SolverEligibility>;
    solveTokenBalances: Map<string, number>;
  } = {
    nextEpoch: 0,
    currentEpoch: 0,
    epochDuration: 100,
    rewardThreshold: 50,
    maxSolvers: 100,
    distributionCap: 1000000,
    totalRewardsDistributed: 0,
    authority: "ST1TEST",
    rewardPool: new Map(),
    solverRewards: new Map(),
    epochDistributions: new Map(),
    solverEligibility: new Map(),
    solveTokenBalances: new Map([["ST1TEST", 1000000000]]),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextEpoch: 0,
      currentEpoch: 0,
      epochDuration: 100,
      rewardThreshold: 50,
      maxSolvers: 100,
      distributionCap: 1000000,
      totalRewardsDistributed: 0,
      authority: "ST1TEST",
      rewardPool: new Map([["SOLVE", 5000000]]),
      solverRewards: new Map(),
      epochDistributions: new Map(),
      solverEligibility: new Map(),
      solveTokenBalances: new Map([["ST1TEST", 1000000000]]),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
  }

  setAuthority(newAuthority: string): Result<boolean> {
    if (this.caller !== this.state.authority) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    this.state.authority = newAuthority;
    return { ok: true, value: true };
  }

  setEpochDuration(newDuration: number): Result<boolean> {
    if (this.caller !== this.state.authority) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (newDuration <= 0) {
      return { ok: false, value: ERR_INVALID_EPOCH };
    }
    this.state.epochDuration = newDuration;
    return { ok: true, value: true };
  }

  setRewardThreshold(newThreshold: number): Result<boolean> {
    if (this.caller !== this.state.authority) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (newThreshold <= 0 || newThreshold > 100) {
      return { ok: false, value: ERR_INVALID_THRESHOLD };
    }
    this.state.rewardThreshold = newThreshold;
    return { ok: true, value: true };
  }

  setMaxSolvers(newMax: number): Result<boolean> {
    if (this.caller !== this.state.authority) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (newMax <= 0) {
      return { ok: false, value: ERR_MAX_SOLVERS_EXCEEDED };
    }
    this.state.maxSolvers = newMax;
    return { ok: true, value: true };
  }

  setDistributionCap(newCap: number): Result<boolean> {
    if (this.caller !== this.state.authority) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (newCap <= 0 || newCap > this.state.distributionCap * 2) {
      return { ok: false, value: ERR_INVALID_DISTRIBUTION_CAP };
    }
    this.state.distributionCap = newCap;
    return { ok: true, value: true };
  }

  fundPool(amount: number, token: string): Result<boolean> {
    if (amount <= 0 || amount > this.state.distributionCap) {
      return { ok: false, value: ERR_INVALID_REWARD_AMOUNT };
    }
    const currentPool = this.state.rewardPool.get(token) || 0;
    this.state.rewardPool.set(token, currentPool + amount);
    return { ok: true, value: true };
  }

  distributeRewards(epoch: number, solvers: SolverEntry[], totalPool: number): Result<number> {
    if (epoch !== this.state.currentEpoch) {
      return { ok: false, value: ERR_INVALID_EPOCH };
    }
    const solversCount = solvers.length;
    if (solversCount > this.state.maxSolvers) {
      return { ok: false, value: ERR_MAX_SOLVERS_EXCEEDED };
    }
    if (totalPool < this.state.distributionCap) {
      return { ok: false, value: ERR_POOL_INSUFFICIENT };
    }
    if (epoch < this.state.currentEpoch) {
      return { ok: false, value: ERR_EPOCH_ALREADY_RUN };
    }
    const distAmount = Math.floor((totalPool * solversCount) / this.state.maxSolvers);
    let totalDistributed = 0;
    for (const entry of solvers) {
      if (entry.score < this.state.rewardThreshold) {
        return { ok: false, value: ERR_INVALID_SOLVER };
      }
      const reward = Math.floor((distAmount * entry.score) / solvers.reduce((acc, s) => acc + s.score, 0));
      const key = `${entry.solver}-${epoch}`;
      this.state.solverRewards.set(key, { amount: reward, claimed: false, score: entry.score });
      const elig = this.state.solverEligibility.get(entry.solver) || { totalScore: 0, epochsParticipated: 0, lastClaimEpoch: 0 };
      this.state.solverEligibility.set(entry.solver, {
        totalScore: elig.totalScore + entry.score,
        epochsParticipated: elig.epochsParticipated + 1,
        lastClaimEpoch: epoch
      });
      totalDistributed += reward;
    }
    this.state.epochDistributions.set(epoch, {
      totalDistributed,
      solversCount,
      startBlock: this.blockHeight,
      endBlock: this.blockHeight + this.state.epochDuration
    });
    this.state.totalRewardsDistributed += totalDistributed;
    this.state.currentEpoch = epoch + 1;
    return { ok: true, value: solversCount };
  }

  claimReward(epoch: number): Result<number> {
    const key = `${this.caller}-${epoch}`;
    const rewardEntry = this.state.solverRewards.get(key);
    if (!rewardEntry) {
      return { ok: false, value: ERR_CLAIM_NOT_ELIGIBLE };
    }
    if (rewardEntry.claimed) {
      return { ok: false, value: ERR_REWARD_CLAIMED };
    }
    if (epoch > this.state.currentEpoch + 1) {
      return { ok: false, value: ERR_CLAIM_PERIOD_EXPIRED };
    }
    rewardEntry.claimed = true;
    this.state.solverRewards.set(key, rewardEntry);
    const balance = this.state.solveTokenBalances.get(this.caller) || 0;
    this.state.solveTokenBalances.set(this.caller, balance + rewardEntry.amount);
    return { ok: true, value: rewardEntry.amount };
  }

  getRewardPool(token: string): number {
    return this.state.rewardPool.get(token) || 0;
  }

  getSolverReward(solver: string, epoch: number): RewardEntry | null {
    const key = `${solver}-${epoch}`;
    return this.state.solverRewards.get(key) || null;
  }

  getEpochDistribution(epoch: number): EpochDistribution | null {
    return this.state.epochDistributions.get(epoch) || null;
  }

  getSolverEligibility(solver: string): SolverEligibility | null {
    return this.state.solverEligibility.get(solver) || null;
  }

  getCurrentEpoch(): number {
    return this.state.currentEpoch;
  }

  getTotalRewardsDistributed(): number {
    return this.state.totalRewardsDistributed;
  }
}

describe("RewardDistributor", () => {
  let contract: RewardDistributorMock;

  beforeEach(() => {
    contract = new RewardDistributorMock();
    contract.reset();
  });

  it("sets authority successfully", () => {
    const result = contract.setAuthority("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authority).toBe("ST2TEST");
  });

  it("rejects setting authority by non-authority", () => {
    contract.caller = "ST2FAKE";
    const result = contract.setAuthority("ST3TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets epoch duration successfully", () => {
    const result = contract.setEpochDuration(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.epochDuration).toBe(200);
  });

  it("rejects invalid epoch duration", () => {
    const result = contract.setEpochDuration(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_EPOCH);
  });

  it("sets reward threshold successfully", () => {
    const result = contract.setRewardThreshold(60);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.rewardThreshold).toBe(60);
  });

  it("rejects invalid reward threshold", () => {
    const result = contract.setRewardThreshold(101);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_THRESHOLD);
  });

  it("sets max solvers successfully", () => {
    const result = contract.setMaxSolvers(50);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.maxSolvers).toBe(50);
  });

  it("rejects invalid max solvers", () => {
    const result = contract.setMaxSolvers(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_SOLVERS_EXCEEDED);
  });

  it("sets distribution cap successfully", () => {
    const result = contract.setDistributionCap(2000000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.distributionCap).toBe(2000000);
  });

  it("rejects invalid distribution cap", () => {
    const result = contract.setDistributionCap(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DISTRIBUTION_CAP);
  });

  it("funds pool successfully", () => {
    const result = contract.fundPool(500000, "SOLVE");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getRewardPool("SOLVE")).toBe(5500000);
  });

  it("rejects invalid fund amount", () => {
    const result = contract.fundPool(0, "SOLVE");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_REWARD_AMOUNT);
  });

  it("distributes rewards successfully", () => {
    const solvers: SolverEntry[] = [
      { solver: "ST1SOLVER", score: 80 },
      { solver: "ST2SOLVER", score: 70 }
    ];
    const result = contract.distributeRewards(0, solvers, 5000000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
    expect(contract.state.currentEpoch).toBe(1);
    expect(contract.getEpochDistribution(0)?.solversCount).toBe(2);
    expect(contract.getTotalRewardsDistributed()).toBeGreaterThan(0);
  });

  it("rejects distribution for invalid epoch", () => {
    const solvers: SolverEntry[] = [{ solver: "ST1SOLVER", score: 80 }];
    contract.state.currentEpoch = 1;
    const result = contract.distributeRewards(0, solvers, 5000000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_EPOCH);
  });

  it("rejects distribution exceeding max solvers", () => {
    contract.state.maxSolvers = 1;
    const solvers: SolverEntry[] = [
      { solver: "ST1SOLVER", score: 80 },
      { solver: "ST2SOLVER", score: 70 }
    ];
    const result = contract.distributeRewards(0, solvers, 5000000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_SOLVERS_EXCEEDED);
  });

  it("rejects distribution with insufficient pool", () => {
    const solvers: SolverEntry[] = [{ solver: "ST1SOLVER", score: 80 }];
    const result = contract.distributeRewards(0, solvers, 100);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_POOL_INSUFFICIENT);
  });

  it("rejects distribution with low solver score", () => {
    const solvers: SolverEntry[] = [{ solver: "ST1SOLVER", score: 40 }];
    const result = contract.distributeRewards(0, solvers, 5000000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SOLVER);
  });

  it("claims reward successfully", () => {
    const solvers: SolverEntry[] = [{ solver: "ST1TEST", score: 80 }];
    contract.distributeRewards(0, solvers, 5000000);
    const result = contract.claimReward(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBeGreaterThan(0);
    expect(contract.getSolverReward("ST1TEST", 0)?.claimed).toBe(true);
  });

  it("rejects claim for ineligible solver", () => {
    const result = contract.claimReward(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_CLAIM_NOT_ELIGIBLE);
  });

  it("rejects double claim", () => {
    const solvers: SolverEntry[] = [{ solver: "ST1TEST", score: 80 }];
    contract.distributeRewards(0, solvers, 5000000);
    contract.claimReward(0);
    const result = contract.claimReward(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_REWARD_CLAIMED);
  });

  it("returns correct reward pool", () => {
    contract.fundPool(100000, "SOLVE");
    expect(contract.getRewardPool("SOLVE")).toBe(5100000);
  });

  it("returns correct solver reward", () => {
    const solvers: SolverEntry[] = [{ solver: "ST1TEST", score: 80 }];
    contract.distributeRewards(0, solvers, 5000000);
    const reward = contract.getSolverReward("ST1TEST", 0);
    expect(reward).toBeDefined();
    expect(reward?.amount).toBeGreaterThan(0);
    expect(reward?.claimed).toBe(false);
  });

  it("returns correct epoch distribution", () => {
    const solvers: SolverEntry[] = [{ solver: "ST1TEST", score: 80 }];
    contract.distributeRewards(0, solvers, 5000000);
    const dist = contract.getEpochDistribution(0);
    expect(dist).toBeDefined();
    expect(dist?.solversCount).toBe(1);
  });

  it("returns correct solver eligibility", () => {
    const solvers: SolverEntry[] = [{ solver: "ST1TEST", score: 80 }];
    contract.distributeRewards(0, solvers, 5000000);
    const elig = contract.getSolverEligibility("ST1TEST");
    expect(elig).toBeDefined();
    expect(elig?.totalScore).toBe(80);
    expect(elig?.epochsParticipated).toBe(1);
  });

  it("returns current epoch correctly", () => {
    expect(contract.getCurrentEpoch()).toBe(0);
    const solvers: SolverEntry[] = [{ solver: "ST1TEST", score: 80 }];
    contract.distributeRewards(0, solvers, 5000000);
    expect(contract.getCurrentEpoch()).toBe(1);
  });

  it("returns total rewards distributed correctly", () => {
    expect(contract.getTotalRewardsDistributed()).toBe(0);
    const solvers: SolverEntry[] = [{ solver: "ST1TEST", score: 80 }];
    contract.distributeRewards(0, solvers, 5000000);
    expect(contract.getTotalRewardsDistributed()).toBeGreaterThan(0);
  });
});