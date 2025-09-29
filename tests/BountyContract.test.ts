import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_REWARD = 101;
const ERR_INVALID_DEADLINE = 102;
const ERR_INVALID_DESCRIPTION = 103;
const ERR_INVALID_BOUNTY_TYPE = 104;
const ERR_BOUNTY_ALREADY_EXISTS = 105;
const ERR_BOUNTY_NOT_FOUND = 106;
const ERR_AUTHORITY_NOT_VERIFIED = 108;
const ERR_INVALID_MIN_REWARD = 109;
const ERR_INVALID_MAX_REWARD = 110;
const ERR_MAX_BOUNTIES_EXCEEDED = 113;
const ERR_INVALID_LOCATION = 114;
const ERR_INVALID_CURRENCY = 115;
const ERR_INVALID_CLAIM_DEPOSIT = 117;
const ERR_BOUNTY_ALREADY_CLOSED = 118;
const ERR_INVALID_VERIFICATION = 119;
const ERR_INVALID_SOLVER = 120;
const ERR_INVALID_UPDATE_PARAM = 112;

interface Bounty {
  poster: string;
  reward: number;
  description: string;
  deadline: number;
  isOpen: boolean;
  bountyType: string;
  timestamp: number;
  location: string;
  currency: string;
  status: boolean;
  minReward: number;
  maxReward: number;
}

interface BountyUpdate {
  updateReward: number;
  updateDescription: string;
  updateDeadline: number;
  updateTimestamp: number;
  updater: string;
}

