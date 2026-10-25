import cv2
import numpy as np
import os

def draw_app_icon(size: int) -> np.ndarray:
    img = np.zeros((size, size, 4), dtype=np.uint8)
    
    # Rounded background with Indigo color #3525CD (in BGRA: 205, 37, 53, 255)
    radius = int(size * 0.22)
    cv2.rectangle(img, (0, 0), (size, size), (205, 37, 53, 255), -1)
    
    # Inner border / subtle accent
    cv2.circle(img, (size // 2, size // 2), int(size * 0.38), (255, 255, 255, 40), int(size * 0.04))
    
    # Draw Document / OMR Bubble graphic in center
    doc_w = int(size * 0.52)
    doc_h = int(size * 0.65)
    dx1 = (size - doc_w) // 2
    dy1 = (size - doc_h) // 2
    dx2 = dx1 + doc_w
    dy2 = dy1 + doc_h
    
    # White document card
    cv2.rectangle(img, (dx1, dy1), (dx2, dy2), (255, 255, 255, 255), -1)
    
    # Top folded corner or header banner
    cv2.rectangle(img, (dx1, dy1), (dx2, dy1 + int(doc_h * 0.18)), (79, 70, 229, 255), -1)
    
    # 4 rows of 3 OMR bubbles
    num_rows = 4
    num_cols = 3
    start_y = dy1 + int(doc_h * 0.28)
    row_gap = int(doc_h * 0.15)
    col_gap = int(doc_w * 0.26)
    bubble_r = max(2, int(size * 0.025))
    
    for r in range(num_rows):
        y = start_y + (r * row_gap)
        # Row index line
        cv2.line(img, (dx1 + int(doc_w * 0.1), y), (dx1 + int(doc_w * 0.2), y), (180, 180, 190, 255), max(1, int(size * 0.01)))
        
        for c in range(num_cols):
            x = dx1 + int(doc_w * 0.35) + (c * col_gap)
            # Fill one bubble green/dark per row to represent grading
            if (r == 0 and c == 0) or (r == 1 and c == 1) or (r == 2 and c == 0) or (r == 3 and c == 2):
                cv2.circle(img, (x, y), bubble_r, (74, 108, 0, 255), -1) # Green check
            else:
                cv2.circle(img, (x, y), bubble_r, (180, 180, 190, 255), max(1, int(size * 0.008)))
    
    # Small checkmark at bottom right of icon
    chk_x = int(size * 0.72)
    chk_y = int(size * 0.72)
    chk_r = int(size * 0.16)
    cv2.circle(img, (chk_x, chk_y), chk_r, (193, 245, 130, 255), -1)
    cv2.circle(img, (chk_x, chk_y), chk_r, (255, 255, 255, 255), max(1, int(size * 0.02)))
    cv2.putText(img, "OK", (chk_x - int(chk_r * 0.65), chk_y + int(chk_r * 0.4)),
                cv2.FONT_HERSHEY_DUPLEX, size * 0.0018, (0, 113, 78, 255), max(1, int(size * 0.008)))
    
    return img

def generate_icons():
    static_dir = os.path.join(os.path.dirname(__file__), "..", "static")
    os.makedirs(static_dir, exist_ok=True)
    
    icon192 = draw_app_icon(192)
    cv2.imwrite(os.path.join(static_dir, "icon-192.png"), icon192)
    
    icon512 = draw_app_icon(512)
    cv2.imwrite(os.path.join(static_dir, "icon-512.png"), icon512)
    print("Generated static/icon-192.png and static/icon-512.png")

if __name__ == "__main__":
    generate_icons()
