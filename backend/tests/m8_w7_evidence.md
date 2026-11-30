==============================================
 INVENTORY CONSISTENCY TEST EVIDENCE
==============================================

[TEST RUNNER] Server: http://localhost:5056/api
[TEST RUNNER] Prefix: INVENTORY_EVIDENCE_1795896426238

--- 1. Admin Authentication ---
[PASS] Admin authentication successful

--- 2. Create Requester Club ---
[PASS] Requester Club created

--- 3. Create Owner Club ---
[PASS] Owner Club created

--- 4. Club Authentication ---
[PASS] Requester login successful
[PASS] Owner login successful

--- 5. Create Test Event ---
[PASS] Test Event created

--- 6. Create Evidence Resource ---
[PASS] Evidence Resource created

INITIAL INVENTORY
  Total:     2
  Available: 2
  Reserved:  0
  Borrowed:  0
[PASS] Initial state: inventory quantities are correct
[PASS] Initial state: inventory invariant is maintained

--- 7. Submit Borrowing Request ---
[PASS] Borrowing request submitted

AFTER SUBMISSION
  Total:     2
  Available: 2
  Reserved:  0
  Borrowed:  0
[PASS] After submission: inventory quantities are correct
[PASS] After submission: inventory invariant is maintained

--- 8. Approve Borrowing Request ---
[PASS] Owner approves borrowing request

AFTER APPROVAL
  Total:     2
  Available: 1
  Reserved:  1
  Borrowed:  0
[PASS] After approval: inventory quantities are correct
[PASS] After approval: inventory invariant is maintained

--- 9. Mark Resource as Borrowed ---
[PASS] Owner marks request as Borrowed

AFTER PICKUP
  Total:     2
  Available: 1
  Reserved:  0
  Borrowed:  1
[PASS] After pickup: inventory quantities are correct
[PASS] After pickup: inventory invariant is maintained

--- 10. Submit Return ---
[PASS] Requester submits return successfully

WHILE RETURN IS PENDING
  Total:     2
  Available: 1
  Reserved:  0
  Borrowed:  1
[PASS] While return is pending: inventory quantities are correct
[PASS] While return is pending: inventory invariant is maintained

--- 11. Complete Return Verification ---
[PASS] Owner completes return verification

AFTER VERIFIED RETURN
  Total:     2
  Available: 2
  Reserved:  0
  Borrowed:  0
[PASS] After verified return: inventory quantities are correct
[PASS] After verified return: inventory invariant is maintained

==============================================
 INVENTORY LIFECYCLE SUMMARY
==============================================
Initial:           2 available
After submission:  2 available
After approval:    1 available, 1 reserved
After pickup:      1 available, 1 borrowed
Return pending:    1 available, 1 borrowed
After completion:  2 available

INVENTORY FLOW: 2 → 1 → 1 → 2
==============================================
[PASS] Final inventory is fully restored

==============================================
 IMPACT METRICS FORMULA TEST EVIDENCE
==============================================

--- 12.1 Get Baseline Dashboard Metrics ---
[PASS] Baseline dashboard metrics retrieved

--- 12.2 Create Impact Test Records ---

TEST RECORDS:
Record A: {
  status: 'Completed',
  usableQuantity: 2,
  unitCost: 100,
  unitWeight: 1,
  wouldHavePurchased: false
}
Record B: {
  status: 'Completed',
  usableQuantity: 3,
  unitCost: 100,
  unitWeight: 1,
  wouldHavePurchased: true
}
Record C: {
  status: 'Pending',
  usableQuantity: 4,
  unitCost: 100,
  unitWeight: 1,
  wouldHavePurchased: true
}
[PASS] Three Impact test records created

--- 12.3 Retrieve Updated Dashboard Metrics ---
[PASS] Updated dashboard metrics retrieved

--- 12.4 Compare Expected vs Actual ---

