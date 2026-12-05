import { randomBytes } from 'node:crypto';
import { auth, db } from '../config/firebase.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { validateClubAccessRequestSubmission } from '../utils/clubAccessRequest.js';

const COLLECTION = 'ClubAccessRequests';

function mapRequest(doc) {
  const data = doc.data();
  return {
    id: doc.id,
    clubName: data.clubName,
    representativeName: data.representativeName,
    email: data.email,
    status: data.status,
    submittedAt: data.submittedAt,
    reviewedAt: data.reviewedAt || null,
    createdClubId: data.createdClubId || null,
  };
}

export const submitClubAccessRequest = async (req, res) => {
  const submission = validateClubAccessRequestSubmission(req.body || {});
  if (!submission) {
    return sendError(
      res,
      'Provide a club name, representative name, and valid email address.',
      'INVALID_INPUT',
      400
    );
  }

  try {
    const sameEmailRequests = await db
      .collection(COLLECTION)
      .where('email', '==', submission.email)
      .get();
    if (sameEmailRequests.docs.some((doc) => doc.data().status === 'Pending')) {
      return sendError(
        res,
        'An access request for this email is already pending.',
        'REQUEST_ALREADY_PENDING',
        409
      );
    }

    const submittedAt = new Date().toISOString();
    const requestRef = db.collection(COLLECTION).doc();
    const request = {
      ...submission,
      status: 'Pending',
      submittedAt,
    };
    await requestRef.set(request);
    return sendSuccess(
      res,
      'Club access request submitted successfully.',
      { id: requestRef.id, ...request },
      201
    );
  } catch (err) {
    console.error('submitClubAccessRequest error:', err);
    return sendError(res, 'Failed to submit club access request.', 'INTERNAL_ERROR', 500);
  }
};

export const getClubAccessRequests = async (_req, res) => {
  try {
    const snapshot = await db
      .collection(COLLECTION)
      .orderBy('submittedAt', 'desc')
      .get();
    return sendSuccess(
      res,
      'Club access requests retrieved successfully.',
      snapshot.docs.map(mapRequest)
    );
  } catch (err) {
    console.error('getClubAccessRequests error:', err);
    return sendError(res, 'Failed to retrieve club access requests.', 'INTERNAL_ERROR', 500);
  }
};

export const reviewClubAccessRequest = async (req, res) => {
  const { requestId } = req.params;
  const { action } = req.body || {};
  if (!requestId || !['approve', 'decline'].includes(action)) {
    return sendError(res, 'A valid request ID and action are required.', 'INVALID_INPUT', 400);
  }

  const requestRef = db.collection(COLLECTION).doc(requestId);
  let createdUser = null;
  try {
    const requestSnapshot = await requestRef.get();
    if (!requestSnapshot.exists) {
      return sendError(res, 'Club access request not found.', 'REQUEST_NOT_FOUND', 404);
    }
    const request = requestSnapshot.data();
    if (request.status !== 'Pending') {
      return sendError(res, 'This club access request has already been reviewed.', 'REQUEST_ALREADY_REVIEWED', 409);
    }

    const reviewedAt = new Date().toISOString();
    if (action === 'decline') {
      await db.runTransaction(async (transaction) => {
        const latest = await transaction.get(requestRef);
        if (!latest.exists || latest.data().status !== 'Pending') {
          const error = new Error('This club access request has already been reviewed.');
          error.code = 'REQUEST_ALREADY_REVIEWED';
          throw error;
        }
        transaction.update(requestRef, {
          status: 'Declined',
          reviewedAt,
          reviewedBy: req.user.adminId,
        });
      });
      return sendSuccess(res, 'Club access request declined.', {
        ...mapRequest(requestSnapshot),
        status: 'Declined',
        reviewedAt,
      });
    }

    try {
      await auth.getUserByEmail(request.email);
      return sendError(
        res,
        'This email already has a login account. Use the existing club account or resolve the duplicate before approving.',
        'EMAIL_ALREADY_EXISTS',
        409
      );
    } catch (err) {
      if (err.code !== 'auth/user-not-found') throw err;
    }

    const existingClub = await db
      .collection('Clubs')
      .where('contactEmail', '==', request.email)
      .limit(1)
      .get();
    if (!existingClub.empty) {
      return sendError(
        res,
        'A club is already registered with this email address.',
        'EMAIL_ALREADY_EXISTS',
        409
      );
    }

    createdUser = await auth.createUser({
      email: request.email,
      password: `Aa1!${randomBytes(32).toString('base64url')}`,
      displayName: request.representativeName,
    });

    const clubRef = db.collection('Clubs').doc();
    const clubId = clubRef.id;
    const createdAt = reviewedAt;
    const club = {
      clubId,
      clubName: request.clubName,
      description: `Verified Universiti Malaya student organization represented by ${request.representativeName}.`,
      contactEmail: request.email,
      authUId: createdUser.uid,
      authUid: createdUser.uid,
      picContactNum: '',
      representativeName: request.representativeName,
      isActive: true,
      createdAt,
    };
    await db.runTransaction(async (transaction) => {
      const latest = await transaction.get(requestRef);
      if (!latest.exists || latest.data().status !== 'Pending') {
        const error = new Error('This club access request has already been reviewed.');
        error.code = 'REQUEST_ALREADY_REVIEWED';
        throw error;
      }

      transaction.set(clubRef, club);
      transaction.update(requestRef, {
        status: 'Approved',
        reviewedAt,
        reviewedBy: req.user.adminId,
        createdClubId: clubId,
      });
    });

    return sendSuccess(res, 'Club access request approved and account activated.', {
      ...mapRequest(requestSnapshot),
      status: 'Approved',
      reviewedAt,
      createdClubId: clubId,
      club: {
        clubId,
        clubName: club.clubName,
        description: club.description,
        contactEmail: club.contactEmail,
        picContactNum: club.picContactNum,
        representativeName: club.representativeName,
        isActive: club.isActive,
        createdAt: club.createdAt,
      },
    });
  } catch (err) {
    if (createdUser) {
      try {
        await auth.deleteUser(createdUser.uid);
      } catch (cleanupError) {
        console.error('Failed to roll back Auth user after access request review error:', cleanupError);
      }
    }
    if (err.code === 'REQUEST_ALREADY_REVIEWED') {
      return sendError(res, err.message, err.code, 409);
    }
    if (err.code === 'auth/email-already-exists') {
      return sendError(res, 'This email already has a login account.', 'EMAIL_ALREADY_EXISTS', 409);
    }
    console.error('reviewClubAccessRequest error:', err);
    return sendError(res, 'Failed to process club access request.', 'INTERNAL_ERROR', 500);
  }
};
