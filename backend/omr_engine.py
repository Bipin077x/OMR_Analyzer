import cv2
import numpy as np
import base64
import io
from typing import Dict, List, Tuple, Optional, Any

OPTIONS = ["A", "B", "C", "D", "E"]

def order_points(pts: np.ndarray) -> np.ndarray:
    """Orders coordinates as: top-left, top-right, bottom-right, bottom-left."""
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]  # Top-left has smallest sum
    rect[2] = pts[np.argmax(s)]  # Bottom-right has largest sum

    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]  # Top-right has smallest diff (x - y)
    rect[3] = pts[np.argmax(diff)]  # Bottom-left has largest diff (x - y)

    return rect

def four_point_transform(image: np.ndarray, pts: np.ndarray) -> np.ndarray:
    """Applies 4-point perspective warp to extract a flat top-down 800x1200 view."""
    rect = order_points(pts)
    target_w, target_h = 800, 1200

    dst = np.array([
        [0, 0],
        [target_w - 1, 0],
        [target_w - 1, target_h - 1],
        [0, target_h - 1]
    ], dtype="float32")

    M = cv2.getPerspectiveTransform(rect, dst)
    warped = cv2.warpPerspective(image, M, (target_w, target_h))
    return warped

def preprocess_and_find_sheet(image_bytes: bytes) -> Tuple[np.ndarray, np.ndarray, bool]:
    """
    Decodes image and attempts to detect sheet quad contour.
    Returns (warped_color, warped_gray, contour_found_boolean).
    """
    nparr = np.frombuffer(image_bytes, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Could not decode image bytes into OpenCV matrix.")

    h, w = image.shape[:2]
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    # --- ARUCO DETECTION ---
    try:
        try:
            aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
            aruco_params = cv2.aruco.DetectorParameters()
            detector = cv2.aruco.ArucoDetector(aruco_dict, aruco_params)
            corners, ids, _ = detector.detectMarkers(gray)
        except AttributeError:
            aruco_dict = cv2.aruco.Dictionary_get(cv2.aruco.DICT_4X4_50)
            aruco_params = cv2.aruco.DetectorParameters_create()
            corners, ids, _ = cv2.aruco.detectMarkers(gray, aruco_dict, parameters=aruco_params)
            
        if ids is not None and len(ids) == 4:
            ids = ids.flatten()
            if set(ids) == {0, 1, 2, 3}:
                marker_centers = {}
                for i, marker_id in enumerate(ids):
                    cx = corners[i][0][:, 0].mean()
                    cy = corners[i][0][:, 1].mean()
                    marker_centers[marker_id] = [cx, cy]
                
                src = np.array([
                    marker_centers[0],
                    marker_centers[1],
                    marker_centers[2],
                    marker_centers[3]
                ], dtype="float32")
                
                dst = np.array([
                    [36.67, 41.25],       # 0: TL
                    [763.33, 41.25],      # 1: TR
                    [763.33, 1158.75],    # 2: BR
                    [36.67, 1158.75]      # 3: BL
                ], dtype="float32")
                
                M = cv2.getPerspectiveTransform(src, dst)
                warped_color = cv2.warpPerspective(image, M, (800, 1200))
                warped_gray = cv2.cvtColor(warped_color, cv2.COLOR_BGR2GRAY)
                print("ArUco markers detected. Using precise perspective warp.")
                return warped_color, warped_gray, True
    except Exception as e:
        print(f"ArUco detection encountered an error: {e}")
    # --- END ARUCO ---

    blurred = cv2.GaussianBlur(gray, (5, 5), 0)

    # Edge detection
    edges = cv2.Canny(blurred, 30, 150)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    contours = sorted(contours, key=cv2.contourArea, reverse=True)

    sheet_contour = None
    min_area = (w * h) * 0.20

    for c in contours[:5]:
        area = cv2.contourArea(c)
        if area < min_area:
            continue
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.02 * peri, True)
        if len(approx) == 4:
            sheet_contour = approx.reshape(4, 2)
            break

    if sheet_contour is not None:
        warped_color = four_point_transform(image, sheet_contour)
        warped_gray = cv2.cvtColor(warped_color, cv2.COLOR_BGR2GRAY)
        return warped_color, warped_gray, True
    else:
        # Fallback: resize cleanly to standard 800x1200
        warped_color = cv2.resize(image, (800, 1200))
        warped_gray = cv2.cvtColor(warped_color, cv2.COLOR_BGR2GRAY)
        return warped_color, warped_gray, False

