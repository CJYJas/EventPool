import assert from 'node:assert/strict';
import test from 'node:test';
import { clearUserScopedCollections, replaceLiveCollections } from './dataState';

test('empty live responses clear server collections but preserve independently loaded access requests', () => {
  const previous = {
    clubs: ['demo club'],
    resources: ['demo resource'],
    events: ['demo event'],
    requests: ['demo request'],
    accessRequests: ['demo access request'],
  };

  const live = replaceLiveCollections(previous, {
    clubs: [],
    resources: [],
    events: [],
    requests: [],
  });

  assert.deepEqual(live, {
    clubs: [],
    resources: [],
    events: [],
    requests: [],
    accessRequests: ['demo access request'],
  });
});

test('a later live refresh removes absent server records and preserves access requests', () => {
  const firstRefresh = replaceLiveCollections(
    {
      clubs: ['stale club'],
      resources: ['stale resource'],
      events: ['stale event'],
      requests: ['stale request'],
      accessRequests: ['loaded access request'],
    },
    {
      clubs: ['club one', 'club two'],
      resources: ['resource one'],
      events: ['event one'],
      requests: ['request one'],
    }
  );

  const secondRefresh = replaceLiveCollections(firstRefresh, {
    clubs: ['club two'],
    resources: [],
    events: [],
    requests: [],
  });

  assert.deepEqual(secondRefresh, {
    clubs: ['club two'],
    resources: [],
    events: [],
    requests: [],
    accessRequests: ['loaded access request'],
  });
});

test('sign-out clears private request and event data but preserves public collections', () => {
  const cleared = clearUserScopedCollections({
    clubs: ['public club'],
    resources: ['public resource'],
    events: ['account event'],
    requests: ['account request'],
    accessRequests: ['access request'],
  });

  assert.deepEqual(cleared, {
    clubs: ['public club'],
    resources: ['public resource'],
    events: [],
    requests: [],
    accessRequests: ['access request'],
  });
});
