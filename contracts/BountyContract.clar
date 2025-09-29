(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-REWARD u101)
(define-constant ERR-INVALID-DEADLINE u102)
(define-constant ERR-INVALID-DESCRIPTION u103)
(define-constant ERR-INVALID-BOUNTY-TYPE u104)
(define-constant ERR-BOUNTY-ALREADY-EXISTS u105)
(define-constant ERR-BOUNTY-NOT-FOUND u106)
(define-constant ERR-INVALID-TIMESTAMP u107)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u108)
(define-constant ERR-INVALID-MIN-REWARD u109)
(define-constant ERR-INVALID-MAX-REWARD u110)
(define-constant ERR-BOUNTY-UPDATE-NOT-ALLOWED u111)
(define-constant ERR-INVALID-UPDATE-PARAM u112)
(define-constant ERR-MAX-BOUNTIES-EXCEEDED u113)
(define-constant ERR-INVALID-LOCATION u114)
(define-constant ERR-INVALID-CURRENCY u115)
(define-constant ERR-INVALID-STATUS u116)
(define-constant ERR-INVALID-CLAIM-DEPOSIT u117)
(define-constant ERR-BOUNTY-ALREADY-CLOSED u118)
(define-constant ERR-INVALID-VERIFICATION u119)
(define-constant ERR-INVALID-SOLVER u120)

(define-data-var next-bounty-id uint u0)
(define-data-var max-bounties uint u1000)
(define-data-var creation-fee uint u1000)
(define-data-var authority-contract (optional principal) none)
(define-data-var min-reward uint u100)
(define-data-var max-reward uint u1000000)
(define-data-var claim-deposit uint u10)

(define-map bounties
  uint
  {
    poster: principal,
    reward: uint,
    description: (string-ascii 256),
    deadline: uint,
    is-open: bool,
    bounty-type: (string-ascii 20),
    timestamp: uint,
    location: (string-ascii 100),
    currency: (string-ascii 20),
    status: bool,
    min-reward: uint,
    max-reward: uint
  }
)

(define-map bounties-by-description
  (string-ascii 256)
  uint)

(define-map bounty-updates
  uint
  {
    update-reward: uint,
    update-description: (string-ascii 256),
    update-deadline: uint,
    update-timestamp: uint,
    updater: principal
  }
)

(define-map bounty-claims
  uint
  {
    solver: principal,
    deposit: uint,
    claim-timestamp: uint,
    is-claimed: bool
  }
)

(define-read-only (get-bounty (id uint))
  (map-get? bounties id)
)

(define-read-only (get-bounty-updates (id uint))
  (map-get? bounty-updates id)
)

(define-read-only (get-bounty-claim (id uint))
  (map-get? bounty-claims id)
)

(define-read-only (is-bounty-registered (description (string-ascii 256)))
  (is-some (map-get? bounties-by-description description))
)

(define-private (validate-reward (reward uint))
  (let ((min (var-get min-reward)) (max (var-get max-reward)))
    (if (and (>= reward min) (<= reward max))
        (ok true)
        (err ERR-INVALID-REWARD))
  )
)

(define-private (validate-deadline (deadline uint))
  (if (> deadline block-height)
      (ok true)
      (err ERR-INVALID-DEADLINE))
)

(define-private (validate-description (desc (string-ascii 256)))
  (if (and (> (len desc) u0) (<= (len desc) u256))
      (ok true)
      (err ERR-INVALID-DESCRIPTION))
)

(define-private (validate-bounty-type (btype (string-ascii 20)))
  (if (or (is-eq btype "virtual") (is-eq btype "in-person"))
      (ok true)
      (err ERR-INVALID-BOUNTY-TYPE))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-location (loc (string-ascii 100)))
  (if (and (> (len loc) u0) (<= (len loc) u100))
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-currency (cur (string-ascii 20)))
  (if (or (is-eq cur "STX") (is-eq cur "SOLVE"))
      (ok true)
      (err ERR-INVALID-CURRENCY))
)

(define-private (validate-min-reward (min uint))
  (if (> min u0)
      (ok true)
      (err ERR-INVALID-MIN-REWARD))
)

(define-private (validate-max-reward (max uint))
  (if (> max u0)
      (ok true)
      (err ERR-INVALID-MAX-REWARD))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-private (validate-claim-deposit (deposit uint))
  (if (is-eq deposit (var-get claim-deposit))
      (ok true)
      (err ERR-INVALID-CLAIM-DEPOSIT))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-bounties (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-bounties new-max)
    (ok true)
  )
)

(define-public (set-creation-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set creation-fee new-fee)
    (ok true)
  )
)

(define-public (set-min-reward (new-min uint))
  (begin
    (try! (validate-min-reward new-min))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set min-reward new-min)
    (ok true)
  )
)

(define-public (set-max-reward (new-max uint))
  (begin
    (try! (validate-max-reward new-max))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-reward new-max)
    (ok true)
  )
)

