import assert from 'node:assert/strict';
import test from 'node:test';
import type { BorrowRequest, RequestStatus } from '../types/eventpool';
import {
  getOverdueDays,
  isRequestOverdue,
  isRequestPickupOverdue,
} from './requestOverdue';

const today = '2026-12-04';
const yesterday = '2026-12-03';
const tomorrow = '2026-12-05';

function request(
  status: RequestStatus,
  pickupDate = yesterday,
  expectedReturnDate = yesterday
): BorrowRequest {
  return {
    id: 'request-1',
    resourceId: 'resource-1',
    ownerClubId: 'club-owner',
    borrowerClubId: 'club-borrower',
    eventName: 'Test event',
    requestedQuantity: 1,
    purpose: 'Test',
    wouldOtherwisePurchase: false,
    pickupDate,
    expectedReturnDate,
    status,
    createdAt: today,
    updatedAt: today,
  };
}

test('return overdue is dynamic and only applies to Borrowed requests', () => {
  assert.equal(isRequestOverdue(request('Borrowed'), today), true);
  assert.equal(isRequestOverdue(request('Borrowed', yesterday, tomorrow), today), false);
  assert.equal(isRequestOverdue(request('Return Pending'), today), false);
  assert.equal(isRequestOverdue(request('Approved'), today), false);
  assert.equal(getOverdueDays(request('Borrowed'), today), 1);
});

test('pickup overdue is dynamic and only applies to Approved requests', () => {
  assert.equal(isRequestPickupOverdue(request('Approved', yesterday), today), true);
  assert.equal(isRequestPickupOverdue(request('Approved', today), today), false);
  assert.equal(isRequestPickupOverdue(request('Borrowed', yesterday), today), false);
  assert.equal(isRequestPickupOverdue(request('Pending', yesterday), today), false);
});
