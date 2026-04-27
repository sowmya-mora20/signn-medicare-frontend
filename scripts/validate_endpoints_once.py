# Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
from __future__ import annotations

import datetime as dt
import os
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from unittest.mock import patch


class _ServerTimestamp:
    pass


SERVER_TS = _ServerTimestamp()


@dataclass
class _ArrayUnion:
    values: list[Any]


@dataclass
class _ArrayRemove:
    values: list[Any]


class FakeDocSnapshot:
    def __init__(self, doc_id: str, data: dict[str, Any] | None):
        self.id = doc_id
        self._data = data

    @property
    def exists(self):
        return self._data is not None

    def to_dict(self):
        return dict(self._data) if self._data is not None else None


class FakeDocRef:
    def __init__(self, collection: "FakeCollection", doc_id: str):
        self.collection = collection
        self.id = doc_id

    def set(self, payload: dict[str, Any], merge: bool = False):
        existing = self.collection._docs.get(self.id, {}) if merge else {}
        next_data = {**existing}
        for k, v in payload.items():
            next_data[k] = self.collection._resolve_value(k, v, next_data)
        self.collection._docs[self.id] = next_data

    def update(self, payload: dict[str, Any]):
        if self.id not in self.collection._docs:
            self.collection._docs[self.id] = {}
        for k, v in payload.items():
            self.collection._docs[self.id][k] = self.collection._resolve_value(
                k, v, self.collection._docs[self.id]
            )

    def get(self):
        return FakeDocSnapshot(self.id, self.collection._docs.get(self.id))


class FakeQuery:
    def __init__(self, collection: "FakeCollection", filters=None, limit_count: int | None = None):
        self.collection = collection
        self.filters = list(filters or [])
        self.limit_count = limit_count

    def where(self, field: str, op: str, value: Any):
        return FakeQuery(self.collection, self.filters + [(field, op, value)], self.limit_count)

    def limit(self, count: int):
        return FakeQuery(self.collection, self.filters, count)

    def stream(self):
        rows = []
        for doc_id, data in self.collection._docs.items():
            include = True
            for field, op, value in self.filters:
                current = data.get(field)
                if op == "==":
                    include = current == value
                else:
                    include = False
                if not include:
                    break
            if include:
                rows.append(FakeDocSnapshot(doc_id, data))
        if self.limit_count is not None:
            rows = rows[: self.limit_count]
        return rows


class FakeCollection:
    def __init__(self, name: str, docs: dict[str, dict[str, Any]] | None = None):
        self.name = name
        self._docs: dict[str, dict[str, Any]] = docs or {}
        self._counter = len(self._docs)

    def _resolve_value(self, key: str, value: Any, current_doc: dict[str, Any]):
        if value is SERVER_TS:
            return dt.datetime.now(dt.timezone.utc).isoformat()
        if isinstance(value, _ArrayUnion):
            existing = list(current_doc.get(key) or [])
            for item in value.values:
                if item not in existing:
                    existing.append(item)
            return existing
        if isinstance(value, _ArrayRemove):
            existing = list(current_doc.get(key) or [])
            return [x for x in existing if x not in value.values]
        return value

    def stream(self):
        return [FakeDocSnapshot(doc_id, data) for doc_id, data in self._docs.items()]

    def document(self, doc_id: str | None = None):
        if not doc_id:
            self._counter += 1
            doc_id = f"{self.name}_{self._counter}"
        return FakeDocRef(self, doc_id)

    def where(self, field: str, op: str, value: Any):
        return FakeQuery(self, [(field, op, value)])


class FakeDB:
    def __init__(self):
        self.collections: dict[str, FakeCollection] = {
            "users": FakeCollection("users", {"u1": {"name": "Tester", "role": "doctor"}}),
            "patients": FakeCollection("patients", {}),
            "appointments": FakeCollection("appointments", {}),
            "queue": FakeCollection("queue", {}),
            "medicine_products": FakeCollection("medicine_products", {"m1": {"name": "Paracetamol"}}),
            "prescriptions": FakeCollection("prescriptions", {}),
            "md_reviews": FakeCollection("md_reviews", {}),
            "notifications": FakeCollection("notifications", {}),
        }

    def collection(self, name: str):
        if name not in self.collections:
            self.collections[name] = FakeCollection(name, {})
        return self.collections[name]