(define-public (set-claim-deposit (new-deposit uint))
  (begin
    (asserts! (> new-deposit u0) (err ERR-INVALID-CLAIM-DEPOSIT))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set claim-deposit new-deposit)
    (ok true)
  )
)

(define-public (create-bounty
  (reward uint)
  (description (string-ascii 256))
  (deadline uint)
  (bounty-type (string-ascii 20))
  (location (string-ascii 100))
  (currency (string-ascii 20))
)
  (let (
        (next-id (var-get next-bounty-id))
        (current-max (var-get max-bounties))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-BOUNTIES-EXCEEDED))
    (try! (validate-reward reward))
    (try! (validate-description description))
    (try! (validate-deadline deadline))
    (try! (validate-bounty-type bounty-type))
    (try! (validate-location location))
    (try! (validate-currency currency))
    (asserts! (is-none (map-get? bounties-by-description description)) (err ERR-BOUNTY-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (contract-call? .TokenContract transfer reward tx-sender (as-contract tx-sender)))
      (try! (stx-transfer? (var-get creation-fee) tx-sender authority-recipient))
    )
    (map-set bounties next-id
      {
        poster: tx-sender,
        reward: reward,
        description: description,
        deadline: deadline,
        is-open: true,
        bounty-type: bounty-type,
        timestamp: block-height,
        location: location,
        currency: currency,
        status: true,
        min-reward: (var-get min-reward),
        max-reward: (var-get max-reward)
      }
    )
    (map-set bounties-by-description description next-id)
    (var-set next-bounty-id (+ next-id u1))
    (print { event: "bounty-created", id: next-id })
    (ok next-id)
  )
)

(define-public (claim-bounty (bounty-id uint))
  (let ((bounty (unwrap! (map-get? bounties bounty-id) (err ERR-BOUNTY-NOT-FOUND))))
    (asserts! (get is-open bounty) (err ERR-BOUNTY-ALREADY-CLOSED))
    (asserts! (is-none (map-get? bounty-claims bounty-id)) (err ERR-NOT-AUTHORIZED))
    (try! (contract-call? .TokenContract transfer (var-get claim-deposit) tx-sender (as-contract tx-sender)))
    (map-set bounty-claims bounty-id
      {
        solver: tx-sender,
        deposit: (var-get claim-deposit),
        claim-timestamp: block-height,
        is-claimed: true
      }
    )
    (print { event: "bounty-claimed", id: bounty-id, solver: tx-sender })
    (ok true)
  )
)

(define-public (close-bounty (bounty-id uint) (solver principal))
  (let ((bounty (unwrap! (map-get? bounties bounty-id) (err ERR-BOUNTY-NOT-FOUND)))
        (claim (unwrap! (map-get? bounty-claims bounty-id) (err ERR-INVALID-VERIFICATION))))
    (asserts! (is-eq (get poster bounty) tx-sender) (err ERR-NOT-AUTHORIZED))
    (asserts! (get is-open bounty) (err ERR-BOUNTY-ALREADY-CLOSED))
    (asserts! (is-eq (get solver claim) solver) (err ERR-INVALID-SOLVER))
    (map-set bounties bounty-id
      (merge bounty { is-open: false, status: false })
    )
    (try! (as-contract (contract-call? .TokenContract transfer (get reward bounty) tx-sender solver)))
    (try! (as-contract (contract-call? .TokenContract transfer (get deposit claim) tx-sender (get solver claim))))
    (print { event: "bounty-closed", id: bounty-id, solver: solver })
    (ok true)
  )
)

(define-public (update-bounty
  (bounty-id uint)
  (update-reward uint)
  (update-description (string-ascii 256))
  (update-deadline uint)
)
  (let ((bounty (map-get? bounties bounty-id)))
    (match bounty
      b
        (begin
          (asserts! (is-eq (get poster b) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-reward update-reward))
          (try! (validate-description update-description))
          (try! (validate-deadline update-deadline))
          (let ((existing (map-get? bounties-by-description update-description)))
            (match existing
              existing-id
                (asserts! (is-eq existing-id bounty-id) (err ERR-BOUNTY-ALREADY-EXISTS))
              (begin true)
            )
          )
          (let ((old-desc (get description b)))
            (if (is-eq old-desc update-description)
                (ok true)
                (begin
                  (map-delete bounties-by-description old-desc)
                  (map-set bounties-by-description update-description bounty-id)
                  (ok true)
                )
            )
          )
          (map-set bounties bounty-id
            (merge b {
              reward: update-reward,
              description: update-description,
              deadline: update-deadline,
              timestamp: block-height
            })
          )
          (map-set bounty-updates bounty-id
            {
              update-reward: update-reward,
              update-description: update-description,
              update-deadline: update-deadline,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "bounty-updated", id: bounty-id })
          (ok true)
        )
      (err ERR-BOUNTY-NOT-FOUND)
    )
  )
)

(define-public (get-bounty-count)
  (ok (var-get next-bounty-id))
)

(define-public (check-bounty-existence (description (string-ascii 256)))
  (ok (is-bounty-registered description))
)