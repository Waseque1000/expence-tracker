import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export class FirebaseAdminConfigurationError extends Error {
  constructor() {
    super(
      "Firebase Admin credentials are missing. Configure FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PRIVATE_KEY."
    );
    this.name = "FirebaseAdminConfigurationError";
  }
}

export function getFirebaseAdminAuth() {
  const projectId =
    process.env.FIREBASE_ADMIN_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    throw new FirebaseAdminConfigurationError();
  }

  const app =
    getApps().find((candidate) => candidate.name === "expenseflow-admin") ??
    initializeApp(
      { credential: cert({ projectId, clientEmail, privateKey }) },
      "expenseflow-admin"
    );

  return getAuth(app);
}
