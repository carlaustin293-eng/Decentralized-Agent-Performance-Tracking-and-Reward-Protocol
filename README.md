# SolveChain: Decentralized Agent Performance Tracking and Reward Protocol

## Overview

SolveChain is a Web3 project built on the Stacks blockchain using Clarity smart contracts. It provides a decentralized platform for tracking agent (solver) performance in resolving real-world problems, both virtual and in-person. Users can post bounties for issues like technical support, freelance tasks, community repairs, or even global challenges such as environmental cleanups or open-source bug fixes. Solvers compete to provide resolutions, with their performance tracked on-chain based on success rates, resolution speed, and user-verified outcomes. Top performers are rewarded with native tokens (SOLVE) from a community-funded pool, incentivizing high-quality, efficient problem-solving.

This project addresses real-world problems by:
- **Decentralizing crowdsourced solutions**: Reduces reliance on centralized platforms like TaskRabbit or Upwork, which often have high fees, censorship, or geographic biases.
- **Promoting global collaboration**: Enables virtual resolutions (e.g., remote tech support) and in-person tasks (e.g., local repairs) with verifiable outcomes via blockchain.
- **Incentivizing excellence**: Tracks and rewards solvers based on metrics, solving issues like low motivation in volunteer-based systems or fraud in gig economies.
- **Enhancing transparency**: All performance data, bounties, and rewards are on-chain, reducing disputes and building trust in freelance/problem-solving markets.

SolveChain uses the Stacks ecosystem for Bitcoin-secured transactions, ensuring security and scalability. The protocol involves 7 core smart contracts written in Clarity, focusing on modularity, security, and efficiency.

## Key Features

- **Bounty Posting**: Users stake tokens to create bounties with descriptions, deadlines, and resolution types (virtual/in-person).
- **Solution Submission**: Solvers claim bounties, submit proofs (e.g., links, photos, or on-chain attestations), and get verified by bounty posters or community votes.
- **Performance Tracking**: On-chain metrics for each solver, including success rate, average resolution time, and ratings.
- **Token Rewards**: Top solvers (e.g., top 10% by performance score) receive periodic token distributions from a reward pool.
- **Governance**: Token holders vote on protocol upgrades, reward parameters, and dispute resolutions.
- **Integration with Real-World Verifications**: Supports off-chain oracles (e.g., via Chainlink on Stacks) for in-person proof verification, but keeps core logic on-chain.

## Tokenomics

- **SOLVE Token**: Fungible token (SIP-10 compliant) used for staking bounties, rewarding solvers, and governance.
- **Supply**: Initial mint of 1,000,000 SOLVE; additional emissions via rewards.
- **Utility**:
  - Staking for bounties.
  - Earning rewards for top performance.
  - Voting in DAO proposals.
- **Reward Pool**: Funded by transaction fees (1% on bounty posts) and community donations.

## Smart Contracts

SolveChain consists of 7 solid Clarity smart contracts, designed with security best practices: read-only functions for queries, private functions for internal logic, and error handling for all edge cases. Contracts are modular, with clear interfaces for interoperability. Below is a high-level description of each; full code would be in separate `.clar` files.

### 1. TokenContract.clar (SIP-10 Fungible Token)
   - **Purpose**: Manages the SOLVE token, including minting, burning, transfers, and balances.
   - **Key Functions**:
     - `transfer`: Transfers tokens between principals.
     - `mint`: Mints new tokens (restricted to governance or reward distributor).
     - `burn`: Burns tokens (e.g., for failed bounties).
     - `get-balance`: Read-only balance query.
   - **Security**: Only authorized contracts can mint/burn; uses Clarity's built-in principal checks.

### 2. BountyContract.clar
   - **Purpose**: Handles creation, management, and closure of bounties (problems to solve).
   - **Key Functions**:
     - `create-bounty`: Posts a new bounty with description, reward amount, deadline, and type (virtual/in-person). Requires staking SOLVE.
     - `claim-bounty`: Allows solvers to claim an open bounty (locks a small deposit).
     - `close-bounty`: Bounty poster closes it after verification, releasing rewards.
     - `get-bounty-details`: Read-only query for bounty info.
   - **Security**: Timelocks prevent premature closure; escrow mechanism holds staked tokens.

