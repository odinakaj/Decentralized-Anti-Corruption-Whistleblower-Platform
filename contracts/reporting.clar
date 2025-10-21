(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-EVIDENCE-HASH u101)
(define-constant ERR-INVALID-DESCRIPTION u102)
(define-constant ERR-INVALID-ENCRYPTED-DETAILS u103)
(define-constant ERR-INVALID-STATUS u104)
(define-constant ERR-INVALID-TIMESTAMP u105)
(define-constant ERR-REPORT-ALREADY-EXISTS u106)
(define-constant ERR-REPORT-NOT-FOUND u107)
(define-constant ERR-INVALID-PSEUDONYM u108)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u109)
(define-constant ERR-INVALID-REWARD-THRESHOLD u110)
(define-constant ERR-INVALID-VERIFICATION_PERIOD u111)
(define-constant ERR-REPORT-UPDATE-NOT-ALLOWED u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-REPORTS-EXCEEDED u114)
(define-constant ERR-INVALID-REPORT-TYPE u115)
(define-constant ERR-INVALID-SEVERITY u116)
(define-constant ERR-INVALID-LOCATION u117)
(define-constant ERR-INVALID-CATEGORY u118)
(define-constant ERR-INVALID-ANONYMITY-LEVEL u119)
(define-constant ERR-INVALID-STATUS-TRANSITION u120)
(define-data-var next-report-id uint u0)
(define-data-var max-reports uint u10000)
(define-data-var submission-fee uint u500)
(define-data-var authority-contract (optional principal) none)
(define-map reports
  uint
  {
    whistleblower: principal,
    pseudonym: (string-ascii 64),
    evidence-hash: (buff 32),
    description: (string-utf8 256),
    encrypted-details: (buff 1024),
    timestamp: uint,
    status: (string-ascii 20),
    report-type: (string-ascii 50),
    severity: uint,
    location: (string-utf8 100),
    category: (string-ascii 50),
    anonymity-level: uint,
    reward-threshold: uint,
    verification-period: uint
  }
)
(define-map reports-by-pseudonym
  (string-ascii 64)
  uint)