Completed Sharing Cycles:
  Baseline:         1
  Updated:          3
  Expected Increase: 2
  Actual Increase:   2
[PASS] Completed Sharing Cycles: formula is correct

Units Reused:
  Baseline:         1
  Updated:          6
  Expected Increase: 5
  Actual Increase:   5
[PASS] Units Reused: formula is correct

Estimated Weight Avoided:
  Baseline:         1
  Updated:          6
  Expected Increase: 5
  Actual Increase:   5
[PASS] Estimated Weight Avoided: formula is correct

Expenditure Avoided:
  Baseline:         0
  Updated:          300
  Expected Increase: 300
  Actual Increase:   300
[PASS] Expenditure Avoided: formula is correct

--- 12.5 Impact Formula Summary ---
Completed Sharing Cycles: +2
Units Reused:             +5
Estimated Weight Avoided: +5
Expenditure Avoided:      +300

==============================================
 CONCURRENT APPROVAL TEST EVIDENCE
==============================================

--- 13.1 Create Resource with One Unit ---
[PASS] Concurrency test resource created

--- 13.2 Submit Two Pending Requests ---
[PASS] Two concurrent test requests submitted

BEFORE CONCURRENT APPROVAL
  Total:     1
  Available: 1
  Reserved:  0
  Borrowed:  0
[PASS] Before concurrent approval: inventory quantities are correct
[PASS] Before concurrent approval: inventory invariant is maintained

--- 13.3 Approve Both Requests Simultaneously ---
Approve borrowing request error: Error: Insufficient available quantity
    at file:///C:/Users/User/Downloads/EventPool/backend/src/controllers/borrowingRequestController.js:352:23
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
    at async Transaction.runTransactionOnce (C:\Users\User\Downloads\EventPool\backend\node_modules\@google-cloud\firestore\build\src\transaction.js:440:28)
    at async C:\Users\User\Downloads\EventPool\backend\node_modules\@google-cloud\firestore\build\src\transaction.js:412:28
    at async approveBorrowingRequest (file:///C:/Users/User/Downloads/EventPool/backend/src/controllers/borrowingRequestController.js:285:5) {
  code: 'INSUFFICIENT_QUANTITY'
}
Request kpusYI1aKGoe1LETLdNH: HTTP 409 {
  success: false,
  message: 'Insufficient available quantity',
  error: { code: 'INSUFFICIENT_QUANTITY' }
}
Request JDtqr4YcsUTIgeb7uGd7: HTTP 200 {
  success: true,
  message: 'Borrowing request approved successfully',
  data: { requestId: 'JDtqr4YcsUTIgeb7uGd7', status: 'Approved' }
}
[PASS] Exactly one concurrent approval succeeds
[PASS] Exactly one concurrent approval is rejected with HTTP 409

--- 13.4 Verify Final Inventory ---

AFTER CONCURRENT APPROVAL
  Total:     1
  Available: 0
  Reserved:  1
  Borrowed:  0
[PASS] After concurrent approval: inventory quantities are correct
[PASS] After concurrent approval: inventory invariant is maintained

--- 13.5 Verify Request Statuses ---
Request kpusYI1aKGoe1LETLdNH: Pending
Request JDtqr4YcsUTIgeb7uGd7: Approved
[PASS] Exactly one request has Approved status
[PASS] Rejected request remains Pending

--- 13.6 Concurrency Test Summary ---
Initial available quantity: 1
Successful approvals: 1
Rejected approvals: 1
Final available quantity: 0
Final reserved quantity: 1
OVERBOOKING PREVENTION: VERIFIED

--- CLEANUP ---
Impact test records deleted: 3
Concurrency Resource cleanup complete.
Requests deleted: 3
Evidence Resource cleanup complete.
[CLEANUP] Complete!
  Clubs: 2
  Event: 1
  Resource: 1

==============================================
RESULT: 42 PASSED, 0 FAILED
==============================================