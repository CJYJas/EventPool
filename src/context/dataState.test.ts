import assert from 'node:assert/strict';
import test from 'node:test';
import { replaceLiveCollections } from './dataState';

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
