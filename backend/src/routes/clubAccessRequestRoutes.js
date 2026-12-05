import express from 'express';
import {
  getClubAccessRequests,
  reviewClubAccessRequest,
  submitClubAccessRequest,
} from '../controllers/clubAccessRequestController.js';
import { authenticate, requireAdmin } from '../middlewares/auth.js';

const router = express.Router();

router.post('/', submitClubAccessRequest);
router.get('/', authenticate, requireAdmin, getClubAccessRequests);
router.patch('/:requestId/review', authenticate, requireAdmin, reviewClubAccessRequest);

export default router;
