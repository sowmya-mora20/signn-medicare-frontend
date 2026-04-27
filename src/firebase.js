// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
// Central client-side service facade for auth-backed backend APIs.
import { auth } from "./firebaseApp";
import { apiRequest, createPollingSubscription } from "./lib/apiClient";

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toLocalDateString(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export { auth };

export async function createPatient(data) {
  const result = await apiRequest("/api/patients", { method: "POST", body: data });
  return result.uid;
}

export function listenPatients(callback) {
  return createPollingSubscription(() => apiRequest("/api/patients"), callback, 4000);
}

export async function searchPatients(term) {
  return apiRequest(`/api/patients?q=${encodeURIComponent(term || "")}`);
}

export async function createAppointment(data) {
  const result = await apiRequest("/api/appointments", { method: "POST", body: data });
  return result.apptId;
}

export function listenTodayAppointments(callback) {
  const today = toLocalDateString();
  return createPollingSubscription(
    () => apiRequest(`/api/appointments?date=${today}`),
    callback,
    4000
  );
}

export async function updateAppointmentStatus(apptId, status, extra = {}) {
  await apiRequest("/api/appointments", {
    method: "PATCH",
    body: { apptId, status, extra },
  });
}

export async function addToQueue(apptData) {
  await apiRequest("/api/queue", {
    method: "POST",
    body: { ...apptData, date: toLocalDateString() },
  });
}

export function listenQueue(callback) {
  const today = toLocalDateString();
  return createPollingSubscription(() => apiRequest(`/api/queue?date=${today}`), callback, 3000);
}

export async function updateQueueStatus(docId, status) {
  await apiRequest("/api/queue", { method: "PATCH", body: { docId, status } });
}

export function listenMedicines(callback) {
  return createPollingSubscription(() => apiRequest("/api/medicines"), callback, 15000);
}

export async function savePrescription(data) {
  const result = await apiRequest("/api/prescriptions", { method: "POST", body: data });
  return result.id;
}

export async function getPrescriptionByAppt(apptId) {
  return apiRequest(`/api/prescriptions?apptId=${encodeURIComponent(apptId)}`);
}

export function listenDoctorHistory(doctorId, callback) {
  return createPollingSubscription(
    () => apiRequest(`/api/prescriptions?doctorId=${encodeURIComponent(doctorId)}`),
    callback,
    6000
  );
}

export async function saveMDReview(data) {
  const result = await apiRequest("/api/md-reviews", { method: "POST", body: data });
  return result.id;
}

export function listenPendingReviews(callback) {
  return createPollingSubscription(() => apiRequest("/api/pending-reviews"), callback, 5000);
}

export function listenNotifications(callback, { unreadOnly = false, limit = 50 } = {}) {
  const query = new URLSearchParams();
  if (unreadOnly) query.set("unreadOnly", "true");
  if (limit) query.set("limit", String(limit));
  const qs = query.toString();
  const path = `/api/notifications${qs ? `?${qs}` : ""}`;
  return createPollingSubscription(() => apiRequest(path), callback, 5000);
}

export async function createNotification(data) {
  const result = await apiRequest("/api/notifications", { method: "POST", body: data });
  return result.id;
}

export async function markNotificationRead(notificationId, read = true) {
  await apiRequest("/api/notifications", {
    method: "PATCH",
    body: { notificationId, read },
  });
}

export async function saveUserProfile(uid, data) {
  if (!uid) throw new Error("uid is required");
  return apiRequest("/api/profile", { method: "PUT", body: data });
}

export async function getUserProfile(uid) {
  if (!uid) return null;
  return apiRequest(`/api/profile?uid=${encodeURIComponent(uid)}`);
}
