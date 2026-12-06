import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db, bucket, hasStorageBucket } from '../config/firebase.js';
import { uploadMiddleware } from './imageController.js';
import { sendSuccess, sendError } from '../utils/response.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const localUploadsDir = path.resolve(__dirname, '../../uploads/clubs');

if (!fs.existsSync(localUploadsDir)) {
  fs.mkdirSync(localUploadsDir, { recursive: true });
}

async function findClub(clubId) {
  const docRef = db.collection('Clubs').doc(clubId);
  const docSnap = await docRef.get();
  if (docSnap.exists) return { ref: docRef, data: docSnap.data() };

  const query = await db.collection('Clubs').where('clubId', '==', clubId).limit(1).get();
  if (query.empty) return null;
  return { ref: query.docs[0].ref, data: query.docs[0].data() };
}

export const uploadClubLogo = (req, res) => {
  uploadMiddleware(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return sendError(res, 'File size exceeds 5MB limit', 'FILE_TOO_LARGE', 413);
      }
      if (err.code === 'UNSUPPORTED_MEDIA_TYPE') {
        return sendError(res, 'Only image/jpeg and image/png are allowed', 'UNSUPPORTED_MEDIA_TYPE', 415);
      }
      return sendError(res, err.message || 'File upload error', 'INVALID_FILE', 400);
    }

    try {
      if (!req.file) {
        return sendError(res, 'No file provided in image field', 'INVALID_FILE', 400);
      }

      const { clubId } = req.params;
      if (req.user.role === 'club' && req.user.clubId !== clubId) {
        return sendError(res, 'Forbidden: You can only update your own club profile', 'FORBIDDEN', 403);
      }

      const club = await findClub(clubId);
      if (!club) return sendError(res, 'Club not found', 'CLUB_NOT_FOUND', 404);

      const safeClubId = clubId.replace(/[^A-Za-z0-9_-]/g, '_');
      const ext = req.file.mimetype === 'image/png' ? 'png' : 'jpg';
      const fileName = `clubs/${safeClubId}.${ext}`;
      let logoUrl = '';

      if (hasStorageBucket && bucket) {
        try {
          const fileUpload = bucket.file(fileName);
          await fileUpload.save(req.file.buffer, {
            metadata: { contentType: req.file.mimetype },
            public: true,
          });
          logoUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;
        } catch (storageError) {
          console.warn('Firebase Storage upload failed, falling back to local storage:', storageError.message);
        }
      }

      if (!logoUrl) {
        const localFileName = `${safeClubId}.${ext}`;
        fs.writeFileSync(path.join(localUploadsDir, localFileName), req.file.buffer);
        const host = req.get('host') || 'localhost:5000';
        const protocol = req.protocol || 'http';
        logoUrl = `${protocol}://${host}/uploads/clubs/${localFileName}`;
      }

      await club.ref.update({ logoUrl, updatedAt: new Date().toISOString() });
      return sendSuccess(res, 'Club logo uploaded successfully', { clubId, logoUrl });
    } catch (err) {
      console.error('uploadClubLogo error:', err);
      return sendError(res, 'Failed to upload club logo', 'INTERNAL_ERROR', 500);
    }
  });
};

export const deleteClubLogo = async (req, res) => {
  try {
    const { clubId } = req.params;
    if (req.user.role === 'club' && req.user.clubId !== clubId) {
      return sendError(res, 'Forbidden: You can only update your own club profile', 'FORBIDDEN', 403);
    }

    const club = await findClub(clubId);
    if (!club) return sendError(res, 'Club not found', 'CLUB_NOT_FOUND', 404);

    const safeClubId = clubId.replace(/[^A-Za-z0-9_-]/g, '_');
    for (const ext of ['png', 'jpg']) {
      if (hasStorageBucket && bucket) {
        await bucket.file(`clubs/${safeClubId}.${ext}`).delete({ ignoreNotFound: true });
      }
      const localFilePath = path.join(localUploadsDir, `${safeClubId}.${ext}`);
      if (fs.existsSync(localFilePath)) fs.unlinkSync(localFilePath);
    }

    await club.ref.update({ logoUrl: null, updatedAt: new Date().toISOString() });
    return sendSuccess(res, 'Club logo removed successfully', { clubId, logoUrl: null });
  } catch (err) {
    console.error('deleteClubLogo error:', err);
    return sendError(res, 'Failed to remove club logo', 'INTERNAL_ERROR', 500);
  }
};
