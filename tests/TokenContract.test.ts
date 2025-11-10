// TokenContract.test.ts
import { describe, it, expect, beforeEach } from "vitest";

const ERR_NOT_AUTHORIZED = 100n;
const ERR_PAUSED = 101n;
const ERR_INSUFFICIENT_BALANCE = 102n;
const ERR_INSUFFICIENT_ALLOWANCE = 103n;
const ERR_INVALID_AMOUNT = 104n;
const ERR_MINTER_NOT_SET = 105n;
const ERR_BURNER_NOT_SET = 106n;
const ERR_OVERFLOW = 107n;
const ERR_UNDERFLOW = 108n;
const ERR_ALREADY_MINTED = 109n;
const ERR_MAX_SUPPLY_EXCEEDED = 110n;

interface TokenState {
  totalSupply: bigint;
  admin: string;
  minter: string | null;
  burner: string | null;
  paused: boolean;
  balances: Map<string, bigint>;
  allowances: Map<string, { owner: string; spender: string; allowance: bigint }>;
  mintEvents: Map<bigint, { to: string; amount: bigint }>;
  burnEvents: Map<bigint, { from: string; amount: bigint }>;
  nextMintId: bigint;
  nextBurnId: bigint;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class TokenMock {
  state: TokenState;
  caller: string = "ST1TEST";

  constructor() {
    this.reset();
  }

  reset(): void {
    this.state = {
      totalSupply: 1000000n,
      admin: "ST1TEST",
      minter: null,
      burner: null,
      paused: false,
      balances: new Map([["ST1TEST", 1000000n]]),
      allowances: new Map(),
      mintEvents: new Map(),
      burnEvents: new Map(),
      nextMintId: 0n,
      nextBurnId: 0n,
    };
    this.caller = "ST1TEST";
  }

  setAdmin(newAdmin: string): Result<boolean> {
    if (this.caller !== this.state.admin) {
      return { ok: false, value: 100n };
    }
    this.state.admin = newAdmin;
    return { ok: true, value: true };
  }

  setMinter(newMinter: string | null): Result<boolean> {
    if (this.caller !== this.state.admin) {
      return { ok: false, value: 100n };
    }
    this.state.minter = newMinter;
    return { ok: true, value: true };
  }

  setBurner(newBurner: string | null): Result<boolean> {
    if (this.caller !== this.state.admin) {
      return { ok: false, value: 100n };
    }
    this.state.burner = newBurner;
    return { ok: true, value: true };
  }

  pause(pauseState: boolean): Result<boolean> {
    if (this.caller !== this.state.admin) {
      return { ok: false, value: 100n };
    }
    this.state.paused = pauseState;
    return { ok: true, value: true };
  }

  transfer(amount: bigint, from: string, to: string): Result<boolean> {
    if (this.state.paused) {
      return { ok: false, value: 101n };
    }
    if (amount <= 0n) {
      return { ok: false, value: 104n };
    }
    if (this.caller !== from) {
      return { ok: false, value: 100n };
    }
    const balance = this.state.balances.get(from) || 0n;
    if (balance < amount) {
      return { ok: false, value: 102n };
    }
    this.updateBalances(from, to, amount);
    return { ok: true, value: true };
  }

  transferFrom(amount: bigint, from: string, to: string, spender: string): Result<boolean> {
    if (this.state.paused) {
      return { ok: false, value: 101n };
    }
    if (amount <= 0n) {
      return { ok: false, value: 104n };
    }
    const balance = this.state.balances.get(from) || 0n;
    if (balance < amount) {
      return { ok: false, value: 102n };
    }
    const allowanceKey = `${from}-${spender}`;
    const allowance = this.getAllowanceValue(allowanceKey);
    if (allowance < amount) {
      return { ok: false, value: 103n };
    }
    this.updateAllowance(from, spender, allowance - amount);
    this.updateBalances(from, to, amount);
    return { ok: true, value: true };
  }

  approve(spender: string, amount: bigint): Result<boolean> {
    if (this.state.paused) {
      return { ok: false, value: 101n };
    }
    if (amount <= 0n) {
      return { ok: false, value: 104n };
    }
    const allowanceKey = `${this.caller}-${spender}`;
    this.state.allowances.set(allowanceKey, { owner: this.caller, spender, allowance: amount });
    return { ok: true, value: true };
  }

  mint(to: string, amount: bigint): Result<boolean> {
    if (this.state.paused) {
      return { ok: false, value: 101n };
    }
    if (amount <= 0n) {
      return { ok: false, value: 104n };
    }
    if (this.state.minter === null || this.caller !== this.state.minter) {
      return { ok: false, value: 100n };
    }
    if (this.state.totalSupply + amount > 1000000n) {
      return { ok: false, value: 110n };
    }
    this.state.totalSupply += amount;
    this.updateBalance(to, (this.state.balances.get(to) || 0n) + amount);
    const nextId = this.state.nextMintId;
    this.state.mintEvents.set(nextId, { to, amount });
    this.state.nextMintId++;
    return { ok: true, value: true };
  }

  burn(from: string, amount: bigint): Result<boolean> {
    if (this.state.paused) {
      return { ok: false, value: 101n };
    }
    if (amount <= 0n) {
      return { ok: false, value: 104n };
    }
    if (this.state.burner === null || this.caller !== this.state.burner) {
      return { ok: false, value: 100n };
    }
    const balance = this.state.balances.get(from) || 0n;
    if (balance < amount) {
      return { ok: false, value: 102n };
    }
    this.state.totalSupply -= amount;
    this.updateBalance(from, balance - amount);
    const nextId = this.state.nextBurnId;
    this.state.burnEvents.set(nextId, { from, amount });
    this.state.nextBurnId++;
    return { ok: true, value: true };
  }

  private updateBalance(account: string, newBalance: bigint): void {
    if (newBalance === 0n) {
      this.state.balances.delete(account);
    } else {
      this.state.balances.set(account, newBalance);
    }
  }

  private updateBalances(from: string, to: string, amount: bigint): void {
    const fromBalance = (this.state.balances.get(from) || 0n) - amount;
    const toBalance = (this.state.balances.get(to) || 0n) + amount;
    this.updateBalance(from, fromBalance);
    this.updateBalance(to, toBalance);
  }

  private updateAllowance(owner: string, spender: string, newAllowance: bigint): void {
    const key = `${owner}-${spender}`;
    this.state.allowances.set(key, { owner, spender, allowance: newAllowance });
  }

  private getAllowanceValue(key: string): bigint {
    const allowance = this.state.allowances.get(key);
    return allowance ? allowance.allowance : 0n;
  }

  getBalance(account: string): bigint {
    return this.state.balances.get(account) || 0n;
  }

  getAllowance(owner: string, spender: string): bigint {
    const key = `${owner}-${spender}`;
    return this.getAllowanceValue(key);
  }

  getTotalSupply(): bigint {
    return this.state.totalSupply;
  }

  getMinter(): string | null {
    return this.state.minter;
  }

  getBurner(): string | null {
    return this.state.burner;
  }

  isPaused(): boolean {
    return this.state.paused;
  }
}

describe("TokenContract", () => {
  let contract: TokenMock;

  beforeEach(() => {
    contract = new TokenMock();
    contract.reset();
  });

  it("initializes with correct admin balance and total supply", () => {
    expect(contract.getBalance("ST1TEST")).toBe(1000000n);
    expect(contract.getTotalSupply()).toBe(1000000n);
    expect(contract.isPaused()).toBe(false);
  });

  it("sets new admin successfully", () => {
    const result = contract.setAdmin("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });

  it("rejects setting admin by non-admin", () => {
    contract.caller = "ST2TEST";
    const result = contract.setAdmin("ST3TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets minter successfully", () => {
    const result = contract.setMinter("ST2TEST");
    expect(result.ok).toBe(true);
    expect(contract.getMinter()).toBe("ST2TEST");
  });

  it("rejects setting minter by non-admin", () => {
    contract.caller = "ST2TEST";
    const result = contract.setMinter("ST3TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets burner successfully", () => {
    const result = contract.setBurner("ST2TEST");
    expect(result.ok).toBe(true);
    expect(contract.getBurner()).toBe("ST2TEST");
  });

  it("rejects setting burner by non-admin", () => {
    contract.caller = "ST2TEST";
    const result = contract.setBurner("ST3TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("pauses the contract successfully", () => {
    const result = contract.pause(true);
    expect(result.ok).toBe(true);
    expect(contract.isPaused()).toBe(true);
  });

  it("rejects pause by non-admin", () => {
    contract.caller = "ST2TEST";
    const result = contract.pause(true);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("transfers tokens successfully", () => {
    const result = contract.transfer(100n, "ST1TEST", "ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST1TEST")).toBe(999900n);
    expect(contract.getBalance("ST2TEST")).toBe(100n);
  });

  it("rejects transfer when paused", () => {
    contract.pause(true);
    const result = contract.transfer(100n, "ST1TEST", "ST2TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PAUSED);
  });

  it("rejects transfer with insufficient balance", () => {
    const result = contract.transfer(1000001n, "ST1TEST", "ST2TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_BALANCE);
  });

  it("rejects transfer by unauthorized caller", () => {
    contract.caller = "ST2TEST";
    const result = contract.transfer(100n, "ST1TEST", "ST3TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("approves allowance successfully", () => {
    const result = contract.approve("ST2TEST", 500n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getAllowance("ST1TEST", "ST2TEST")).toBe(500n);
  });

  it("rejects approve when paused", () => {
    contract.pause(true);
    const result = contract.approve("ST2TEST", 500n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PAUSED);
  });

  it("transfers from successfully", () => {
    contract.approve("ST2TEST", 500n);
    contract.caller = "ST2TEST";
    const result = contract.transferFrom(200n, "ST1TEST", "ST3TEST", "ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST1TEST")).toBe(999800n);
    expect(contract.getBalance("ST3TEST")).toBe(200n);
    expect(contract.getAllowance("ST1TEST", "ST2TEST")).toBe(300n);
  });

  it("rejects transfer from with insufficient allowance", () => {
    contract.approve("ST2TEST", 100n);
    contract.caller = "ST2TEST";
    const result = contract.transferFrom(200n, "ST1TEST", "ST3TEST", "ST2TEST");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_ALLOWANCE);
  });

  it("rejects mint without minter set", () => {
    const result = contract.mint("ST2TEST", 1000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects mint by non-minter", () => {
    contract.setMinter("ST1TEST");
    contract.caller = "ST2TEST";
    const result = contract.mint("ST3TEST", 1000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects mint exceeding max supply", () => {
    contract.setMinter("ST1TEST");
    const result = contract.mint("ST2TEST", 1n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_SUPPLY_EXCEEDED);
  });

  it("burns tokens successfully", () => {
    contract.setBurner("ST1TEST");
    const result = contract.burn("ST1TEST", 500n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getTotalSupply()).toBe(999500n);
    expect(contract.getBalance("ST1TEST")).toBe(999500n);
  });

  it("rejects burn without burner set", () => {
    const result = contract.burn("ST1TEST", 500n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects burn by non-burner", () => {
    contract.setBurner("ST1TEST");
    contract.caller = "ST2TEST";
    const result = contract.burn("ST2TEST", 500n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects burn with insufficient balance", () => {
    contract.setBurner("ST1TEST");
    const result = contract.burn("ST1TEST", 1000001n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_BALANCE);
  });

  it("rejects burn from unauthorized", () => {
    contract.setBurner("ST1TEST");
    contract.caller = "ST1TEST";
    const result = contract.burn("ST2TEST", 100n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_BALANCE);
  });

  it("handles zero allowance correctly", () => {
    expect(contract.getAllowance("ST1TEST", "ST2TEST")).toBe(0n);
  });

  it("updates balance to zero correctly", () => {
    contract.transfer(1000000n, "ST1TEST", "ST2TEST");
    expect(contract.getBalance("ST1TEST")).toBe(0n);
    expect(contract.state.balances.has("ST1TEST")).toBe(false);
  });
});