(define-map report-updates
  uint
  {
    update-description: (string-utf8 256),
    update-status: (string-ascii 20),
    update-timestamp: uint,
    updater: principal
  }
)
(define-read-only (get-report (id uint))
  (map-get? reports id)
)
(define-read-only (get-report-updates (id uint))
  (map-get? report-updates id)
)
(define-read-only (is-report-registered (pseudonym (string-ascii 64)))
  (is-some (map-get? reports-by-pseudonym pseudonym))
)
(define-private (validate-pseudonym (pseudonym (string-ascii 64)))
  (if (and (> (len pseudonym) u0) (<= (len pseudonym) u64))
      (ok true)
      (err ERR-INVALID-PSEUDONYM))
)
(define-private (validate-evidence-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-EVIDENCE-HASH))
)
(define-private (validate-description (desc (string-utf8 256)))
  (if (and (> (len desc) u0) (<= (len desc) u256))
      (ok true)
      (err ERR-INVALID-DESCRIPTION))
)
(define-private (validate-encrypted-details (details (buff 1024)))
  (if (<= (len details) u1024)
      (ok true)
      (err ERR-INVALID-ENCRYPTED-DETAILS))
)
(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)
(define-private (validate-report-type (type (string-ascii 50)))
  (if (or (is-eq type "government") (is-eq type "corporate") (is-eq type "ngo"))
      (ok true)
      (err ERR-INVALID-REPORT-TYPE))
)
(define-private (validate-severity (sev uint))
  (if (and (>= sev u1) (<= sev u10))
      (ok true)
      (err ERR-INVALID-SEVERITY))
)
(define-private (validate-location (loc (string-utf8 100)))
  (if (and (> (len loc) u0) (<= (len loc) u100))
      (ok true)
      (err ERR-INVALID-LOCATION))
)
(define-private (validate-category (cat (string-ascii 50)))
  (if (or (is-eq cat "bribery") (is-eq cat "fraud") (is-eq cat "embezzlement"))
      (ok true)
      (err ERR-INVALID-CATEGORY))
)
(define-private (validate-anonymity-level (level uint))
  (if (and (>= level u1) (<= level u5))
      (ok true)
      (err ERR-INVALID-ANONYMITY-LEVEL))
)
(define-private (validate-reward-threshold (thresh uint))
  (if (> thresh u0)
      (ok true)
      (err ERR-INVALID-REWARD-THRESHOLD))
)
(define-private (validate-verification-period (period uint))
  (if (and (> period u0) (<= period u365))
      (ok true)
      (err ERR-INVALID-VERIFICATION_PERIOD))
)
(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)
(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)
(define-public (set-max-reports (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-reports new-max)
    (ok true)
  )
)
(define-public (set-submission-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set submission-fee new-fee)
    (ok true)
  )
)
(define-public (submit-report
  (pseudonym (string-ascii 64))
  (evidence-hash (buff 32))
  (description (string-utf8 256))
  (encrypted-details (buff 1024))
  (report-type (string-ascii 50))
  (severity uint)
  (location (string-utf8 100))
  (category (string-ascii 50))
  (anonymity-level uint)
  (reward-threshold uint)
  (verification-period uint)
)
  (let (
        (next-id (var-get next-report-id))
        (current-max (var-get max-reports))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-REPORTS-EXCEEDED))
    (try! (validate-pseudonym pseudonym))
    (try! (validate-evidence-hash evidence-hash))
    (try! (validate-description description))
    (try! (validate-encrypted-details encrypted-details))
    (try! (validate-report-type report-type))
    (try! (validate-severity severity))
    (try! (validate-location location))
    (try! (validate-category category))
    (try! (validate-anonymity-level anonymity-level))
    (try! (validate-reward-threshold reward-threshold))
    (try! (validate-verification-period verification-period))
    (asserts! (is-none (map-get? reports-by-pseudonym pseudonym)) (err ERR-REPORT-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get submission-fee) tx-sender authority-recipient))
    )
    (map-set reports next-id
      {
        whistleblower: tx-sender,
        pseudonym: pseudonym,
        evidence-hash: evidence-hash,
        description: description,
        encrypted-details: encrypted-details,
        timestamp: block-height,
        status: "pending",
        report-type: report-type,
        severity: severity,
        location: location,
        category: category,
        anonymity-level: anonymity-level,
        reward-threshold: reward-threshold,
        verification-period: verification-period
      }
    )
    (map-set reports-by-pseudonym pseudonym next-id)
    (var-set next-report-id (+ next-id u1))
    (print { event: "report-submitted", id: next-id })
    (ok next-id)
  )
)
(define-public (update-report
  (report-id uint)
  (update-description (string-utf8 256))
  (update-status (string-ascii 20))
)
  (let ((report (map-get? reports report-id)))
    (match report
      r
        (begin
          (asserts! (is-eq (get whistleblower r) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-description update-description))
          (asserts! (or (is-eq update-status "pending") (is-eq update-status "verified") (is-eq update-status "rejected")) (err ERR-INVALID-STATUS))
          (asserts! (not (is-eq (get status r) update-status)) (err ERR-INVALID-STATUS-TRANSITION))
          (map-set reports report-id
            {
              whistleblower: (get whistleblower r),
              pseudonym: (get pseudonym r),
              evidence-hash: (get evidence-hash r),
              description: update-description,
              encrypted-details: (get encrypted-details r),
              timestamp: block-height,
              status: update-status,
              report-type: (get report-type r),
              severity: (get severity r),
              location: (get location r),
              category: (get category r),
              anonymity-level: (get anonymity-level r),
              reward-threshold: (get reward-threshold r),
              verification-period: (get verification-period r)
            }
          )
          (map-set report-updates report-id
            {
              update-description: update-description,
              update-status: update-status,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "report-updated", id: report-id })
          (ok true)
        )
      (err ERR-REPORT-NOT-FOUND)
    )
  )
)
(define-public (get-report-count)
  (ok (var-get next-report-id))
)
(define-public (check-report-existence (pseudonym (string-ascii 64)))
  (ok (is-report-registered pseudonym))
)