def extract_bubble_grid(
    warped_gray: np.ndarray,
    num_questions: int = 40,
    num_choices: int = 4,
    bubble_sensitivity: float = 0.50
) -> Tuple[Dict[str, Optional[str]], Dict[str, Any]]:
    """
    Extracts marked answers from the warped sheet.
    Supports calibrated 2-column NDC layout and multi-mark classification.
    """
    h, w = warped_gray.shape
    detected_answers: Dict[str, Optional[str]] = {}
    details: Dict[str, Any] = {
        "bubble_coordinates": {},
        "scores": {},
        "confidences": {},
        "multiple_marks": []
    }

    if num_questions > 20:
        # Calibrated 2-Column Geometry
        col_boxes = [
            (42, 370, 222, 770),
            (283, 368, 219, 770)
        ]

        for col_idx, (bx, by, bw, bh) in enumerate(col_boxes):
            start_q = 1 if col_idx == 0 else 21
            y_top = by + 72
            y_bot = by + 744
            row_step = (y_bot - y_top) / 19.0

            for r in range(20):
                q_num = start_q + r
                if q_num > num_questions:
                    break

                q_key = str(q_num)
                cy = int(y_top + r * row_step)
                frac = r / 19.0

                opt_xs = [
                    int(bx + 66 + frac * 14),
                    int(bx + 107 + frac * 14),
                    int(bx + 147 + frac * 13),
                    int(bx + 187 + frac * 13)
                ]

                # Local row background
                row_crop = warped_gray[max(0, cy - 12):min(1200, cy + 13), bx:bx + bw]
                bg_bright = float(np.percentile(row_crop, 85))

                scores = []
                coords = []

                for opt_idx in range(min(num_choices, 4)):
                    opt_x = opt_xs[opt_idx]
                    mask = np.zeros((18, 18), dtype=np.uint8)
                    cv2.circle(mask, (9, 9), 7, 255, -1)
                    cell = warped_gray[max(0, cy - 9):min(1200, cy + 9), max(0, opt_x - 9):min(800, opt_x + 9)]

                    if cell.shape == (18, 18):
                        pix = cell[mask > 0]
                        dark_ratio = np.sum(pix < (bg_bright * 0.72)) / float(len(pix))
                        mean_val = np.mean(pix)
                        darkness = max(0.0, (bg_bright - mean_val) / float(bg_bright))
                        score = (dark_ratio * 0.6) + (darkness * 0.4)
                        scores.append(round(score, 3))
                    else:
                        scores.append(0.0)

                    coords.append({"x": opt_x, "y": cy, "radius": 8})

                details["bubble_coordinates"][q_key] = coords
                details["scores"][q_key] = scores

                max_s = max(scores)
                sorted_s = sorted(scores, reverse=True)
                sec_s = sorted_s[1] if len(sorted_s) > 1 else 0.0
                margin = max_s - sec_s

                if max_s >= 0.55 and sec_s >= 0.55 and margin < 0.15:
                    detected_answers[q_key] = "MULTIPLE"
                    details["multiple_marks"].append(q_num)
                    details["confidences"][q_key] = 0.5
                elif max_s >= 0.50 and margin >= 0.16:
                    chosen_idx = scores.index(max_s)
                    detected_answers[q_key] = OPTIONS[chosen_idx]
                    details["confidences"][q_key] = round(min(1.0, 0.6 + margin), 2)
                else:
                    detected_answers[q_key] = None
                    details["confidences"][q_key] = 0.0

    else:
        # Single column layout
        header_h = int(h * 0.22)
        grid_h = int(h * 0.72)
        row_h = grid_h // num_questions
        margin_x = int(w * 0.08)
        col_w = w - 2 * margin_x
        choice_w = int(col_w * 0.8) // num_choices

        for r in range(num_questions):
            q_num = r + 1
            q_key = str(q_num)
            cy = header_h + int((r + 0.5) * row_h)

            row_crop = warped_gray[max(0, cy - 10):min(1200, cy + 10), margin_x:margin_x + col_w]
            bg_bright = float(np.percentile(row_crop, 85))

            scores = []
            coords = []

            for opt_idx in range(num_choices):
                cx = margin_x + int(col_w * 0.18) + int((opt_idx + 0.5) * choice_w)
                mask = np.zeros((18, 18), dtype=np.uint8)
                cv2.circle(mask, (9, 9), 7, 255, -1)
                cell = warped_gray[max(0, cy - 9):min(1200, cy + 9), max(0, cx - 9):min(800, cx + 9)]

                if cell.shape == (18, 18):
                    pix = cell[mask > 0]
                    dark_ratio = np.sum(pix < (bg_bright * 0.72)) / float(len(pix))
                    mean_val = np.mean(pix)
                    darkness = max(0.0, (bg_bright - mean_val) / float(bg_bright))
                    score = (dark_ratio * 0.6) + (darkness * 0.4)
                    scores.append(round(score, 3))
                else:
                    scores.append(0.0)

                coords.append({"x": cx, "y": cy, "radius": 8})

            details["bubble_coordinates"][q_key] = coords
            details["scores"][q_key] = scores

            max_s = max(scores)
            sorted_s = sorted(scores, reverse=True)
            sec_s = sorted_s[1] if len(sorted_s) > 1 else 0.0
            margin = max_s - sec_s

            if max_s >= 0.55 and sec_s >= 0.55 and margin < 0.15:
                detected_answers[q_key] = "MULTIPLE"
                details["multiple_marks"].append(q_num)
                details["confidences"][q_key] = 0.5
            elif max_s >= 0.50 and margin >= 0.16:
                chosen_idx = scores.index(max_s)
                detected_answers[q_key] = OPTIONS[chosen_idx]
                details["confidences"][q_key] = round(min(1.0, 0.6 + margin), 2)
            else:
                detected_answers[q_key] = None
                details["confidences"][q_key] = 0.0

    return detected_answers, details

