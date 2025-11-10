;; RewardDistributor.clar

(impl-trait .trait-sip-010.sip-010-trait)

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-EPOCH u101)
(define-constant ERR-INVALID-REWARD-AMOUNT u102)
(define-constant ERR-INVALID-THRESHOLD u103)
(define-constant ERR-DISTRIBUTION-NOT-READY u104)
(define-constant ERR-CLAIM-NOT-ELIGIBLE u105)
(define-constant ERR-POOL-INSUFFICIENT u106)
(define-constant ERR-INVALID-SOLVER u107)
(define-constant ERR-EPOCH-ALREADY-RUN u108)
(define-constant ERR-INVALID-PERCENTAGE u109)
(define-constant ERR-MAX-SOLVERS-EXCEEDED u110)
(define-constant ERR-INVALID-DISTRIBUTION-CAP u111)
(define-constant ERR-CLAIM-PERIOD-EXPIRED u112)
(define-constant ERR-REWARD-CLAIMED u113)

(define-data-var next-epoch uint u0)
(define-data-var current-epoch uint u0)
(define-data-var epoch-duration uint u100)
(define-data-var reward-threshold uint u50)
(define-data-var max-solvers uint u100)
(define-data-var distribution-cap uint u1000000)
(define-data-var total-rewards-distributed uint u0)
(define-data-var authority principal tx-sender)

(define-map reward-pool { token: (string-ascii 12) } uint)
(define-map solver-rewards 
  { solver: principal, epoch: uint } 
  { amount: uint, claimed: bool, score: uint }
)
(define-map epoch-distributions 
  uint 
  { total-distributed: uint, solvers-count: uint, start-block: uint, end-block: uint }
)
(define-map solver-eligibility 
  principal 
  { total-score: uint, epochs-participated: uint, last-claim-epoch: uint }
)

(define-fungible-token solve-token u1000000000)

(define-read-only (get-reward-pool (token (string-ascii 12)))
  (map-get? reward-pool { token: token })
)

(define-read-only (get-solver-reward (solver principal) (epoch uint))
  (map-get? solver-rewards { solver: solver, epoch: epoch })
)

(define-read-only (get-epoch-distribution (epoch uint))
  (map-get? epoch-distributions epoch)
)

(define-read-only (get-solver-eligibility (solver principal))
  (map-get? solver-eligibility solver)
)

(define-read-only (get-current-epoch)
  (var-get current-epoch)
)

(define-read-only (get-next-epoch)
  (var-get next-epoch)
)

(define-read-only (get-total-rewards-distributed)
  (var-get total-rewards-distributed)
)

(define-private (validate-authority)
  (asserts! (is-eq tx-sender (var-get authority)) (err ERR-NOT-AUTHORIZED))
  (ok true)
)

(define-private (validate-epoch (epoch uint))
  (if (>= epoch (var-get current-epoch)) 
      (ok true) 
      (err ERR-INVALID-EPOCH))
)

(define-private (validate-reward-amount (amount uint))
  (if (and (> amount u0) (<= amount (var-get distribution-cap))) 
      (ok true) 
      (err ERR-INVALID-REWARD-AMOUNT))
)

(define-private (validate-threshold (threshold uint))
  (if (and (> threshold u0) (<= threshold u100)) 
      (ok true) 
      (err ERR-INVALID-THRESHOLD))
)

(define-private (validate-percentage (percentage uint))
  (if (and (> percentage u0) (<= percentage u100)) 
      (ok true) 
      (err ERR-INVALID-PERCENTAGE))
)

(define-private (validate-solver-score (score uint))
  (if (>= score (var-get reward-threshold)) 
      (ok true) 
      (err ERR-INVALID-SOLVER))
)

(define-private (calculate-distribution-amount (total-pool uint) (solvers-count uint))
  (/ (* total-pool solvers-count) (var-get max-solvers))
)

(define-private (update-solver-eligibility (solver principal) (score uint))
  (let ((eligibility (unwrap! (map-get? solver-eligibility solver) 
                              { total-score: score, epochs-participated: u1, last-claim-epoch: (var-get current-epoch) })))
    (map-set solver-eligibility solver 
             { total-score: (+ (get total-score eligibility) score), 
               epochs-participated: (+ (get epochs-participated eligibility) u1), 
               last-claim-epoch: (var-get current-epoch) })
    (ok true)
  )
)

(define-public (set-authority (new-authority principal))
  (begin
    (try! (validate-authority))
    (var-set authority new-authority)
    (ok true))
)

(define-public (set-epoch-duration (new-duration uint))
  (begin
    (try! (validate-authority))
    (asserts! (> new-duration u0) (err ERR-INVALID-EPOCH))
    (var-set epoch-duration new-duration)
    (ok true))
)

