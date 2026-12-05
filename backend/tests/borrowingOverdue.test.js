import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canOwnerCancelPickup,
  canRequesterCancel,
  getOverdueFlags,
  isPickupOverdue,
} from '../src/utils/borrowingOverdue.js';

const today = '2026-12-04';
const yesterday = '2026-12-03';
const tomorrow = '2026-12-05';

test('return overdue applies only to Borrowed requests past their return date', () => {
  assert.deepEqual(
    getOverdueFlags(
      { status: 'Borrowed', expectedReturnDate: yesterday, pickupDate: yesterday },
      today
    ),
    { isOverdue: true, isPickupOverdue: false }
  );
  assert.equal(
    getOverdueFlags(
      { status: 'Return Pending', expectedReturnDate: yesterday, pickupDate: yesterday },
      today
    ).isOverdue,
    false
  );
});

test('pickup overdue applies only to Approved requests past their pickup date', () => {
  assert.equal(
    isPickupOverdue({ status: 'Approved', pickupDate: yesterday }, today),
    true
  );
  assert.equal(
    isPickupOverdue({ status: 'Approved', pickupDate: today }, today),
    false
  );
  assert.equal(
    isPickupOverdue({ status: 'Borrowed', pickupDate: yesterday }, today),
    false
  );
});

test('overdue flags are calculated without changing request status', () => {
  const request = {
    status: 'Approved',
    pickupDate: yesterday,
    expectedReturnDate: yesterday,
  };

  assert.deepEqual(getOverdueFlags(request, today), {
    isOverdue: false,
    isPickupOverdue: true,
  });
  assert.equal(request.status, 'Approved');
});

test('dates equal to or later than today are not overdue', () => {
  assert.deepEqual(
    getOverdueFlags(
      { status: 'Borrowed', expectedReturnDate: today, pickupDate: tomorrow },
      today
    ),
    { isOverdue: false, isPickupOverdue: false }
  );
});

test('only the requester may cancel before collection, except owner pickup-overdue cancellation', () => {
  assert.equal(canRequesterCancel({ status: 'Pending' }), true);
  assert.equal(canRequesterCancel({ status: 'Approved' }), true);
  assert.equal(canRequesterCancel({ status: 'Borrowed' }), false);
  assert.equal(
    canOwnerCancelPickup({ status: 'Approved', pickupDate: yesterday }, today),
    true
  );
  assert.equal(
    canOwnerCancelPickup({ status: 'Borrowed', pickupDate: yesterday }, today),
    false
  );
});
