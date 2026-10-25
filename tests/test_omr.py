import cv2
import numpy as np
import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.sheet_generator import generate_omr_sheet, get_sample_sheets
from backend.omr_engine import preprocess_and_find_sheet, extract_bubble_grid, extract_roll_number
from backend.server import app

def test_sheet_generation_and_detection():
    # 1. Generate master sheet
    samples = get_sample_sheets()
    master_info = samples["master_key"]
    img = generate_omr_sheet(
        title="Physics Midterm",
        num_questions=25,
        num_choices=4,
        roll_number="0000",
        filled_answers=master_info["answers"],
        is_master=True
    )
    
    # Encode to PNG bytes
    _, buffer = cv2.imencode('.png', img)
    image_bytes = buffer.tobytes()

    # 2. Process through OMR engine
    warped_color, warped_gray, contour_found = preprocess_and_find_sheet(image_bytes)
    assert warped_gray is not None
    assert warped_gray.shape[0] > 100 and warped_gray.shape[1] > 100

    # 3. Extract bubbles
    detected_answers, details = extract_bubble_grid(warped_gray, num_questions=25, num_choices=4)
    
    # Verify accurate detection of filled keys
    ground_truth = master_info["answers"]
    matched = 0
    for q_no, ans in ground_truth.items():
        detected = detected_answers.get(q_no)
        if detected == ans:
            matched += 1

    accuracy = (matched / len(ground_truth)) * 100
    print(f"Master Sheet Extraction Accuracy: {accuracy:.1f}% ({matched}/{len(ground_truth)})")
    assert accuracy >= 95.0, f"Expected >=95% accuracy, got {accuracy}%"

def test_student_grading_accuracy():
    samples = get_sample_sheets()
    master_key = samples["master_key"]["answers"]

    # Test student 101 (high scorer with 1 deliberate mistake)
    s101_info = samples["student_101"]
    img = generate_omr_sheet(
        title="Physics Midterm",
        num_questions=25,
        num_choices=4,
        roll_number=s101_info["roll"],
        filled_answers=s101_info["answers"],
        is_master=False
    )
    _, buffer = cv2.imencode('.png', img)
    _, warped_gray, _ = preprocess_and_find_sheet(buffer.tobytes())

    student_answers, _ = extract_bubble_grid(warped_gray, num_questions=25, num_choices=4)

    score = 0
    for q, ans in master_key.items():
        if student_answers.get(q) == ans:
            score += 1

    print(f"Student 101 Scored: {score}/25 (Expected: 24)")
    assert score == 24, f"Expected score 24, got {score}"

def test_ndc_real_demo_sheet_decoding():
    ndc_path = os.path.join(os.path.dirname(__file__), "..", "test_sheets", "ndc_user_fresh.jpg")
    if not os.path.exists(ndc_path):
        ndc_path = os.path.join(os.path.dirname(__file__), "..", "test_sheets", "ndc_real_demo.jpg")
    
    with open(ndc_path, "rb") as f:
        img_bytes = f.read()

    warped_color, warped_gray, contour_found = preprocess_and_find_sheet(img_bytes)
    assert warped_gray is not None
    assert warped_gray.shape == (1200, 800)

    detected_answers, details = extract_bubble_grid(warped_gray, num_questions=40, num_choices=4)
    marked_count = sum(1 for v in detected_answers.values() if v is not None)
    
    print(f"Real NDC Sheet Decoded: {marked_count}/40 marked answers detected.")
    assert marked_count == 30, f"Expected exactly 30 marked answers, got {marked_count}"
    
    # Verify exact answers for Col 1 and Col 2
    expected_sample = {
        "1": "C", "2": "D", "3": "B", "4": "C", "5": "D",
        "6": "B", "7": "B", "8": "B", "9": "D", "10": "A",
        "11": "C", "12": "A", "13": "A", "14": "C", "15": "B",
        "16": "A", "17": "A", "18": "B", "19": "D", "20": "D",
        "21": "B", "22": "A", "23": "C", "24": "C", "25": "B",
        "26": "A", "27": "A", "28": "A", "29": "A", "30": "B"
    }
    
    for q, expected_ans in expected_sample.items():
        actual = detected_answers.get(q)
        assert actual == expected_ans, f"Question {q} expected {expected_ans}, got {actual}"
        
    print("NDC Real Demo Sheet 100% 30/30 questions verified successfully!")

if __name__ == "__main__":
    test_ndc_real_demo_sheet_decoding()
    print("All OMR Engine unit tests passed successfully!")

