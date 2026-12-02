import assert from 'node:assert/strict';
import test from 'node:test';
import { replaceLiveCollections } from './dataState';

test('empty live responses clear every previous collection', () => {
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
    accessRequests: [],
  });
});

test('a later live refresh removes records absent from the latest response', () => {
  const firstRefresh = replaceLiveCollections(
    {
      clubs: ['stale club'],
      resources: ['stale resource'],
      events: ['stale event'],
      requests: ['stale request'],
      accessRequests: [],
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
    accessRequests: [],
  });
});
