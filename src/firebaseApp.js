// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { firebaseConfig, missingFirebaseEnvKeys } from "./config";

// Fail early if required frontend Firebase keys are missing.
if (missingFirebaseEnvKeys.length) {
  throw new Error(
    `Missing Firebase env vars: ${missingFirebaseEnvKeys.join(", ")}. ` +
      "In Vercel, add these keys under Project Settings -> Environment Variables, then redeploy."
  );
}

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
