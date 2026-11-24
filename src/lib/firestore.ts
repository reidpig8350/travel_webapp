import { Firestore } from '@google-cloud/firestore';
import path from 'path';
import fs from 'fs';

const globalForFirestore = globalThis as unknown as { firestore?: Firestore };

function createFirestoreClient(): Firestore {
  const keyPath = path.resolve(process.cwd(), 'gcp_service_account_key.json');
  return new Firestore({
    projectId: process.env.GCP_PROJECT_ID || 'precious-photos-484800',
    ignoreUndefinedProperties: true,
    ...(fs.existsSync(keyPath) ? { keyFilename: keyPath } : {}),
  });
}

export const firestore = globalForFirestore.firestore ?? createFirestoreClient();

if (process.env.NODE_ENV !== 'production') {
  globalForFirestore.firestore = firestore;
}
