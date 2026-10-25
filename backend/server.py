import io
import json
import os
import time
import cv2
import numpy as np
import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter

from fastapi import FastAPI, File, Form, UploadFile, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Dict, List, Optional, Any

from .omr_engine import (
    preprocess_and_find_sheet,
    extract_bubble_grid,
    extract_roll_number,
    generate_annotated_overlay,
    OPTIONS
)
from .sheet_generator import generate_omr_sheet, get_sample_sheets

app = FastAPI(title="OMR QuickGrader - Academic Precision Engine", version="2.0.0")

# Setup CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
os.makedirs(DATA_DIR, exist_ok=True)
BATCHES_FILE = os.path.join(DATA_DIR, "batches.json")

def load_batches_db() -> List[Dict[str, Any]]:
    if not os.path.exists(BATCHES_FILE):
        return []
    try:
        with open(BATCHES_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []

def save_batches_db(batches: List[Dict[str, Any]]) -> None:
    try:
        with open(BATCHES_FILE, "w", encoding="utf-8") as f:
            json.dump(batches, f, indent=2)
    except Exception as e:
        print(f"Error saving batches DB: {e}")

# --- API Endpoints ---

@app.get("/api/health")
async def health():
    return {"status": "ok", "engine": "OpenCV OMR v2.0", "timestamp": time.time()}

@app.post("/api/scan-master-key")
async def scan_master_key(
    file: UploadFile = File(...),
    total_questions: int = Form(25),
    choices_per_q: int = Form(4),
    sensitivity: float = Form(0.20)
):
    try:
        content = await file.read()
        warped_color, warped_gray, contour_found = preprocess_and_find_sheet(content)
        raw_answers, details = extract_bubble_grid(
            warped_gray,
            num_questions=total_questions,
            num_choices=choices_per_q,
            bubble_sensitivity=sensitivity
        )

        # Filter active questions teacher marked
        valid_key = {q: ans for q, ans in raw_answers.items() if ans is not None and ans != "MULTIPLE"}

        # Visual overlay of detected master key
        annotated_overlay = generate_annotated_overlay(
            warped_color,
            details["bubble_coordinates"],
            raw_answers,
            valid_key
        )

        return {
            "status": "success",
            "contour_detected": contour_found,
            "total_active_questions": len(valid_key),
            "total_grid_questions": total_questions,
            "master_key": valid_key,
            "raw_answers": raw_answers,
            "annotated_image": annotated_overlay,
            "confidences": details["confidences"]
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to process master sheet: {str(e)}")

@app.post("/api/grade-student")
async def grade_student(
    file: UploadFile = File(...),
    master_key_json: str = Form(...),
    student_id: Optional[str] = Form("Auto_Detected"),
    points_per_correct: float = Form(1.0),
    negative_points: float = Form(0.0),
    choices_per_q: int = Form(4),
    sensitivity: float = Form(0.20)
):
    try:
        master_key: Dict[str, str] = json.loads(master_key_json)
        num_questions = max([int(k) for k in master_key.keys()]) if master_key else 25

        content = await file.read()
        warped_color, warped_gray, contour_found = preprocess_and_find_sheet(content)

        student_answers, details = extract_bubble_grid(
            warped_gray,
            num_questions=num_questions,
            num_choices=choices_per_q,
            bubble_sensitivity=sensitivity
        )

        # Extract auto roll number if request didn't specify custom
        final_student_id = student_id
        if not student_id or student_id == "Auto_Detected":
            detected_roll, _ = extract_roll_number(warped_gray)
            final_student_id = f"Roll #{detected_roll}"

        score = 0.0
        correct_count = 0
        wrong_count = 0
        blank_count = 0
        wrong_details = []

        total_questions = len(master_key)
        max_possible_marks = total_questions * points_per_correct

        for q_no_str, correct_ans in master_key.items():
            stu_ans = student_answers.get(q_no_str)

            if stu_ans == correct_ans:
                score += points_per_correct
                correct_count += 1
            else:
                status_type = "blank" if not stu_ans else ("multiple" if stu_ans == "MULTIPLE" else "wrong")
                if status_type == "blank":
                    blank_count += 1
                else:
                    wrong_count += 1
                    if negative_points > 0:
                        score = max(0.0, score - negative_points)

                wrong_details.append({
                    "question": int(q_no_str),
                    "student_marked": stu_ans if stu_ans else "BLANK",
                    "correct_answer": correct_ans,
                    "status": status_type
                })

        # Calculate final percentage
        percentage = round((score / max_possible_marks) * 100, 2) if max_possible_marks > 0 else 0.0
        passed = percentage >= 40.0

        # Create Visual Overlay
        annotated_overlay = generate_annotated_overlay(
            warped_color,
            details["bubble_coordinates"],
            student_answers,
            master_key
        )

        return {
            "status": "success",
            "student_id": final_student_id,
            "score": round(score, 2),
            "max_marks": max_possible_marks,
            "total_questions": total_questions,
            "correct_count": correct_count,
            "wrong_count": wrong_count,
            "blank_count": blank_count,
            "percentage": percentage,
            "passed": passed,
            "wrong_details": sorted(wrong_details, key=lambda x: x["question"]),
            "raw_responses": student_answers,
            "contour_detected": contour_found,
            "annotated_image": annotated_overlay
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to grade student sheet: {str(e)}")

@app.post("/api/grade-batch")
async def grade_batch(
    files: List[UploadFile] = File(...),
    master_key_json: str = Form(...),
    points_per_correct: float = Form(1.0),
    negative_points: float = Form(0.0),
    choices_per_q: int = Form(4),
    sensitivity: float = Form(0.20)
):
    try:
        master_key: Dict[str, str] = json.loads(master_key_json)
        results = []

        for idx, file in enumerate(files):
            content = await file.read()
            warped_color, warped_gray, contour_found = preprocess_and_find_sheet(content)
            num_questions = max([int(k) for k in master_key.keys()]) if master_key else 25

            student_answers, details = extract_bubble_grid(
                warped_gray,
                num_questions=num_questions,
                num_choices=choices_per_q,
                bubble_sensitivity=sensitivity
            )

            # Auto Roll ID
            detected_roll, _ = extract_roll_number(warped_gray)
            student_id = f"Roll #{detected_roll}" if detected_roll != "0000" else f"Student #{idx + 1:02d}"

            score = 0.0
            correct_count = 0
            wrong_count = 0
            blank_count = 0
            wrong_details = []

            for q_no_str, correct_ans in master_key.items():
                stu_ans = student_answers.get(q_no_str)
                if stu_ans == correct_ans:
                    score += points_per_correct
                    correct_count += 1
                else:
                    status_type = "blank" if not stu_ans else ("multiple" if stu_ans == "MULTIPLE" else "wrong")
                    if status_type == "blank":
                        blank_count += 1
                    else:
                        wrong_count += 1
                        if negative_points > 0:
                            score = max(0.0, score - negative_points)

                    wrong_details.append({
                        "question": int(q_no_str),
                        "student_marked": stu_ans if stu_ans else "BLANK",
                        "correct_answer": correct_ans,
                        "status": status_type
                    })

            max_possible = len(master_key) * points_per_correct
            pct = round((score / max_possible) * 100, 2) if max_possible > 0 else 0.0

            results.append({
                "student_id": student_id,
                "score": round(score, 2),
                "max_marks": max_possible,
                "total_questions": len(master_key),
                "correct_count": correct_count,
                "wrong_count": wrong_count,
                "blank_count": blank_count,
                "percentage": pct,
                "passed": pct >= 40.0,
                "wrong_details": sorted(wrong_details, key=lambda x: x["question"]),
                "raw_responses": student_answers
            })

        return {"status": "success", "total_graded": len(results), "results": results}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Batch grading error: {str(e)}")

@app.post("/api/export-excel")
async def export_excel(payload: str = Form(...)):
    try:
        data = json.loads(payload)
        batch_name = data.get("batch_name", "Exam Results")
        records: List[Dict[str, Any]] = data.get("records", [])
        master_key: Dict[str, str] = data.get("master_key", {})

        wb = openpyxl.Workbook()

        # Styles definition (Academic Precision palette)
        indigo_header_fill = PatternFill(start_color="3525CD", end_color="3525CD", fill_type="solid")
        indigo_sub_fill = PatternFill(start_color="4F46E5", end_color="4F46E5", fill_type="solid")
        accent_fill = PatternFill(start_color="EFF4FF", end_color="EFF4FF", fill_type="solid")
        pass_fill = PatternFill(start_color="D1FAE5", end_color="D1FAE5", fill_type="solid")
        fail_fill = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid")

        font_title = Font(name="Arial", size=16, bold=True, color="FFFFFF")
        font_header = Font(name="Arial", size=11, bold=True, color="FFFFFF")
        font_bold = Font(name="Arial", size=11, bold=True, color="0B1C30")
        font_regular = Font(name="Arial", size=10, color="0B1C30")
        font_pass = Font(name="Arial", size=10, bold=True, color="006C4A")
        font_fail = Font(name="Arial", size=10, bold=True, color="BA1A1A")

        thin_border = Border(
            left=Side(style='thin', color='C7C4D8'),
            right=Side(style='thin', color='C7C4D8'),
            top=Side(style='thin', color='C7C4D8'),
            bottom=Side(style='thin', color='C7C4D8')
        )

        # ---------------- SHEET 1: BATCH SUMMARY ----------------
        ws_sum = wb.active
        ws_sum.title = "Batch Summary"
        ws_sum.views.sheetView[0].showGridLines = True

        # Header Title
        ws_sum.merge_cells("A1:F2")
        title_cell = ws_sum["A1"]
        title_cell.value = f"OMR QUICKGRADER - {batch_name.upper()}"
        title_cell.font = font_title
        title_cell.fill = indigo_header_fill
        title_cell.alignment = Alignment(horizontal="center", vertical="center")

        # Stats Calculations
        total_students = len(records)
        scores = [r.get("score", 0) for r in records]
        percentages = [r.get("percentage", 0) for r in records]
        avg_score = round(float(np.mean(scores)), 2) if scores else 0
        avg_pct = round(float(np.mean(percentages)), 2) if percentages else 0
        max_score = max(scores) if scores else 0
        min_score = min(scores) if scores else 0
        passed_count = sum(1 for p in percentages if p >= 40.0)
        pass_rate = round((passed_count / max(1, total_students)) * 100, 1)

        summary_metrics = [
            ("Batch / Exam Name", batch_name),
            ("Date of Grading", time.strftime("%Y-%m-%d %H:%M:%S")),
            ("Total Students Graded", total_students),
            ("Class Average Score", f"{avg_score} ({avg_pct}%)"),
            ("Highest Score", f"{max_score}"),
            ("Lowest Score", f"{min_score}"),
            ("Passing Rate", f"{pass_rate}% ({passed_count}/{total_students} Passed)"),
            ("Master Key Total Questions", len(master_key))
        ]

        ws_sum.append([])
        ws_sum.append(["METRIC", "VALUE"])
        ws_sum["A4"].font = font_header
        ws_sum["A4"].fill = indigo_sub_fill
        ws_sum["B4"].font = font_header
        ws_sum["B4"].fill = indigo_sub_fill

        for row_idx, (k, v) in enumerate(summary_metrics, start=5):
            ws_sum.append([k, v])
            ws_sum.cell(row=row_idx, column=1).font = font_bold
            ws_sum.cell(row=row_idx, column=1).border = thin_border
            ws_sum.cell(row=row_idx, column=2).font = font_regular
            ws_sum.cell(row=row_idx, column=2).border = thin_border
            if row_idx % 2 == 1:
                ws_sum.cell(row=row_idx, column=1).fill = accent_fill
                ws_sum.cell(row=row_idx, column=2).fill = accent_fill

        ws_sum.column_dimensions["A"].width = 30
        ws_sum.column_dimensions["B"].width = 35

        # ---------------- SHEET 2: STUDENT ROSTER ----------------
        ws_stu = wb.create_sheet(title="Student Roster")
        ws_stu.views.sheetView[0].showGridLines = True

        headers = ["Rank", "Roll / Student ID", "Total Marks", "Scored Marks", "Percentage", "Status", "Correct", "Wrong", "Blank", "Mistake Summary"]
        ws_stu.append(headers)

        for col_num in range(1, len(headers) + 1):
            cell = ws_stu.cell(row=1, column=col_num)
            cell.font = font_header
            cell.fill = indigo_header_fill
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = thin_border

        # Sort students by score descending for ranking
        sorted_records = sorted(records, key=lambda x: x.get("score", 0), reverse=True)

        for rank, item in enumerate(sorted_records, start=1):
            wrong_list = item.get("wrong_details", [])
            wrong_str = ", ".join([f"Q{w['question']}: Marked({w['student_marked']})->Ans({w['correct_answer']})" for w in wrong_list])
            pct = item.get("percentage", 0.0)
            status = "PASS" if pct >= 40.0 else "FAIL"

            row_data = [
                rank,
                item.get("student_id", "N/A"),
                item.get("max_marks", item.get("total", len(master_key))),
                item.get("score", 0),
                f"{pct}%",
                status,
                item.get("correct_count", 0),
                item.get("wrong_count", 0),
                item.get("blank_count", 0),
                wrong_str
            ]
            ws_stu.append(row_data)

            curr_row = ws_stu.max_row
            for col_num in range(1, len(row_data) + 1):
                c = ws_stu.cell(row=curr_row, column=col_num)
                c.font = font_regular
                c.border = thin_border
                c.alignment = Alignment(horizontal="center" if col_num <= 9 else "left", vertical="center")

            # Highlight status cell
            status_cell = ws_stu.cell(row=curr_row, column=6)
            if status == "PASS":
                status_cell.fill = pass_fill
                status_cell.font = font_pass
            else:
                status_cell.fill = fail_fill
                status_cell.font = font_fail

        # Auto-adjust column widths
        for col in ws_stu.columns:
            max_len = max(len(str(cell.value or '')) for cell in col)
            col_letter = get_column_letter(col[0].column)
            ws_stu.column_dimensions[col_letter].width = max(max_len + 3, 12)
        ws_stu.column_dimensions["J"].width = 50

        # ---------------- SHEET 3: ITEM ANALYSIS ----------------
        if master_key and records:
            ws_item = wb.create_sheet(title="Item Analysis")
            ws_item.views.sheetView[0].showGridLines = True

            item_headers = ["Question #", "Correct Answer", "% Correct", "Difficulty", "Total Correct", "Total Wrong", "Marked A", "Marked B", "Marked C", "Marked D", "Blank / Multi"]
            ws_item.append(item_headers)

            for col_num in range(1, len(item_headers) + 1):
                cell = ws_item.cell(row=1, column=col_num)
                cell.font = font_header
                cell.fill = indigo_sub_fill
                cell.alignment = Alignment(horizontal="center", vertical="center")
                cell.border = thin_border

            for q_int in sorted([int(k) for k in master_key.keys()]):
                q_str = str(q_int)
                correct_ans = master_key[q_str]

                marked_counts = {"A": 0, "B": 0, "C": 0, "D": 0, "E": 0, "OTHER": 0}
                correct_for_q = 0

                for rec in records:
                    raw = rec.get("raw_responses", {})
                    ans = raw.get(q_str)
                    if ans in marked_counts:
                        marked_counts[ans] += 1
                    else:
                        marked_counts["OTHER"] += 1

                    if ans == correct_ans:
                        correct_for_q += 1

                pct_correct = round((correct_for_q / max(1, len(records))) * 100, 1)
                difficulty = "Easy" if pct_correct >= 75 else ("Moderate" if pct_correct >= 45 else "Hard")

                row_vals = [
                    f"Q{q_int}",
                    correct_ans,
                    f"{pct_correct}%",
                    difficulty,
                    correct_for_q,
                    len(records) - correct_for_q,
                    marked_counts["A"],
                    marked_counts["B"],
                    marked_counts["C"],
                    marked_counts["D"],
                    marked_counts["OTHER"]
                ]
                ws_item.append(row_vals)

                curr_r = ws_item.max_row
                for col_idx in range(1, len(row_vals) + 1):
                    cell = ws_item.cell(row=curr_r, column=col_idx)
                    cell.font = font_regular
                    cell.border = thin_border
                    cell.alignment = Alignment(horizontal="center", vertical="center")

            for col in ws_item.columns:
                max_len = max(len(str(cell.value or '')) for cell in col)
                col_letter = get_column_letter(col[0].column)
                ws_item.column_dimensions[col_letter].width = max(max_len + 3, 14)

        output = io.BytesIO()
        wb.save(output)
        output.seek(0)

        filename = f"OMR_Grades_{batch_name.replace(' ', '_')}.xlsx"
        return StreamingResponse(
            output,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Excel generation error: {str(e)}")

@app.post("/api/export-csv")
async def export_csv(payload: str = Form(...)):
    try:
        data = json.loads(payload)
        records = data.get("records", [])
        master_key = data.get("master_key", {})

        csv_lines = ["Rank,Roll/Student ID,Total Marks,Scored Marks,Percentage,Status,Correct,Wrong,Blank,Mistake Details\n"]
        sorted_records = sorted(records, key=lambda x: x.get("score", 0), reverse=True)

        for rank, item in enumerate(sorted_records, start=1):
            wrong_list = item.get("wrong_details", [])
            wrong_str = "; ".join([f"Q{w['question']}:{w['student_marked']}->{w['correct_answer']}" for w in wrong_list])
            pct = item.get("percentage", 0.0)
            status = "PASS" if pct >= 40.0 else "FAIL"
            row = [
                str(rank),
                str(item.get("student_id", "N/A")),
                str(item.get("max_marks", len(master_key))),
                str(item.get("score", 0)),
                f"{pct}%",
                status,
                str(item.get("correct_count", 0)),
                str(item.get("wrong_count", 0)),
                str(item.get("blank_count", 0)),
                f'"{wrong_str}"'
            ]
            csv_lines.append(",".join(row) + "\n")

        output = io.StringIO("".join(csv_lines))
        return StreamingResponse(
            io.BytesIO(output.getvalue().encode('utf-8')),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=OMR_Grades_Report.csv"}
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"CSV export error: {str(e)}")

@app.get("/api/generate-omr-sheet")
async def get_omr_sheet(
    title: str = "Class 10 Physics Midterm",
    num_questions: int = 25,
    num_choices: int = 4,
    roll_number: Optional[str] = None,
    is_master: bool = False
):
    img = generate_omr_sheet(
        title=title,
        num_questions=num_questions,
        num_choices=num_choices,
        roll_number=roll_number,
        is_master=is_master
    )
    _, buffer = cv2.imencode('.png', img)
    return StreamingResponse(
        io.BytesIO(buffer),
        media_type="image/png",
        headers={"Content-Disposition": f"inline; filename=OMR_{num_questions}Q_Sheet.png"}
    )

@app.get("/api/sample-sheets")
async def list_sample_sheets():
    samples = get_sample_sheets()
    metadata = {}
    for k, v in samples.items():
        metadata[k] = {
            "id": k,
            "name": v["name"],
            "roll": v["roll"],
            "is_master": v["is_master"],
            "answers": v["answers"]
        }
    return {"status": "success", "samples": metadata}

@app.get("/api/sample-sheet-image/{sample_id}")
async def get_sample_image(sample_id: str):
    samples = get_sample_sheets()
    if sample_id not in samples:
        raise HTTPException(status_code=404, detail="Sample sheet not found")

    sample_info = samples[sample_id]
    img = generate_omr_sheet(
        title="Class 10 Physics Midterm",
        num_questions=25,
        num_choices=4,
        roll_number=sample_info["roll"],
        filled_answers=sample_info["answers"],
        is_master=sample_info["is_master"]
    )
    _, buffer = cv2.imencode('.png', img)
    return StreamingResponse(
        io.BytesIO(buffer),
        media_type="image/png"
    )

# --- Batches Database Endpoints ---

@app.get("/api/batches")
async def get_batches():
    batches = load_batches_db()
    return {"status": "success", "batches": batches}

@app.post("/api/batches")
async def save_batch(batch_data: Dict[str, Any]):
    batches = load_batches_db()
    # Check if exists to update or insert
    batch_id = batch_data.get("id", str(int(time.time())))
    batch_data["id"] = batch_id
    batch_data["updated_at"] = time.strftime("%Y-%m-%d %H:%M:%S")

    existing_idx = next((i for i, b in enumerate(batches) if b.get("id") == batch_id), None)
    if existing_idx is not None:
        batches[existing_idx] = batch_data
    else:
        batches.insert(0, batch_data)

    save_batches_db(batches)
    return {"status": "success", "batch": batch_data}

@app.delete("/api/batches/{batch_id}")
async def delete_batch(batch_id: str):
    batches = load_batches_db()
    filtered = [b for b in batches if b.get("id") != batch_id]
    save_batches_db(filtered)
    return {"status": "success", "deleted": batch_id}

@app.get("/api/download-apk")
@app.head("/api/download-apk")
async def download_apk():
    # Look for compiled APK
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    possible_paths = [
        os.path.join(base_dir, "OMR_Manager.apk"),
        os.path.join(base_dir, "static", "OMR_Manager.apk"),
        os.path.join(base_dir, "OMR_QuickGrader.apk"),
        os.path.join(base_dir, "static", "OMR_QuickGrader.apk"),
        os.path.join(base_dir, "android_app", "app", "build", "outputs", "apk", "debug", "app-debug.apk")
    ]
    for path in possible_paths:
        if os.path.exists(path) and os.path.getsize(path) > 1000:
            return FileResponse(
                path=path,
                media_type="application/vnd.android.package-archive",
                filename="OMR_Manager.apk"
            )
    raise HTTPException(status_code=404, detail="APK build in progress or not found yet.")

# Mount static folder
STATIC_DIR = os.path.join(os.path.dirname(__file__), "..", "static")
os.makedirs(STATIC_DIR, exist_ok=True)
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
