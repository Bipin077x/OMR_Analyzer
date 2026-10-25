import cv2
import numpy as np
import io
from typing import Dict, List, Optional

OPTIONS = ["A", "B", "C", "D", "E"]

def draw_aruco_marker(img: np.ndarray, x: int, y: int, marker_id: int, size: int = 40):
    """Draws an ArUco marker at the specified coordinates."""
    try:
        aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
        marker_img = cv2.aruco.generateImageMarker(aruco_dict, marker_id, size)
    except AttributeError:
        aruco_dict = cv2.aruco.Dictionary_get(cv2.aruco.DICT_4X4_50)
        marker_img = cv2.aruco.drawMarker(aruco_dict, marker_id, size)
    
    marker_bgr = cv2.cvtColor(marker_img, cv2.COLOR_GRAY2BGR)
    img[y:y+size, x:x+size] = marker_bgr

def generate_omr_sheet(
    title: str = "Class 10 Physics Midterm",
    num_questions: int = 25,
    num_choices: int = 4,
    roll_number: Optional[str] = None,
    filled_answers: Optional[Dict[str, str]] = None,
    is_master: bool = False
) -> np.ndarray:
    """
    Generates a crisp high-resolution 1200x1600 A4-proportional OMR sheet.
    Can be used for printing blank sheets or rendering sample filled sheets.
    """
    width = 1200
    height = 1600
    # White background
    img = np.ones((height, width, 3), dtype=np.uint8) * 255

    # Outer border & ArUco corner markers
    fid_size = 40
    fid_margin = 35
    draw_aruco_marker(img, fid_margin, fid_margin, 0, fid_size)
    draw_aruco_marker(img, width - fid_margin - fid_size, fid_margin, 1, fid_size)
    draw_aruco_marker(img, width - fid_margin - fid_size, height - fid_margin - fid_size, 2, fid_size)
    draw_aruco_marker(img, fid_margin, height - fid_margin - fid_size, 3, fid_size)

    # Header title
    cv2.putText(img, "OMR QUICKGRADER - ANSWER SHEET", (fid_margin + fid_size + 20, 65),
                cv2.FONT_HERSHEY_DUPLEX, 0.9, (15, 23, 42), 2)
    
    subtitle = "MASTER ANSWER KEY" if is_master else (f"EXAM: {title.upper()}")
    sub_color = (205, 37, 53) if is_master else (70, 69, 85)
    cv2.putText(img, subtitle, (fid_margin + fid_size + 20, 100),
                cv2.FONT_HERSHEY_DUPLEX, 0.7, sub_color, 2)

    # Header Divider Line
    cv2.line(img, (fid_margin, 125), (width - fid_margin, 125), (200, 200, 200), 2)

    # Roll Number Box (Top-Left under divider)
    roll_x1 = fid_margin + 20
    roll_y1 = 145
    roll_x2 = roll_x1 + 380
    roll_y2 = roll_y1 + 130
    cv2.rectangle(img, (roll_x1, roll_y1), (roll_x2, roll_y2), (180, 180, 180), 1)
    cv2.putText(img, "STUDENT ROLL NO.", (roll_x1 + 10, roll_y1 + 22),
                cv2.FONT_HERSHEY_SIMPLEX, 0.55, (30, 30, 30), 1)

    # 4-digit roll number boxes
    digits = 4
    roll_str = str(roll_number or "101").zfill(digits)[-digits:]
    digit_w = 60
    digit_h = 75
    digit_start_x = roll_x1 + 20
    digit_start_y = roll_y1 + 38

    for d_idx, d_char in enumerate(roll_str):
        dx = digit_start_x + (d_idx * (digit_w + 15))
        cv2.rectangle(img, (dx, digit_start_y), (dx + digit_w, digit_start_y + digit_h), (50, 50, 50), 2)
        cv2.putText(img, d_char, (dx + 18, digit_start_y + 52),
                    cv2.FONT_HERSHEY_DUPLEX, 1.2, (15, 23, 42), 2)

    # Instructions box (Top-Right under divider)
    inst_x1 = roll_x2 + 30
    inst_y1 = 145
    inst_x2 = width - fid_margin - 20
    inst_y2 = roll_y2
    cv2.rectangle(img, (inst_x1, inst_y1), (inst_x2, inst_y2), (230, 235, 245), -1)
    cv2.rectangle(img, (inst_x1, inst_y1), (inst_x2, inst_y2), (180, 190, 210), 1)
    cv2.putText(img, "INSTRUCTIONS:", (inst_x1 + 15, inst_y1 + 25),
                cv2.FONT_HERSHEY_SIMPLEX, 0.55, (15, 23, 42), 2)
    cv2.putText(img, "* Use blue/black ballpoint pen or dark pencil.", (inst_x1 + 15, inst_y1 + 52),
                cv2.FONT_HERSHEY_SIMPLEX, 0.45, (60, 60, 70), 1)
    cv2.putText(img, "* Fill circles completely. Do not tick, cross or fold.", (inst_x1 + 15, inst_y1 + 75),
                cv2.FONT_HERSHEY_SIMPLEX, 0.45, (60, 60, 70), 1)
    cv2.putText(img, "* Correct: ( * )   Incorrect: ( X ) ( / ) ( . )", (inst_x1 + 15, inst_y1 + 98),
                cv2.FONT_HERSHEY_SIMPLEX, 0.45, (60, 60, 70), 1)

    # Grid Area
    header_offset_y = int(height * 0.18)  # ~288px
    footer_offset_y = int(height * 0.04)  # ~64px
    margin_x = int(width * 0.04)          # ~48px

    grid_h = height - header_offset_y - footer_offset_y
    grid_w = width - (2 * margin_x)

    num_cols = 1 if num_questions <= 25 else (2 if num_questions <= 50 else (3 if num_questions <= 75 else 4))
    q_per_col = int(np.ceil(num_questions / num_cols))
    col_width = grid_w // num_cols

    q_counter = 1

    for col_idx in range(num_cols):
        col_x_start = margin_x + (col_idx * col_width)
        col_content_x = col_x_start + int(col_width * 0.15)
        col_content_w = int(col_width * 0.82)
        choice_width = col_content_w // num_choices
        row_height = grid_h // q_per_col

        # Column Header (Q# and A B C D)
        header_y = header_offset_y - 20
        cv2.putText(img, "Q#", (col_x_start + 8, header_y),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (100, 100, 100), 2)
        for opt_idx, opt_char in enumerate(OPTIONS[:num_choices]):
            ox = col_content_x + (opt_idx * choice_width) + (choice_width // 2) - 6
            cv2.putText(img, opt_char, (ox, header_y),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.55, (100, 100, 100), 2)

        # Draw Question Rows
        for row_idx in range(q_per_col):
            if q_counter > num_questions:
                break

            q_key = str(q_counter)
            y_start = header_offset_y + (row_idx * row_height)
            y_center = y_start + (row_height // 2)

            # Alternate row subtle tint
            if row_idx % 2 == 1:
                cv2.rectangle(img, (col_x_start, y_start + 2),
                              (col_x_start + col_width - 8, y_start + row_height - 2),
                              (248, 250, 254), -1)

            # Question Number
            q_label = f"{q_counter:02d}"
            cv2.putText(img, q_label, (col_x_start + 6, y_center + 6),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.55, (30, 30, 40), 2)

            # Bubbles A, B, C, D, (E)
            target_answer = filled_answers.get(q_key) if filled_answers else None

            for opt_idx, opt_char in enumerate(OPTIONS[:num_choices]):
                x_center = col_content_x + (opt_idx * choice_width) + (choice_width // 2)
                radius = int(min(choice_width, row_height) * 0.32)

                if target_answer == opt_char:
                    # Filled dark bubble (simulate realistic pencil/pen fill)
                    cv2.circle(img, (x_center, y_center), radius, (25, 25, 25), -1)
                    # Add tiny organic variance
                    cv2.circle(img, (x_center + 1, y_center - 1), radius - 2, (10, 10, 10), -1)
                else:
                    # Empty bubble circle with inner option letter
                    cv2.circle(img, (x_center, y_center), radius, (140, 140, 150), 2)
                    cv2.putText(img, opt_char, (x_center - 5, y_center + 5),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.42, (140, 140, 150), 1)

            q_counter += 1

    return img

def get_sample_sheets() -> Dict[str, Dict[str, Any]]:
    """
    Pre-generates Master Key and 4 student test sheets with known ground truths.
    """
    # 25-question master key
    master_key = {
        "1": "A", "2": "C", "3": "B", "4": "D", "5": "A",
        "6": "B", "7": "C", "8": "A", "9": "D", "10": "B",
        "11": "C", "12": "A", "13": "D", "14": "B", "15": "C",
        "16": "A", "17": "D", "18": "B", "19": "C", "20": "A",
        "21": "D", "22": "B", "23": "C", "24": "A", "25": "D"
    }

    # Student 1: High Achiever (24/25, Roll 101) - Misses Q14 (marked A instead of B)
    s1_answers = master_key.copy()
    s1_answers["14"] = "A"

    # Student 2: Good (21/25, Roll 102) - Misses Q5(B), Q14(C), Q19(B), Q22(blank)
    s2_answers = master_key.copy()
    s2_answers["5"] = "B"
    s2_answers["14"] = "C"
    s2_answers["19"] = "B"
    del s2_answers["22"]

    # Student 3: Average (16/25, Roll 103)
    s3_answers = master_key.copy()
    s3_answers["2"] = "A"
    s3_answers["4"] = "B"
    s3_answers["7"] = "D"
    s3_answers["9"] = "A"
    s3_answers["13"] = "B"
    s3_answers["15"] = "A"
    s3_answers["18"] = "C"
    s3_answers["21"] = "B"
    s3_answers["24"] = "C"

    # Student 4: Needs Support (10/25, Roll 104)
    s4_answers = {
        "1": "A", "2": "B", "3": "C", "4": "D", "5": "C",
        "6": "A", "7": "A", "8": "A", "9": "B", "10": "C",
        "11": "D", "12": "A", "13": "A", "14": "A", "15": "B",
        "16": "C", "17": "C", "18": "D", "19": "A", "20": "B",
        "21": "C", "22": "B", "23": "D", "24": "B", "25": "A"
    }

    return {
        "master_key": {
            "name": "Master Key (Answer Key)",
            "roll": "KEY",
            "answers": master_key,
            "is_master": True
        },
        "student_101": {
            "name": "Alex Johnson (Roll #101)",
            "roll": "0101",
            "answers": s1_answers,
            "is_master": False
        },
        "student_102": {
            "name": "Sophia Martinez (Roll #102)",
            "roll": "0102",
            "answers": s2_answers,
            "is_master": False
        },
        "student_103": {
            "name": "David Kim (Roll #103)",
            "roll": "0103",
            "answers": s3_answers,
            "is_master": False
        },
        "student_104": {
            "name": "Emma Watson (Roll #104)",
            "roll": "0104",
            "answers": s4_answers,
            "is_master": False
        }
    }
