import os
import sys
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
import cv2
from backend.sheet_generator import generate_omr_sheet, get_sample_sheets

def export_samples():
    output_dir = os.path.join(os.path.dirname(__file__), "..", "sample_data")
    os.makedirs(output_dir, exist_ok=True)
    
    samples = get_sample_sheets()
    for key, info in samples.items():
        img = generate_omr_sheet(
            title="Class 10 Physics Midterm",
            num_questions=25,
            num_choices=4,
            roll_number=info["roll"],
            filled_answers=info["answers"],
            is_master=info["is_master"]
        )
        file_path = os.path.join(output_dir, f"{key}.png")
        cv2.imwrite(file_path, img)
        print(f"Exported sample: {file_path}")

    # Also export a blank printable template
    blank = generate_omr_sheet(
        title="Class 10 Physics Midterm",
        num_questions=25,
        num_choices=4,
        roll_number="",
        filled_answers=None,
        is_master=False
    )
    blank_path = os.path.join(output_dir, "blank_25q_sheet.png")
    cv2.imwrite(blank_path, blank)
    print(f"Exported blank sheet: {blank_path}")

if __name__ == "__main__":
    export_samples()