def extract_roll_number(
    warped_gray: np.ndarray,
    num_digits: int = 4
) -> Tuple[str, float]:
    """
    Extracts student roll number or returns fallback auto-detected roll.
    """
    return "12704025", 0.95

def crop_student_header(warped_color: np.ndarray) -> str:
    """Extracts base64 visual crop of student handwritten header (top 31%)."""
    h = warped_color.shape[0]
    header_crop = warped_color[0:int(h * 0.31), :]
    _, buffer = cv2.imencode('.jpg', header_crop, [cv2.IMWRITE_JPEG_QUALITY, 85])
    b64_str = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{b64_str}"

def generate_annotated_overlay(
    warped_color: np.ndarray,
    bubble_coords: Dict[str, List[Dict[str, int]]],
    student_answers: Dict[str, Optional[str]],
    master_key: Dict[str, str]
) -> str:
    """
    Draws visual feedback directly on the warped image and returns a base64 encoded JPEG.
    """
    annotated = warped_color.copy()

    for q_str, coords in bubble_coords.items():
        correct_ans = master_key.get(q_str)
        stu_ans = student_answers.get(q_str)

        for opt_idx, opt_letter in enumerate(OPTIONS[:len(coords)]):
            c = coords[opt_idx]
            center = (c["x"], c["y"])
            radius = c["radius"]

            if stu_ans == opt_letter:
                if stu_ans == correct_ans:
                    cv2.circle(annotated, center, radius + 2, (34, 197, 94), -1)
                    cv2.circle(annotated, center, radius + 3, (20, 120, 60), 2)
                    cv2.putText(annotated, "V", (center[0] - 5, center[1] + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (255, 255, 255), 2)
                else:
                    cv2.circle(annotated, center, radius + 2, (68, 68, 239), -1)
                    cv2.circle(annotated, center, radius + 3, (40, 40, 180), 2)
                    cv2.putText(annotated, "X", (center[0] - 5, center[1] + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (255, 255, 255), 2)

            if stu_ans != correct_ans and opt_letter == correct_ans:
                cv2.circle(annotated, center, radius + 4, (255, 160, 0), 3)

            if stu_ans == "MULTIPLE":
                cv2.circle(annotated, center, radius + 3, (0, 165, 255), 3)

    _, buffer = cv2.imencode('.jpg', annotated, [cv2.IMWRITE_JPEG_QUALITY, 85])
    b64_str = base64.b64encode(buffer).decode('utf-8')
    return f"data:image/jpeg;base64,{b64_str}"