interface BountyClaim {
  solver: string;
  deposit: number;
  claimTimestamp: number;
  isClaimed: boolean;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class BountyContractMock {
  state: {
    nextBountyId: number;
    maxBounties: number;
    creationFee: number;
    authorityContract: string | null;
    minReward: number;
    maxReward: number;
    claimDeposit: number;
    bounties: Map<number, Bounty>;
    bountyUpdates: Map<number, BountyUpdate>;
    bountiesByDescription: Map<string, number>;
    bountyClaims: Map<number, BountyClaim>;
  } = {
    nextBountyId: 0,
    maxBounties: 1000,
    creationFee: 1000,
    authorityContract: null,
    minReward: 100,
    maxReward: 1000000,
    claimDeposit: 10,
    bounties: new Map(),
    bountyUpdates: new Map(),
    bountiesByDescription: new Map(),
    bountyClaims: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  tokenTransfers: Array<{ amount: number; from: string; to: string }> = [];
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextBountyId: 0,
      maxBounties: 1000,
      creationFee: 1000,
      authorityContract: null,
      minReward: 100,
      maxReward: 1000000,
      claimDeposit: 10,
      bounties: new Map(),
      bountyUpdates: new Map(),
      bountiesByDescription: new Map(),
      bountyClaims: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.tokenTransfers = [];
    this.stxTransfers = [];
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setCreationFee(newFee: number): Result<boolean> {
    if (newFee < 0) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.creationFee = newFee;
    return { ok: true, value: true };
  }

  setMinReward(newMin: number): Result<boolean> {
    if (newMin <= 0) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.minReward = newMin;
    return { ok: true, value: true };
  }

  setMaxReward(newMax: number): Result<boolean> {
    if (newMax <= 0) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.maxReward = newMax;
    return { ok: true, value: true };
  }

  setClaimDeposit(newDeposit: number): Result<boolean> {
    if (newDeposit <= 0) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.claimDeposit = newDeposit;
    return { ok: true, value: true };
  }

  createBounty(
    reward: number,
    description: string,
    deadline: number,
    bountyType: string,
    location: string,
    currency: string
  ): Result<number> {
    if (this.state.nextBountyId >= this.state.maxBounties) return { ok: false, value: ERR_MAX_BOUNTIES_EXCEEDED };
    if (reward < this.state.minReward || reward > this.state.maxReward) return { ok: false, value: ERR_INVALID_REWARD };
    if (description.length === 0 || description.length > 256) return { ok: false, value: ERR_INVALID_DESCRIPTION };
    if (deadline <= this.blockHeight) return { ok: false, value: ERR_INVALID_DEADLINE };
    if (!["virtual", "in-person"].includes(bountyType)) return { ok: false, value: ERR_INVALID_BOUNTY_TYPE };
    if (location.length === 0 || location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (!["STX", "SOLVE"].includes(currency)) return { ok: false, value: ERR_INVALID_CURRENCY };
    if (this.state.bountiesByDescription.has(description)) return { ok: false, value: ERR_BOUNTY_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    this.tokenTransfers.push({ amount: reward, from: this.caller, to: "contract" });
    this.stxTransfers.push({ amount: this.state.creationFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextBountyId;
    const bounty: Bounty = {
      poster: this.caller,
      reward,
      description,
      deadline,
      isOpen: true,
      bountyType,
      timestamp: this.blockHeight,
      location,
      currency,
      status: true,
      minReward: this.state.minReward,
      maxReward: this.state.maxReward,
    };
    this.state.bounties.set(id, bounty);
    this.state.bountiesByDescription.set(description, id);
    this.state.nextBountyId++;
    return { ok: true, value: id };
  }

  claimBounty(bountyId: number): Result<boolean> {
    const bounty = this.state.bounties.get(bountyId);
    if (!bounty) return { ok: false, value: false };
    if (!bounty.isOpen) return { ok: false, value: false };
    if (this.state.bountyClaims.has(bountyId)) return { ok: false, value: false };

    this.tokenTransfers.push({ amount: this.state.claimDeposit, from: this.caller, to: "contract" });

    this.state.bountyClaims.set(bountyId, {
      solver: this.caller,
      deposit: this.state.claimDeposit,
      claimTimestamp: this.blockHeight,
      isClaimed: true,
    });
    return { ok: true, value: true };
  }

  closeBounty(bountyId: number, solver: string): Result<boolean> {
    const bounty = this.state.bounties.get(bountyId);
    if (!bounty) return { ok: false, value: false };
    const claim = this.state.bountyClaims.get(bountyId);
    if (!claim) return { ok: false, value: false };
    if (bounty.poster !== this.caller) return { ok: false, value: false };
    if (!bounty.isOpen) return { ok: false, value: false };
    if (claim.solver !== solver) return { ok: false, value: false };

    const updated: Bounty = { ...bounty, isOpen: false, status: false };
    this.state.bounties.set(bountyId, updated);

    this.tokenTransfers.push({ amount: bounty.reward, from: "contract", to: solver });
    this.tokenTransfers.push({ amount: claim.deposit, from: "contract", to: solver });

    return { ok: true, value: true };
  }

  getBounty(id: number): Bounty | null {
    return this.state.bounties.get(id) || null;
  }

  updateBounty(id: number, updateReward: number, updateDescription: string, updateDeadline: number): Result<boolean> {
    const bounty = this.state.bounties.get(id);
    if (!bounty) return { ok: false, value: false };
    if (bounty.poster !== this.caller) return { ok: false, value: false };
    if (updateReward < this.state.minReward || updateReward > this.state.maxReward) return { ok: false, value: false };
    if (updateDescription.length === 0 || updateDescription.length > 256) return { ok: false, value: false };
    if (updateDeadline <= this.blockHeight) return { ok: false, value: false };
    if (this.state.bountiesByDescription.has(updateDescription) && this.state.bountiesByDescription.get(updateDescription) !== id) {
      return { ok: false, value: false };
    }

    const updated: Bounty = {
      ...bounty,
      reward: updateReward,
      description: updateDescription,
      deadline: updateDeadline,
      timestamp: this.blockHeight,
    };
    this.state.bounties.set(id, updated);
    this.state.bountiesByDescription.delete(bounty.description);
    this.state.bountiesByDescription.set(updateDescription, id);
    this.state.bountyUpdates.set(id, {
      updateReward,
      updateDescription,
      updateDeadline,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getBountyCount(): Result<number> {
    return { ok: true, value: this.state.nextBountyId };
  }

  checkBountyExistence(description: string): Result<boolean> {
    return { ok: true, value: this.state.bountiesByDescription.has(description) };
  }
}

describe("BountyContract", () => {
  let contract: BountyContractMock;

  beforeEach(() => {
    contract = new BountyContractMock();
    contract.reset();
  });

  it("creates a bounty successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.createBounty(
      500,
      "Fix bug",
      100,
      "virtual",
      "Online",
      "STX"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const bounty = contract.getBounty(0);
    expect(bounty?.reward).toBe(500);
    expect(bounty?.description).toBe("Fix bug");
    expect(bounty?.deadline).toBe(100);
    expect(bounty?.bountyType).toBe("virtual");
    expect(bounty?.location).toBe("Online");
    expect(bounty?.currency).toBe("STX");
    expect(contract.tokenTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "contract" }]);
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate bounty descriptions", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "Fix bug",
      100,
      "virtual",
      "Online",
      "STX"
    );
    const result = contract.createBounty(
      600,
      "Fix bug",
      200,
      "in-person",
      "City",
      "SOLVE"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_BOUNTY_ALREADY_EXISTS);
  });

  it("rejects bounty creation without authority contract", () => {
    const result = contract.createBounty(
      500,
      "NoAuth",
      100,
      "virtual",
      "Online",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid reward", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.createBounty(
      50,
      "InvalidReward",
      100,
      "virtual",
      "Online",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_REWARD);
  });

  it("rejects invalid description", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.createBounty(
      500,
      "",
      100,
      "virtual",
      "Online",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DESCRIPTION);
  });

  it("rejects invalid bounty type", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.createBounty(
      500,
      "InvalidType",
      100,
      "invalid",
      "Online",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_BOUNTY_TYPE);
  });

  it("claims a bounty successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "ClaimTest",
      100,
      "virtual",
      "Online",
      "STX"
    );
    const result = contract.claimBounty(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const claim = contract.state.bountyClaims.get(0);
    expect(claim?.solver).toBe("ST1TEST");
    expect(claim?.deposit).toBe(10);
    expect(contract.tokenTransfers[1]).toEqual({ amount: 10, from: "ST1TEST", to: "contract" });
  });

  it("rejects claim on closed bounty", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "ClosedTest",
      100,
      "virtual",
      "Online",
      "STX"
    );
    contract.claimBounty(0);
    contract.closeBounty(0, "ST1TEST");
    const result = contract.claimBounty(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("closes a bounty successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "CloseTest",
      100,
      "virtual",
      "Online",
      "STX"
    );
    contract.claimBounty(0);
    const result = contract.closeBounty(0, "ST1TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const bounty = contract.getBounty(0);
    expect(bounty?.isOpen).toBe(false);
    expect(bounty?.status).toBe(false);
    expect(contract.tokenTransfers[2]).toEqual({ amount: 500, from: "contract", to: "ST1TEST" });
    expect(contract.tokenTransfers[3]).toEqual({ amount: 10, from: "contract", to: "ST1TEST" });
  });

  it("rejects close by non-poster", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "NonPoster",
      100,
      "virtual",
      "Online",
      "STX"
    );
    contract.claimBounty(0);
    contract.caller = "ST3FAKE";
    const result = contract.closeBounty(0, "ST1TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects close with invalid solver", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "InvalidSolver",
      100,
      "virtual",
      "Online",
      "STX"
    );
    contract.claimBounty(0);
    const result = contract.closeBounty(0, "ST3FAKE");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("updates a bounty successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "OldDesc",
      100,
      "virtual",
      "Online",
      "STX"
    );
    const result = contract.updateBounty(0, 600, "NewDesc", 200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const bounty = contract.getBounty(0);
    expect(bounty?.reward).toBe(600);
    expect(bounty?.description).toBe("NewDesc");
    expect(bounty?.deadline).toBe(200);
    const update = contract.state.bountyUpdates.get(0);
    expect(update?.updateReward).toBe(600);
    expect(update?.updateDescription).toBe("NewDesc");
    expect(update?.updateDeadline).toBe(200);
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent bounty", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateBounty(99, 600, "NewDesc", 200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-poster", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "TestBounty",
      100,
      "virtual",
      "Online",
      "STX"
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateBounty(0, 600, "NewDesc", 200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets creation fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setCreationFee(2000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.creationFee).toBe(2000);
    contract.createBounty(
      500,
      "TestBounty",
      100,
      "virtual",
      "Online",
      "STX"
    );
    expect(contract.stxTransfers).toEqual([{ amount: 2000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects creation fee change without authority contract", () => {
    const result = contract.setCreationFee(2000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct bounty count", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "Bounty1",
      100,
      "virtual",
      "Online",
      "STX"
    );
    contract.createBounty(
      600,
      "Bounty2",
      200,
      "in-person",
      "City",
      "SOLVE"
    );
    const result = contract.getBountyCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks bounty existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createBounty(
      500,
      "TestBounty",
      100,
      "virtual",
      "Online",
      "STX"
    );
    const result = contract.checkBountyExistence("TestBounty");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkBountyExistence("NonExistent");
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses bounty parameters with Clarity types", () => {
    const desc = stringAsciiCV("TestBounty");
    const reward = uintCV(500);
    const deadline = uintCV(100);
    expect(desc.value).toBe("TestBounty");
    expect(reward.value).toEqual(BigInt(500));
    expect(deadline.value).toEqual(BigInt(100));
  });

  it("rejects bounty creation with empty description", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.createBounty(
      500,
      "",
      100,
      "virtual",
      "Online",
      "STX"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DESCRIPTION);
  });

  it("rejects bounty creation with max bounties exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxBounties = 1;
    contract.createBounty(
      500,
      "Bounty1",
      100,
      "virtual",
      "Online",
      "STX"
    );
    const result = contract.createBounty(
      600,
      "Bounty2",
      200,
      "in-person",
      "City",
      "SOLVE"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_BOUNTIES_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets min reward successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setMinReward(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.minReward).toBe(200);
  });

  it("sets max reward successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setMaxReward(2000000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.maxReward).toBe(2000000);
  });

  it("sets claim deposit successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setClaimDeposit(20);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.claimDeposit).toBe(20);
  });
});