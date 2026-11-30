
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import admin from '../src/config/firebase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
  path: path.resolve(__dirname, '../.env')
});

const { auth, db } = await import('../src/config/firebase.js');

const ADMIN_EMAIL = 'test-admin@eventpool.local';
const ADMIN_PASSWORD = 'TestAdmin123!';

async function seedAdmin() {
  try {
    let user;

    try {
      user = await auth.getUserByEmail(ADMIN_EMAIL);
      console.log('Existing emulator Admin Auth user found.');
    } catch (error) {
      if (error.code !== 'auth/user-not-found') throw error;

      user = await auth.createUser({
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        displayName: 'Local Test Admin'
      });

      console.log('Created emulator Admin Auth user.');
    }

    await db.collection('Admins').doc(user.uid).set({
      adminId: user.uid,
      userName: 'Local Test Admin',
      email: ADMIN_EMAIL
    });

    console.log('Local Admin Firestore document created.');
    console.log('Admin UID:', user.uid);
    console.log('Seeding completed.');
  } catch (error) {
    console.error('Failed to seed local Admin:', error);
    process.exitCode = 1;
  }
}

await seedAdmin();
process.exit();