### 3. SolutionContract.clar
   - **Purpose**: Manages submission and verification of solutions for bounties.
   - **Key Functions**:
     - `submit-solution`: Solver submits proof (e.g., string description or hash of evidence).
     - `verify-solution`: Bounty poster or voters approve/reject the solution.
     - `dispute-solution`: Initiates a governance vote for contested verifications.
     - `get-solution-status`: Read-only status query.
   - **Security**: Uses nonces to prevent replay attacks; integrates with oracles for in-person proofs.

### 4. PerformanceTracker.clar
   - **Purpose**: Tracks solver performance metrics on-chain.
   - **Key Functions**:
     - `update-performance`: Updates a solver's stats after a bounty resolution (success/fail, time taken, rating).
     - `calculate-score`: Computes a composite score (e.g., weighted average of success rate, speed, ratings).
     - `get-solver-stats`: Read-only query for a solver's performance data.
     - `rank-solvers`: Returns top solvers based on scores (for reward eligibility).
   - **Security**: Only called by verified contracts (e.g., SolutionContract); uses maps for efficient storage.

### 5. RewardDistributor.clar
   - **Purpose**: Distributes SOLVE tokens to top solvers periodically.
   - **Key Functions**:
     - `distribute-rewards`: Called at epochs (e.g., every 100 blocks); allocates tokens from pool to top solvers.
     - `fund-pool`: Adds tokens to the reward pool (from fees or donations).
     - `claim-reward`: Eligible solvers claim their share.
     - `get-pool-balance`: Read-only pool query.
   - **Security**: Epoch-based to prevent spam; proportional distribution based on scores.

### 6. GovernanceContract.clar
   - **Purpose**: Enables DAO-style governance for protocol decisions.
   - **Key Functions**:
     - `create-proposal`: Token holders propose changes (e.g., reward rates, contract upgrades).
     - `vote-on-proposal`: Weighted voting with SOLVE tokens.
     - `execute-proposal`: Auto-executes if quorum met.
     - `get-proposal-details`: Read-only proposal query.
   - **Security**: Quadratic voting to prevent whale dominance; timelocks for executions.

### 7. OracleIntegrator.clar
   - **Purpose**: Integrates with external oracles for verifying in-person resolutions (e.g., GPS proofs or photo hashes).
   - **Key Functions**:
     - `submit-oracle-data`: Oracle feeds submit verification data.
     - `validate-proof`: Checks oracle data against solution submissions.
     - `register-oracle`: Adds trusted oracles via governance.
     - `get-oracle-status`: Read-only oracle query.
   - **Security**: Multi-oracle consensus to avoid single points of failure; fallback to community voting.

## Architecture

- **Intercontract Calls**: Contracts interact via traits (Clarity interfaces) for loose coupling. E.g., BountyContract calls TokenContract for transfers.
- **Deployment**: Deploy on Stacks mainnet/testnet using Clarinet or Stacks CLI.
- **Frontend Integration**: A dApp (e.g., built with React and Hiro Wallet) interacts with these contracts via Stacks.js.
- **Scalability**: Uses Stacks' microblocks for faster confirmations; data stored in maps/lists for efficiency.

## Installation and Setup

1. **Prerequisites**:
   - Install Clarinet: `cargo install clarinet`.
   - Stacks Wallet for testing.

2. **Clone Repository**:
   ```
   git clone `git clone <repo-url>`
   cd solvechain
   ```

3. **Deploy Contracts**:
   - Use `clarinet integrate` for local testing.
   - Deploy to testnet: `clarinet deploy`.

4. **Run Tests**:
   - Each contract has unit tests in `tests/` directory.
   - Run: `clarinet test`.

## Usage Example

- Post a Bounty: Call `BountyContract::create-bounty` with details.
- Submit Solution: Call `SolutionContract::submit-solution`.
- Track Performance: Query `PerformanceTracker::get-solver-stats`.
- Claim Rewards: After epoch, call `RewardDistributor::claim-reward`.

## Roadmap

- **Q1 2026**: Launch MVP on Stacks testnet.
- **Q2 2026**: Integrate oracles and mobile app for in-person verifications.
- **Q3 2026**: Token airdrop and mainnet launch.
- **Future**: Cross-chain bridges to Bitcoin/Ethereum.

## Contributing

Contributions welcome! Fork the repo, create a branch, and submit a PR. Focus on security audits for Clarity code.

## License

MIT License. See LICENSE file for details.