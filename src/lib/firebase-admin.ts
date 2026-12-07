import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export class FirebaseAdminConfigurationError extends Error {
  constructor(message = "Firebase project ID is missing. Configure FIREBASE_ADMIN_PROJECT_ID or NEXT_PUBLIC_FIREBASE_PROJECT_ID.") {
    super(message);
    this.name = "FirebaseAdminConfigurationError";
  }
}

export function getFirebaseAdminAuth() {
  const projectId =
    process.env.FIREBASE_ADMIN_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId) {
    throw new FirebaseAdminConfigurationError();
  }

  if (Boolean(clientEmail) !== Boolean(privateKey)) {
    throw new FirebaseAdminConfigurationError(
      "Incomplete Firebase Admin credentials: both FIREBASE_ADMIN_CLIENT_EMAIL and FIREBASE_ADMIN_PRIVATE_KEY must be set together."
    );
  }

  const options =
    clientEmail && privateKey
      ? { credential: cert({ projectId, clientEmail, privateKey }), projectId }
      : { projectId };

  const app =
    getApps().find((candidate) => candidate.name === "expenseflow-admin") ??
    initializeApp(options, "expenseflow-admin");

  return getAuth(app);
}