def run_validation():
    os.environ.setdefault("SARVAM_API_KEY", "")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

    fake_db = FakeDB()

    import app.core.firebase as firebase_core

    with patch.object(firebase_core, "get_db", return_value=fake_db), patch(
        "firebase_admin.firestore.SERVER_TIMESTAMP", SERVER_TS
    ), patch(
        "firebase_admin.firestore.ArrayUnion", side_effect=lambda values: _ArrayUnion(values)
    ), patch("firebase_admin.firestore.ArrayRemove", side_effect=lambda values: _ArrayRemove(values)):
        from app.core.security import require_auth
        from app.main import app
        from fastapi.testclient import TestClient

        app.dependency_overrides[require_auth] = lambda: {"uid": "u1"}
        client = TestClient(app)

        checks: list[tuple[str, int, bool, Any]] = []

        r = client.get("/health")
        checks.append(("GET /health", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.put("/api/profile", json={"name": "Tester", "role": "doctor"})
        checks.append(("PUT /api/profile", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.get("/api/profile?uid=u1")
        checks.append(("GET /api/profile", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.post("/api/patients", json={"name": "Patient A", "phone": "99999"})
        patient_uid = r.json().get("data", {}).get("uid")
        checks.append(("POST /api/patients", r.status_code, bool(patient_uid), r.json()))

        r = client.get("/api/patients")
        checks.append(("GET /api/patients", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.post(
            "/api/appointments",
            json={
                "patientUid": patient_uid,
                "patientName": "Patient A",
                "date": "2026-04-22",
                "slot": "10:00",
                "doctorName": "Dr. X",
                "mdReviewed": False,
            },
        )
        appt_id = r.json().get("data", {}).get("apptId")
        checks.append(("POST /api/appointments", r.status_code, bool(appt_id), r.json()))

        r = client.get("/api/appointments?date=2026-04-22")
        checks.append(("GET /api/appointments", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.patch(
            "/api/appointments",
            json={"apptId": appt_id, "status": "Completed", "extra": {"mdReviewed": False}},
        )
        checks.append(("PATCH /api/appointments", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.post(
            "/api/queue",
            json={"apptId": appt_id, "patientUid": patient_uid, "patientName": "Patient A", "date": "2026-04-22"},
        )
        queue_id = r.json().get("data", {}).get("id")
        checks.append(("POST /api/queue", r.status_code, bool(queue_id), r.json()))

        r = client.get("/api/queue?date=2026-04-22")
        checks.append(("GET /api/queue", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.patch("/api/queue", json={"docId": queue_id, "status": "In Consultation"})
        checks.append(("PATCH /api/queue", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.get("/api/medicines")
        checks.append(("GET /api/medicines", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.post(
            "/api/prescriptions",
            json={"apptId": appt_id, "doctorId": "u1", "patientName": "Patient A", "medicines": []},
        )
        checks.append(("POST /api/prescriptions", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.get(f"/api/prescriptions?apptId={appt_id}")
        checks.append(("GET /api/prescriptions?apptId", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.get("/api/prescriptions?doctorId=u1")
        checks.append(("GET /api/prescriptions?doctorId", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.post("/api/md-reviews", json={"apptId": appt_id, "comment": "Looks good"})
        checks.append(("POST /api/md-reviews", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.get("/api/pending-reviews")
        checks.append(("GET /api/pending-reviews", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.post("/api/notifications", json={"title": "N1", "message": "Msg", "targetUserId": "u1"})
        notif_id = r.json().get("data", {}).get("id")
        checks.append(("POST /api/notifications", r.status_code, bool(notif_id), r.json()))

        r = client.get("/api/notifications")
        checks.append(("GET /api/notifications", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.patch("/api/notifications", json={"notificationId": notif_id, "read": True})
        checks.append(("PATCH /api/notifications", r.status_code, r.json().get("ok") is True, r.json()))

        r = client.post(
            "/api/sarvam/stt",
            files={"file": ("sample.webm", b"abc", "audio/webm")},
            data={"model": "saaras:v3", "with_timestamps": "false"},
        )
        checks.append(
            ("POST /api/sarvam/stt", r.status_code, r.status_code == 500 and r.json().get("ok") is False, r.json())
        )

        print("Endpoint validation results:")
        all_pass = True
        for name, code, passed, payload in checks:
            all_pass = all_pass and passed
            print(f"- {name}: status={code} pass={passed}")
            if not passed:
                print(f"  payload={payload}")

        print(f"ALL_PASS={all_pass}")


if __name__ == "__main__":
    run_validation()
