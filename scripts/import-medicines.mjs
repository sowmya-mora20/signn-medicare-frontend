// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import admin from "firebase-admin";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const serviceAccountPath = path.join(rootDir, "serviceAccountKey.json");
const medicinesJsonPath = path.join(rootDir, "medicines_from_excel.json");

if (!fs.existsSync(serviceAccountPath)) {
  console.error("Missing service account key:", serviceAccountPath);
  process.exit(1);
}
if (!fs.existsSync(medicinesJsonPath)) {
  console.error("Missing medicines JSON:", medicinesJsonPath);
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf-8"));
const medicines = JSON.parse(fs.readFileSync(medicinesJsonPath, "utf-8"));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const collectionName = "medicine_products";

async function run() {
  let batch = db.batch();
  let count = 0;

  for (const med of medicines) {
    const docId = med.product_code || undefined;
    const ref = docId
      ? db.collection(collectionName).doc(docId)
      : db.collection(collectionName).doc();

    batch.set(ref, {
      ...med,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    count++;

    if (count % 400 === 0) {
      await batch.commit();
      batch = db.batch();
    }
  }

  await batch.commit();
  console.log(`Imported ${count} records into '${collectionName}' collection.`);
}

run().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});

