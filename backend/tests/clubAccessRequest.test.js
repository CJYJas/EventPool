import assert from 'node:assert/strict';
import test from 'node:test';
import { validateClubAccessRequestSubmission } from '../src/utils/clubAccessRequest.js';

test('valid access requests are trimmed and emails normalized', () => {
  assert.deepEqual(
    validateClubAccessRequestSubmission({
      clubName: '  Robotics Club ',
      representativeName: ' Sam Lee ',
      email: ' SAM@UM.EDU.MY ',
    }),
    {
      clubName: 'Robotics Club',
      representativeName: 'Sam Lee',
      email: 'sam@um.edu.my',
    }
  );
});

test('invalid or oversized access request fields are rejected', () => {
  assert.equal(
    validateClubAccessRequestSubmission({
      clubName: 'Club',
      representativeName: 'Representative',
      email: 'not-an-email',
    }),
    null
  );
  assert.equal(
    validateClubAccessRequestSubmission({
      clubName: 'x'.repeat(121),
      representativeName: 'Representative',
      email: 'rep@um.edu.my',
    }),
    null
  );
});
