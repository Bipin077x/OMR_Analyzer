import sys
import os
import io
import json
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from backend.server import app
from backend.sheet_generator import generate_omr_sheet, get_sample_sheets
import cv2

client = TestClient(app)

def test_api_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    print("Health check endpoint: OK")

def test_api_sample_sheets():
    response = client.get("/api/sample-sheets")
    assert response.status_code == 200
    data = response.json()
    assert "master_key" in data["samples"]
    print("Sample sheets endpoint: OK")

def test_api_scan_master_and_grade_ndc_student():
    ndc_path = os.path.join(os.path.dirname(__file__), "..", "test_sheets", "ndc_user_fresh.jpg")
    if not os.path.exists(ndc_path):
        ndc_path = os.path.join(os.path.dirname(__file__), "..", "test_sheets", "ndc_real_demo.jpg")
    
    with open(ndc_path, "rb") as f:
        img_bytes = f.read()

    # 1. Scan master key
    files = {"file": ("master_ndc.jpg", img_bytes, "image/jpeg")}
    data = {"total_questions": 40, "choices_per_q": 4, "sensitivity": 0.50}
    res_master = client.post("/api/scan-master-key", files=files, data=data)
    assert res_master.status_code == 200
    master_res_json = res_master.json()
    assert master_res_json["status"] == "success"
    assert master_res_json["total_active_questions"] == 30
    print("Scan master key endpoint: OK (30/40 active questions detected)")

    # 2. Grade student sheet using master key
    s_files = {"file": ("student_ndc.jpg", img_bytes, "image/jpeg")}
    s_data = {
        "master_key_json": json.dumps(master_res_json["master_key"]),
        "student_id": "Md. Shafayat Sakin (Roll 12704025)",
        "points_per_correct": 1.0,
        "negative_points": 0.0,
        "choices_per_q": 4,
        "sensitivity": 0.50
    }
    res_grade = client.post("/api/grade-student", files=s_files, data=s_data)
    assert res_grade.status_code == 200
    grade_json = res_grade.json()
    assert grade_json["score"] == 30.0
    assert grade_json["percentage"] == 100.0
    assert grade_json["annotated_image"].startswith("data:image/jpeg;base64,")
    print("Grade student endpoint: OK (Score: 30/30, 100.0% match with master key)")


def test_api_export_excel():
    payload = {
        "batch_name": "Midterm Exam",
        "master_key": {"1": "A", "2": "B", "3": "C"},
        "records": [
            {
                "student_id": "Roll #101",
                "score": 3,
                "max_marks": 3,
                "percentage": 100.0,
                "correct_count": 3,
                "wrong_count": 0,
                "blank_count": 0,
                "wrong_details": [],
                "raw_responses": {"1": "A", "2": "B", "3": "C"}
            }
        ]
    }
    res = client.post("/api/export-excel", data={"payload": json.dumps(payload)})
    assert res.status_code == 200
    assert len(res.content) > 1000
    assert res.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    print("Excel export endpoint: OK (Excel bytes generated)")

def test_api_batches_crud():
    test_batch = {
        "id": "test_batch_1",
        "name": "Unit Test Batch",
        "num_questions": 25,
        "records": []
    }
    res_save = client.post("/api/batches", json=test_batch)
    assert res_save.status_code == 200
    
    res_get = client.get("/api/batches")
    assert res_get.status_code == 200
    batches = res_get.json()["batches"]
    assert any(b["id"] == "test_batch_1" for b in batches)

    res_del = client.delete("/api/batches/test_batch_1")
    assert res_del.status_code == 200
    print("Batches CRUD endpoints: OK")

def test_api_download_apk():
    res = client.get("/api/download-apk")
    assert res.status_code == 200
    assert len(res.content) > 1000000  # APK is ~9.5 MB
    assert res.headers["content-type"] == "application/vnd.android.package-archive"
    print("APK download endpoint: OK (9.5MB APK served)")

if __name__ == "__main__":
    test_api_health()
    test_api_sample_sheets()
    test_api_scan_master_and_grade_ndc_student()
    test_api_export_excel()
    test_api_batches_crud()
    test_api_download_apk()
    print("\nALL FASTAPI INTEGRATION TESTS PASSED 100%!")