(define-public (set-reward-threshold (new-threshold uint))
  (begin
    (try! (validate-authority))
    (try! (validate-threshold new-threshold))
    (var-set reward-threshold new-threshold)
    (ok true))
)

(define-public (set-max-solvers (new-max uint))
  (begin
    (try! (validate-authority))
    (asserts! (> new-max u0) (err ERR-MAX-SOLVERS-EXCEEDED))
    (var-set max-solvers new-max)
    (ok true))
)

(define-public (set-distribution-cap (new-cap uint))
  (begin
    (try! (validate-authority))
    (try! (validate-reward-amount new-cap))
    (var-set distribution-cap new-cap)
    (ok true))
)

(define-public (fund-pool (amount uint) (token (string-ascii 12)))
  (begin
    (try! (validate-reward-amount amount))
    (let ((current-pool (default-to u0 (map-get? reward-pool { token: token }))))
      (map-set reward-pool { token: token } (+ current-pool amount))
      (print { event: "pool-funded", token: token, amount: amount })
      (ok true))
  )
)

(define-public (distribute-rewards (epoch uint) (solvers (list 100 { solver: principal, score: uint })) (total-pool uint))
  (let ((solvers-count (len solvers)))
    (asserts! (is-eq epoch (var-get current-epoch)) (err ERR-INVALID-EPOCH))
    (asserts! (< solvers-count (var-get max-solvers)) (err ERR-MAX-SOLVERS-EXCEEDED))
    (asserts! (>= total-pool (var-get distribution-cap)) (err ERR-POOL-INSUFFICIENT))
    (try! (validate-epoch epoch))
    (let ((dist-amount (calculate-distribution-amount total-pool solvers-count)))
      (fold
        (lambda (solver-entry prev-result)
          (let ((solver (get solver solver-entry)) (score (get score solver-entry)))
            (if (is-err prev-result)
                prev-result
                (begin
                  (try! (validate-solver-score score))
                  (try! (update-solver-eligibility solver score))
                  (let ((reward (/ (* dist-amount score) (fold (lambda (s acc) (+ acc (get score s))) u0 solvers))))
                    (map-set solver-rewards { solver: solver, epoch: epoch } 
                             { amount: reward, claimed: false, score: score })
                    (var-set total-rewards-distributed (+ (var-get total-rewards-distributed) reward))
                    (ok true))))))
        solvers
        (ok true))
      (map-set epoch-distributions epoch 
               { total-distributed: (* dist-amount solvers-count), 
                 solvers-count: solvers-count, 
                 start-block: block-height, 
                 end-block: (+ block-height (var-get epoch-duration)) })
      (var-set current-epoch (+ (var-get current-epoch) u1))
      (print { event: "rewards-distributed", epoch: epoch, solvers-count: solvers-count })
      (ok solvers-count)))
)

(define-public (claim-reward (epoch uint))
  (let ((reward-entry (unwrap! (map-get? solver-rewards { solver: tx-sender, epoch: epoch }) 
                               (err ERR-CLAIM-NOT-ELIGIBLE)))
        (amount (get amount reward-entry))
        (claimed (get claimed reward-entry)))
    (asserts! (not claimed) (err ERR-REWARD-CLAIMED))
    (asserts! (<= epoch (+ (var-get current-epoch) u1)) (err ERR-CLAIM-PERIOD-EXPIRED))
    (map-set solver-rewards { solver: tx-sender, epoch: epoch } 
             (merge reward-entry { claimed: true }))
    (try! (contract-call? .solve-token transfer amount tx-sender (as-contract tx-sender)))
    (as-contract (contract-call? .solve-token transfer amount (as-contract tx-sender) tx-sender))
    (print { event: "reward-claimed", solver: tx-sender, epoch: epoch, amount: amount })
    (ok amount))
)

(define-public (transfer (amount uint) (sender principal) (recipient principal))
  (begin
    (asserts! (or (is-eq tx-sender sender) (is-eq tx-sender (var-get authority))) (err ERR-NOT-AUTHORIZED))
    (ft-transfer? solve-token amount sender recipient))
)

(define-public (get-balance (owner principal))
  (ft-get-balance solve-token owner)
)

(define-public (set-logo (logo-uri (string-ascii 80)))
  (begin
    (try! (validate-authority))
    (ok true))
)

(define-public (set-token-uri (token-uri (string-ascii 80)))
  (begin
    (try! (validate-authority))
    (ok true))
)

(define-public (mint (amount uint) (recipient principal))
  (begin
    (try! (validate-authority))
    (try! (validate-reward-amount amount))
    (ft-mint? solve-token amount recipient))
)

(define-public (burn (amount uint) (sender principal))
  (begin
    (try! (validate-authority))
    (ft-burn? solve-token amount sender))
)