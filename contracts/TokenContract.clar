;; TokenContract.clar
(impl-trait 'SP2PABAF9FTAJYNFZH93XENAJ8FVY99RRM50D2JG9.sip-010-trait-ft-standard.sip-010-trait)

(define-fungible-token solve-token u1000000)

(define-data-var total-supply uint u1000000)
(define-data-var admin principal tx-sender)
(define-data-var minter (optional principal) none)
(define-data-var burner (optional principal) none)
(define-data-var paused bool false)

(define-map balances { account: principal } uint)
(define-map allowances { owner: principal, spender: principal } uint)
(define-map mint-events { id: uint } { to: principal, amount: uint })
(define-map burn-events { id: uint } { from: principal, amount: uint })
(define-data-var next-mint-id uint u0)
(define-data-var next-burn-id uint u0)

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-PAUSED u101)
(define-constant ERR-INSUFFICIENT-BALANCE u102)
(define-constant ERR-INSUFFICIENT-ALLOWANCE u103)
(define-constant ERR-INVALID-AMOUNT u104)
(define-constant ERR-MINTER-NOT-SET u105)
(define-constant ERR-BURNER-NOT-SET u106)
(define-constant ERR-OVERFLOW u107)
(define-constant ERR-UNDERFLOW u108)
(define-constant ERR-ALREADY-MINTED u109)
(define-constant ERR-MAX-SUPPLY-EXCEEDED u110)
(define-constant ERR-INVALID-PRINCIPAL u111)

(define-read-only (get-admin)
  (var-get admin)
)

(define-read-only (get-minter)
  (var-get minter)
)

(define-read-only (get-burner)
  (var-get burner)
)

(define-read-only (is-paused)
  (var-get paused)
)

(define-read-only (get-balance (account principal))
  (default-to u0 (map-get? balances { account: account }))
)

(define-read-only (get-allowance (owner principal) (spender principal))
  (default-to u0 (map-get? allowances { owner: owner, spender: spender }))
)

(define-read-only (get-total-supply)
  (var-get total-supply)
)

(define-read-only (get-mint-events (id uint))
  (map-get? mint-events { id: id })
)

(define-read-only (get-burn-events (id uint))
  (map-get? burn-events { id: id })
)

(define-private (check-is-admin)
  (asserts! (is-eq tx-sender (var-get admin)) (err ERR-NOT-AUTHORIZED))
)

(define-private (check-is-minter)
  (asserts! (is-some (var-get minter)) (err ERR-MINTER-NOT-SET))
  (asserts! (is-eq tx-sender (unwrap! (var-get minter) ERR-NOT-AUTHORIZED)) (err ERR-NOT-AUTHORIZED))
)

(define-private (check-is-burner)
  (asserts! (is-some (var-get burner)) (err ERR-BURNER-NOT-SET))
  (asserts! (is-eq tx-sender (unwrap! (var-get burner) ERR-NOT-AUTHORIZED)) (err ERR-NOT-AUTHORIZED))
)

(define-private (check-not-paused)
  (asserts! (not (var-get paused)) (err ERR-PAUSED))
)

(define-private (check-positive-amount (amount uint))
  (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
)

(define-private (validate-principal (p principal))
  (asserts! (is-standard p) (err ERR-INVALID-PRINCIPAL))
)

(define-public (set-admin (new-admin principal))
  (begin
    (check-is-admin)
    (try! (validate-principal new-admin))
    (var-set admin new-admin)
    (ok true)
  )
)

(define-public (set-minter (new-minter (optional principal)))
  (begin
    (check-is-admin)
    (match new-minter p (try! (validate-principal p)) true)
    (var-set minter new-minter)
    (ok true)
  )
)

(define-public (set-burner (new-burner (optional principal)))
  (begin
    (check-is-admin)
    (match new-burner p (try! (validate-principal p)) true)
    (var-set burner new-burner)
    (ok true)
  )
)

(define-public (pause (pause-state bool))
  (begin
    (check-is-admin)
    (var-set paused pause-state)
    (ok true)
  )
)

(define-public (transfer (amount uint) (from principal) (to principal))
  (begin
    (check-not-paused)
    (try! (check-positive-amount amount))
    (asserts! (is-eq tx-sender from) (err ERR-NOT-AUTHORIZED))
    (try! (validate-principal to))
    (asserts! (>= (get-balance from) amount) (err ERR-INSUFFICIENT-BALANCE))
    (try! (update-balances from to amount))
    (ft-transfer? solve-token amount from to)
  )
)

(define-public (transfer-from (amount uint) (from principal) (to principal) (spender principal))
  (begin
    (check-not-paused)
    (try! (check-positive-amount amount))
    (try! (validate-principal to))
    (asserts! (>= (get-balance from) amount) (err ERR-INSUFFICIENT-BALANCE))
    (asserts! (>= (get-allowance from spender) amount) (err ERR-INSUFFICIENT-ALLOWANCE))
    (try! (update-allowance from spender (- (get-allowance from spender) amount)))
    (try! (update-balances from to amount))
    (ok true)
  )
)

(define-public (approve (spender principal) (amount uint))
  (begin
    (check-not-paused)
    (try! (check-positive-amount amount))
    (try! (validate-principal spender))
    (map-set allowances { owner: tx-sender, spender: spender } amount)
    (ok true)
  )
)

(define-public (mint (to principal) (amount uint))
  (begin
    (check-not-paused)
    (try! (check-positive-amount amount))
    (check-is-minter)
    (try! (validate-principal to))
    (asserts! (<= (+ (var-get total-supply) amount) u1000000) (err ERR-MAX-SUPPLY-EXCEEDED))
    (var-set total-supply (+ (var-get total-supply) amount))
    (try! (update-balance to (+ (get-balance to) amount)))
    (let ((next-id (var-get next-mint-id)))
      (map-set mint-events { id: next-id } { to: to, amount: amount })
      (var-set next-mint-id (+ next-id u1))
    )
    (ft-mint? solve-token amount to)
  )
)

(define-public (burn (from principal) (amount uint))
  (begin
    (check-not-paused)
    (try! (check-positive-amount amount))
    (check-is-burner)
    (try! (validate-principal from))
    (asserts! (>= (get-balance from) amount) (err ERR-INSUFFICIENT-BALANCE))
    (var-set total-supply (- (var-get total-supply) amount))
    (try! (update-balance from (- (get-balance from) amount)))
    (let ((next-id (var-get next-burn-id)))
      (map-set burn-events { id: next-id } { from: from, amount: amount })
      (var-set next-burn-id (+ next-id u1))
    )
    (ft-burn? solve-token amount from)
  )
)

(define-private (update-balance (account principal) (new-balance uint))
  (if (is-eq new-balance u0)
      (map-delete balances { account: account })
      (map-set balances { account: account } new-balance)
  )
  (ok true)
)

(define-private (update-balances (from principal) (to principal) (amount uint))
  (begin
    (try! (update-balance from (- (get-balance from) amount)))
    (try! (update-balance to (+ (get-balance to) amount)))
    (ok true)
  )
)

(define-private (update-allowance (owner principal) (spender principal) (new-allowance uint))
  (map-set allowances { owner: owner, spender: spender } new-allowance)
  (ok true)
)

;; Initial balances
(map-insert balances { account: (var-get admin) } (var-get total-supply))