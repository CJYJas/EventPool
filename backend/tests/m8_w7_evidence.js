
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import app from '../src/server.js';
import { auth, db } from '../src/config/firebase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const API_KEY = process.env.FIREBASE_WEB_API_KEY;
const useEmulator = process.env.FIREBASE_USE_EMULATOR === 'true';

const AUTH_EMULATOR_URL = 'http://127.0.0.1:9099';
const AUTH_BASE_URL =
  `${AUTH_EMULATOR_URL}/identitytoolkit.googleapis.com/v1`;

const TEST_PORT = 5056;
const BASE_URL = `http://localhost:${TEST_PORT}/api`;

const timestamp = Date.now();
const testPrefix = `INVENTORY_EVIDENCE_${timestamp}`;

let passedCount = 0;
let failedCount = 0;

let server;
let requesterClubId;
let ownerClubId;
let eventId;
let resourceId;
let requestId;
let concurrencyResourceId;
const concurrencyRequestIds = [];

const createdEmails = [];
const createdImpactRecordRefs = [];

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    passedCount++;
  } else {
    console.error(`[FAIL] ${testName}`, details);
    failedCount++;
  }
}

function requireValue(value, name) {
  if (!value) {
    throw new Error(`${name} was not created successfully.`);
  }
  return value;
}

async function getIdTokenForUid(uid) {
  const customToken = await auth.createCustomToken(uid);

  const res = await fetch(
    `${AUTH_BASE_URL}/accounts:signInWithCustomToken?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: customToken,
        returnSecureToken: true
      })
    }
  );

  const data = await res.json();

  if (!data.idToken) {
    throw new Error(
      `Admin token exchange failed: ${JSON.stringify(data)}`
    );
  }

  return data.idToken;
}

async function getClubToken(email, password) {
  const res = await fetch(
    `${AUTH_BASE_URL}/accounts:signInWithPassword?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true
      })
    }
  );

  const data = await res.json();

  if (!data.idToken) {
    throw new Error(
      `Club login failed: ${JSON.stringify(data)}`
    );
  }

  return data.idToken;
}

async function readInventory() {
  const snap = await db
    .collection('Resources')
    .doc(resourceId)
    .get();

  if (!snap.exists) {
    throw new Error('Evidence Resource does not exist.');
  }

  return snap.data();
}

function printInventory(label, inventory) {
  console.log(`\n${label}`);
  console.log(`  Total:     ${inventory.totalQuantity}`);
  console.log(`  Available: ${inventory.availableQuantity}`);
  console.log(`  Reserved:  ${inventory.reservedQuantity}`);
  console.log(`  Borrowed:  ${inventory.borrowedQuantity}`);
}

function verifyInventory(inventory, expected, stage) {
  assert(
    inventory.totalQuantity === expected.total &&
    inventory.availableQuantity === expected.available &&
    inventory.reservedQuantity === expected.reserved &&
    inventory.borrowedQuantity === expected.borrowed,
    `${stage}: inventory quantities are correct`,
    JSON.stringify(inventory)
  );

  assert(
    inventory.totalQuantity ===
      inventory.availableQuantity +
      inventory.reservedQuantity +
      inventory.borrowedQuantity,
    `${stage}: inventory invariant is maintained`,
    JSON.stringify(inventory)
  );
}

async function runEvidenceTest() {
  console.log('\n==============================================');
  console.log(' INVENTORY CONSISTENCY TEST EVIDENCE');
  console.log('==============================================\n');

  if (!useEmulator) {
    throw new Error(
      'Safety check failed: FIREBASE_USE_EMULATOR must be true.'
    );
  }

  if (!API_KEY) {
    throw new Error('FIREBASE_WEB_API_KEY is missing.');
  }

  server = http.createServer(app);

  await new Promise((resolve) => {
    server.listen(TEST_PORT, resolve);
  });

  console.log(`[TEST RUNNER] Server: ${BASE_URL}`);
  console.log(`[TEST RUNNER] Prefix: ${testPrefix}`);

  try {
    // 1. Admin authentication
    console.log('\n--- 1. Admin Authentication ---');

    const adminsSnap = await db
      .collection('Admins')
      .limit(1)
      .get();

    if (adminsSnap.empty) {
      throw new Error('No Admin document found in Emulator.');
    }

    const adminDoc = adminsSnap.docs[0];
    const adminUid = adminDoc.data().adminId || adminDoc.id;
    const adminToken = await getIdTokenForUid(adminUid);

    assert(Boolean(adminToken), 'Admin authentication successful');

    // 2. Create Requester Club
    console.log('\n--- 2. Create Requester Club ---');

    const requesterEmail =
      `inventory_requester_${timestamp}@eventpool.test`;
    const password = 'Password123!';

    createdEmails.push(requesterEmail);

    const requesterRes = await fetch(`${BASE_URL}/admin/clubs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        clubName: `${testPrefix}_REQUESTER`,
        description: 'Inventory evidence requester',
        contactEmail: requesterEmail,
        picContactNum: '0112233445',
        password
      })
    });

    const requesterBody = await requesterRes.json();

    assert(
      requesterRes.status === 201,
      'Requester Club created',
      JSON.stringify(requesterBody)
    );

    requesterClubId = requireValue(
      requesterBody.data?.clubId,
      'Requester Club ID'
    );

    // 3. Create Owner Club
    console.log('\n--- 3. Create Owner Club ---');

    const ownerEmail =
      `inventory_owner_${timestamp}@eventpool.test`;

    createdEmails.push(ownerEmail);

    const ownerRes = await fetch(`${BASE_URL}/admin/clubs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        clubName: `${testPrefix}_OWNER`,
        description: 'Inventory evidence resource owner',
        contactEmail: ownerEmail,
        picContactNum: '0119988776',
        password
      })
    });

    const ownerBody = await ownerRes.json();

    assert(
      ownerRes.status === 201,
      'Owner Club created',
      JSON.stringify(ownerBody)
    );

    ownerClubId = requireValue(
      ownerBody.data?.clubId,
      'Owner Club ID'
    );

    // 4. Club authentication
    console.log('\n--- 4. Club Authentication ---');

    const requesterToken = await getClubToken(
      requesterEmail,
      password
    );

    const ownerToken = await getClubToken(
      ownerEmail,
      password
    );

    assert(Boolean(requesterToken), 'Requester login successful');
    assert(Boolean(ownerToken), 'Owner login successful');

    // 5. Create Event
    console.log('\n--- 5. Create Test Event ---');

    const eventRes = await fetch(`${BASE_URL}/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${requesterToken}`
      },
      body: JSON.stringify({
        eventName: `${testPrefix}_EVENT`,
        eventDate: '2027-01-15',
        purpose: 'Inventory consistency evidence',
        description: 'Temporary test event'
      })
    });

    const eventBody = await eventRes.json();

    assert(
      eventRes.status === 201,
      'Test Event created',
      JSON.stringify(eventBody)
    );

    eventId = requireValue(
      eventBody.data?.eventId,
      'Event ID'
    );

    // 6. Create Resource with exactly 2 units
    console.log('\n--- 6. Create Evidence Resource ---');

    const resourceRes = await fetch(`${BASE_URL}/resources`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`
      },
      body: JSON.stringify({
        itemName: `${testPrefix}_RESOURCE`,
        category: 'Electronics',
        description: 'Resource for inventory consistency evidence',
        totalQuantity: 2,
        condition: 'Good',
        location: 'Test Location',
        estimatedUnitCost: 100,
        estimatedUnitWeight: 1
      })
    });

    const resourceBody = await resourceRes.json();

    assert(
      resourceRes.status === 201,
      'Evidence Resource created',
      JSON.stringify(resourceBody)
    );

    resourceId = requireValue(
      resourceBody.data?.resourceId,
      'Resource ID'
    );

    let inventory = await readInventory();

    printInventory('INITIAL INVENTORY', inventory);

    verifyInventory(
      inventory,
      { total: 2, available: 2, reserved: 0, borrowed: 0 },
      'Initial state'
    );

    // 7. Submit Borrowing Request
    console.log('\n--- 7. Submit Borrowing Request ---');

    const submitRes = await fetch(
      `${BASE_URL}/borrowing-requests`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${requesterToken}`
        },
        body: JSON.stringify({
          resourceId,
          eventId,
          quantity: 1,
          purpose: 'Testing inventory consistency',
          pickupDate: '2026-12-10T10:00:00.000Z',
          expectedReturnDate: '2026-12-12T18:00:00.000Z',
          wouldHavePurchased: false,
          remarks: 'Independent inventory evidence test'
        })
      }
    );

    const submitBody = await submitRes.json();

    assert(
      submitRes.status === 201,
      'Borrowing request submitted',
      JSON.stringify(submitBody)
    );

    requestId = requireValue(
      submitBody.data?.requestId,
      'Borrowing Request ID'
    );

    inventory = await readInventory();

    printInventory('AFTER SUBMISSION', inventory);

    verifyInventory(
      inventory,
      { total: 2, available: 2, reserved: 0, borrowed: 0 },
      'After submission'
    );

    // 8. Approve Request
    console.log('\n--- 8. Approve Borrowing Request ---');

    const approveRes = await fetch(
      `${BASE_URL}/borrowing-requests/${requestId}/approve`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${ownerToken}`
        }
      }
    );

    const approveBody = await approveRes.json();

    assert(
      approveRes.status === 200 &&
      approveBody.data?.status === 'Approved',
      'Owner approves borrowing request',
      JSON.stringify(approveBody)
    );

    inventory = await readInventory();

    printInventory('AFTER APPROVAL', inventory);

    verifyInventory(
      inventory,
      { total: 2, available: 1, reserved: 1, borrowed: 0 },
      'After approval'
    );

    // 9. Mark as Borrowed
    console.log('\n--- 9. Mark Resource as Borrowed ---');

    const borrowRes = await fetch(
      `${BASE_URL}/borrowing-requests/${requestId}/borrow`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${ownerToken}`
        }
      }
    );

    const borrowBody = await borrowRes.json();

    assert(
      borrowRes.status === 200 &&
      borrowBody.data?.status === 'Borrowed',
      'Owner marks request as Borrowed',
      JSON.stringify(borrowBody)
    );

    inventory = await readInventory();

    printInventory('AFTER PICKUP', inventory);

    verifyInventory(
      inventory,
      { total: 2, available: 1, reserved: 0, borrowed: 1 },
      'After pickup'
    );

    // 10. Submit Return
    console.log('\n--- 10. Submit Return ---');

    const returnRes = await fetch(
      `${BASE_URL}/borrowing-requests/${requestId}/return`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${requesterToken}`
        },
        body: JSON.stringify({
          actualReturnDate: '2026-12-12T17:00:00.000Z',
          remarks: 'Returning one usable unit'
        })
      }
    );

    const returnBody = await returnRes.json();

    assert(
      returnRes.status === 200 &&
      returnBody.data?.status === 'Return Pending',
      'Requester submits return successfully',
      JSON.stringify(returnBody)
    );

    inventory = await readInventory();

    printInventory('WHILE RETURN IS PENDING', inventory);

    verifyInventory(
      inventory,
      { total: 2, available: 1, reserved: 0, borrowed: 1 },
      'While return is pending'
    );

    // 11. Complete Return
    console.log('\n--- 11. Complete Return Verification ---');

    const completeRes = await fetch(
      `${BASE_URL}/borrowing-requests/${requestId}/complete`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`
        },
        body: JSON.stringify({
          returnedQuantity: 1,
          usableQuantity: 1,
          damagedQuantity: 0,
          missingQuantity: 0,
          returnCondition: 'Good',
          remarks: 'Verified as usable'
        })
      }
    );

    const completeBody = await completeRes.json();

    assert(
      completeRes.status === 200 &&
      completeBody.data?.status === 'Completed',
      'Owner completes return verification',
      JSON.stringify(completeBody)
    );

    inventory = await readInventory();

    printInventory('AFTER VERIFIED RETURN', inventory);

    verifyInventory(
      inventory,
      { total: 2, available: 2, reserved: 0, borrowed: 0 },
      'After verified return'
    );

    // Final lifecycle evidence
    console.log('\n==============================================');
    console.log(' INVENTORY LIFECYCLE SUMMARY');
    console.log('==============================================');
    console.log('Initial:           2 available');
    console.log('After submission:  2 available');
    console.log('After approval:    1 available, 1 reserved');
    console.log('After pickup:      1 available, 1 borrowed');
    console.log('Return pending:    1 available, 1 borrowed');
    console.log('After completion:  2 available');
    console.log('\nINVENTORY FLOW: 2 → 1 → 1 → 2');
    console.log('==============================================');

    assert(
      inventory.availableQuantity === 2 &&
      inventory.reservedQuantity === 0 &&
      inventory.borrowedQuantity === 0,
      'Final inventory is fully restored'
    );


    // 12. Impact Metrics Formula Evidence
    console.log('\n==============================================');
    console.log(' IMPACT METRICS FORMULA TEST EVIDENCE');
    console.log('==============================================');

    // Get baseline metrics before inserting test records
    console.log('\n--- 12.1 Get Baseline Dashboard Metrics ---');

    const baselineRes = await fetch(
      `${BASE_URL}/admin/dashboard`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${adminToken}`
        }
      }
    );

    const baselineBody = await baselineRes.json();

    assert(
      baselineRes.status === 200 &&
      Boolean(baselineBody.data?.impactMetrics),
      'Baseline dashboard metrics retrieved',
      JSON.stringify(baselineBody)
    );

    if (
      baselineRes.status !== 200 ||
      !baselineBody.data?.impactMetrics
    ) {
      throw new Error('Unable to retrieve baseline impact metrics.');
    }

    const baselineMetrics = baselineBody.data.impactMetrics;

    // Create isolated test records directly in Firestore
    console.log('\n--- 12.2 Create Impact Test Records ---');

    const impactTestRecords = [
      {
        status: 'Completed',
        usableQuantity: 2,
        estimatedUnitCostAtBorrowing: 100,
        estimatedUnitWeightAtBorrowing: 1,
        wouldHavePurchased: false
      },
      {
        status: 'Completed',
        usableQuantity: 3,
        estimatedUnitCostAtBorrowing: 100,
        estimatedUnitWeightAtBorrowing: 1,
        wouldHavePurchased: true
      },
      {
        status: 'Pending',
        usableQuantity: 4,
        estimatedUnitCostAtBorrowing: 100,
        estimatedUnitWeightAtBorrowing: 1,
        wouldHavePurchased: true
      }
    ];

    console.log('\nTEST RECORDS:');

    for (let i = 0; i < impactTestRecords.length; i++) {
      const record = {
        ...impactTestRecords[i],
        resourceId: `IMPACT_TEST_RESOURCE_${timestamp}`,
        eventId: `IMPACT_TEST_EVENT_${timestamp}`,
        requesterClubId: requesterClubId,
        ownerClubId: ownerClubId,
        quantity: impactTestRecords[i].usableQuantity,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const docRef = await db
        .collection('BorrowingRequests')
        .add(record);

      createdImpactRecordRefs.push(docRef);

      console.log(`Record ${String.fromCharCode(65 + i)}:`, {
        status: record.status,
        usableQuantity: record.usableQuantity,
        unitCost: record.estimatedUnitCostAtBorrowing,
        unitWeight: record.estimatedUnitWeightAtBorrowing,
        wouldHavePurchased: record.wouldHavePurchased
      });
    }

    assert(
      createdImpactRecordRefs.length === 3,
      'Three Impact test records created'
    );

    // Retrieve dashboard metrics after inserting test records
    console.log('\n--- 12.3 Retrieve Updated Dashboard Metrics ---');

    const updatedRes = await fetch(
      `${BASE_URL}/admin/dashboard`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${adminToken}`
        }
      }
    );

    const updatedBody = await updatedRes.json();

    assert(
      updatedRes.status === 200 &&
      Boolean(updatedBody.data?.impactMetrics),
      'Updated dashboard metrics retrieved',
      JSON.stringify(updatedBody)
    );

    if (
      updatedRes.status !== 200 ||
      !updatedBody.data?.impactMetrics
    ) {
      throw new Error('Unable to retrieve updated impact metrics.');
    }

    const updatedMetrics = updatedBody.data.impactMetrics;

    // Expected metric increases from the three test records
    const expectedImpact = {
      completedSharingCycles: 2,
      unitsReused: 5,
      estimatedWeightAvoided: 5,
      expenditureAvoided: 300
    };

    console.log('\n--- 12.4 Compare Expected vs Actual ---');

    const metricResults = [
      {
        name: 'Completed Sharing Cycles',
        key: 'completedSharingCycles'
      },
      {
        name: 'Units Reused',
        key: 'unitsReused'
      },
      {
        name: 'Estimated Weight Avoided',
        key: 'estimatedWeightAvoided'
      },
      {
        name: 'Expenditure Avoided',
        key: 'expenditureAvoided'
      }
    ];

    for (const metric of metricResults) {
      const baseline = Number(baselineMetrics[metric.key]);
      const updated = Number(updatedMetrics[metric.key]);

      const actualIncrease = updated - baseline;
      const expectedIncrease = expectedImpact[metric.key];

      console.log(`\n${metric.name}:`);
      console.log(`  Baseline:         ${baseline}`);
      console.log(`  Updated:          ${updated}`);
      console.log(`  Expected Increase: ${expectedIncrease}`);
      console.log(`  Actual Increase:   ${actualIncrease}`);

      assert(
        Number.isFinite(baseline) &&
        Number.isFinite(updated) &&
        actualIncrease === expectedIncrease,
        `${metric.name}: formula is correct`,
        `Expected increase ${expectedIncrease}, got ${actualIncrease}`
      );
    }

    console.log('\n--- 12.5 Impact Formula Summary ---');
    console.log('Completed Sharing Cycles: +2');
    console.log('Units Reused:             +5');
    console.log('Estimated Weight Avoided: +5');
    console.log('Expenditure Avoided:      +300');


    // 13. Concurrent Approval Test
    console.log('\n==============================================');
    console.log(' CONCURRENT APPROVAL TEST EVIDENCE');
    console.log('==============================================');

    // 13.1 Create resource with exactly one available unit
    console.log('\n--- 13.1 Create Resource with One Unit ---');

    const concurrencyResourceRes = await fetch(
      `${BASE_URL}/resources`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`
        },
        body: JSON.stringify({
          itemName: `CONCURRENCY_RESOURCE_${timestamp}`,
          category: 'Electronics',
          description: 'Resource for concurrent approval test',
          totalQuantity: 1,
          condition: 'Good',
          location: 'Test Location',
          estimatedUnitCost: 100,
          estimatedUnitWeight: 1
        })
      }
    );

    const concurrencyResourceBody =
      await concurrencyResourceRes.json();

    assert(
      concurrencyResourceRes.status === 201,
      'Concurrency test resource created',
      JSON.stringify(concurrencyResourceBody)
    );

    concurrencyResourceId = requireValue(
      concurrencyResourceBody.data?.resourceId,
      'Concurrency Resource ID'
    );

    // 13.2 Submit two requests for the same one-unit resource
    console.log('\n--- 13.2 Submit Two Pending Requests ---');

    async function submitConcurrencyRequest(purpose) {
      const response = await fetch(
        `${BASE_URL}/borrowing-requests`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${requesterToken}`
          },
          body: JSON.stringify({
            resourceId: concurrencyResourceId,
            eventId,
            quantity: 1,
            purpose,
            pickupDate: '2026-12-20T10:00:00.000Z',
            expectedReturnDate: '2026-12-22T18:00:00.000Z',
            wouldHavePurchased: false,
            remarks: 'Concurrent approval evidence test'
          })
        }
      );

      const body = await response.json();

      if (response.status !== 201 || !body.data?.requestId) {
        throw new Error(
          `Concurrency request submission failed: ${JSON.stringify(body)}`
        );
      }

      concurrencyRequestIds.push(body.data.requestId);

      return body.data.requestId;
    }

    const concurrencyRequestA = await submitConcurrencyRequest(
      'Concurrent approval request A'
    );

    const concurrencyRequestB = await submitConcurrencyRequest(
      'Concurrent approval request B'
    );

    assert(
      concurrencyRequestIds.length === 2,
      'Two concurrent test requests submitted'
    );

    const concurrencyResourceSnap = await db
      .collection('Resources')
      .doc(concurrencyResourceId)
      .get();

    const initialConcurrencyInventory = concurrencyResourceSnap.data();

    printInventory(
      'BEFORE CONCURRENT APPROVAL',
      initialConcurrencyInventory
    );

    verifyInventory(
      initialConcurrencyInventory,
      { total: 1, available: 1, reserved: 0, borrowed: 0 },
      'Before concurrent approval'
    );

    // 13.3 Send both approval requests simultaneously
    console.log('\n--- 13.3 Approve Both Requests Simultaneously ---');

    async function approveConcurrencyRequest(id) {
      const response = await fetch(
        `${BASE_URL}/borrowing-requests/${id}/approve`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${ownerToken}`
          }
        }
      );

      const body = await response.json();

      return {
        requestId: id,
        httpStatus: response.status,
        body
      };
    }

    const approvalResults = await Promise.all([
      approveConcurrencyRequest(concurrencyRequestA),
      approveConcurrencyRequest(concurrencyRequestB)
    ]);

    for (const result of approvalResults) {
      console.log(
        `Request ${result.requestId}: HTTP ${result.httpStatus}`,
        result.body
      );
    }

    const successfulApprovals = approvalResults.filter(
      result => result.httpStatus === 200
    );

    const rejectedApprovals = approvalResults.filter(
      result => result.httpStatus === 409
    );

    assert(
      successfulApprovals.length === 1,
      'Exactly one concurrent approval succeeds',
      JSON.stringify(approvalResults)
    );

    assert(
      rejectedApprovals.length === 1,
      'Exactly one concurrent approval is rejected with HTTP 409',
      JSON.stringify(approvalResults)
    );

    // 13.4 Verify final inventory
    console.log('\n--- 13.4 Verify Final Inventory ---');

    const finalConcurrencyResourceSnap = await db
      .collection('Resources')
      .doc(concurrencyResourceId)
      .get();

    const finalConcurrencyInventory =
      finalConcurrencyResourceSnap.data();

    printInventory(
      'AFTER CONCURRENT APPROVAL',
      finalConcurrencyInventory
    );

    verifyInventory(
      finalConcurrencyInventory,
      { total: 1, available: 0, reserved: 1, borrowed: 0 },
      'After concurrent approval'
    );

    // 13.5 Verify request statuses
    console.log('\n--- 13.5 Verify Request Statuses ---');

    const requestStatusResults = [];

    for (const id of concurrencyRequestIds) {
      const snap = await db
        .collection('BorrowingRequests')
        .doc(id)
        .get();

      const status = snap.exists ? snap.data().status : 'Missing';

      requestStatusResults.push(status);

      console.log(`Request ${id}: ${status}`);
    }

    assert(
      requestStatusResults.filter(status => status === 'Approved').length === 1,
      'Exactly one request has Approved status',
      JSON.stringify(requestStatusResults)
    );

    assert(
      requestStatusResults.filter(status => status === 'Pending').length === 1,
      'Rejected request remains Pending',
      JSON.stringify(requestStatusResults)
    );

    console.log('\n--- 13.6 Concurrency Test Summary ---');
    console.log('Initial available quantity: 1');
    console.log(`Successful approvals: ${successfulApprovals.length}`);
    console.log(`Rejected approvals: ${rejectedApprovals.length}`);
    console.log('Final available quantity: 0');
    console.log('Final reserved quantity: 1');
    console.log('OVERBOOKING PREVENTION: VERIFIED');


  } catch (err) {
    console.error('\n[FATAL TEST ERROR]', err);
    failedCount++;
  } finally {
    // Cleanup only records created by this evidence test
    console.log('\n--- CLEANUP ---');

    try {

            // Cleanup Impact test records
      for (const docRef of createdImpactRecordRefs) {
        await docRef.delete();
      }

      console.log(
        `Impact test records deleted: ${createdImpactRecordRefs.length}`
      );

            // Cleanup concurrency test resource
      if (concurrencyResourceId) {
        await db
          .collection('Resources')
          .doc(concurrencyResourceId)
          .delete();

        console.log('Concurrency Resource cleanup complete.');
      }
      
      if (resourceId) {
        
        const requestsSnap = await db
          .collection('BorrowingRequests')
          .get();

        let deletedRequests = 0;

        for (const doc of requestsSnap.docs) {
          const data = doc.data();

          if (
            data.resourceId === resourceId ||
            data.requestId === requestId ||
            concurrencyRequestIds.includes(data.requestId)
          ) {
            await doc.ref.delete();
            deletedRequests++;
          }
        }

        console.log(`Requests deleted: ${deletedRequests}`);

        const resourceSnap = await db
          .collection('Resources')
          .get();

        for (const doc of resourceSnap.docs) {
          if (
            doc.id === resourceId ||
            doc.data().resourceId === resourceId
          ) {
            await doc.ref.delete();
          }
        }

        console.log('Evidence Resource cleanup complete.');
      }

      if (eventId) {
        const eventsSnap = await db.collection('Events').get();

        for (const doc of eventsSnap.docs) {
          if (
            doc.id === eventId ||
            doc.data().eventId === eventId
          ) {
            await doc.ref.delete();
          }
        }
      }

      const testClubIds = [requesterClubId, ownerClubId].filter(Boolean);

      const clubsSnap = await db.collection('Clubs').get();

      for (const doc of clubsSnap.docs) {
        if (
          testClubIds.includes(doc.id) ||
          testClubIds.includes(doc.data().clubId)
        ) {
          await doc.ref.delete();
        }
      }

      for (const email of createdEmails) {
        try {
          const user = await auth.getUserByEmail(email);
          await auth.deleteUser(user.uid);
        } catch {
          // User may not have been created.
        }
      }

      console.log('[CLEANUP] Complete!');
      console.log(`  Clubs: ${testClubIds.length}`);
      console.log(`  Event: ${eventId ? 1 : 0}`);
      console.log(`  Resource: ${resourceId ? 1 : 0}`);
    } catch (cleanupErr) {
      console.error('[CLEANUP] Failed:', cleanupErr.message);
      failedCount++;
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }

    console.log('\n==============================================');
    console.log(
      `RESULT: ${passedCount} PASSED, ${failedCount} FAILED`
    );
    console.log('==============================================\n');

    process.exit(failedCount > 0 ? 1 : 0);
  }
}

runEvidenceTest();
