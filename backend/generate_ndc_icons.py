import os
import cv2
import numpy as np

def create_ndc_omr_icon(size: int) -> np.ndarray:
    """
    Creates a professional, crisp 'NDC - OMR' App Icon.
    Palette:
      - Deep Royal Blue: BGR (205, 58, 30) -> #1e3acd
      - Crimson Red:     BGR (38, 38, 220) -> #dc2626
      - Offwhite:        BGR (248, 250, 252) -> #f8fafc
    """
    img = np.full((size, size, 3), (248, 250, 252), dtype=np.uint8) # Offwhite canvas

    # Draw rounded background card / border
    pad = int(size * 0.04)
    r = int(size * 0.22)
    
    # Outer subtle shadow & border
    cv2.rectangle(img, (pad, pad), (size - pad, size - pad), (220, 224, 230), int(size * 0.02))
    
    # Top Crimson Red Header Accent Bar
    top_bar_h = int(size * 0.16)
    cv2.rectangle(img, (pad, pad), (size - pad, pad + top_bar_h), (38, 38, 220), -1)

    # Blue Lower Base Container
    mid_y = int(size * 0.52)
    cv2.rectangle(img, (pad, mid_y), (size - pad, size - pad), (205, 58, 30), -1)

    # Center White Sheet Motif
    sheet_w = int(size * 0.72)
    sheet_h = int(size * 0.62)
    sx1 = (size - sheet_w) // 2
    sy1 = int(size * 0.16)
    sx2 = sx1 + sheet_w
    sy2 = sy1 + sheet_h
    
    # Draw White Paper with shadow
    cv2.rectangle(img, (sx1 + 4, sy1 + 4), (sx2 + 4, sy2 + 4), (180, 185, 195), -1)
    cv2.rectangle(img, (sx1, sy1), (sx2, sy2), (255, 255, 255), -1)
    cv2.rectangle(img, (sx1, sy1), (sx2, sy2), (210, 215, 225), max(1, int(size * 0.015)))

    # Draw 4 small OMR Bubble dots on the left of the paper
    dot_x = sx1 + int(sheet_w * 0.2)
    for i, opt_color in enumerate([(38, 38, 220), (205, 58, 30), (38, 38, 220), (205, 58, 30)]):
        dot_y = sy1 + int(sheet_h * 0.25) + int(i * sheet_h * 0.18)
        cv2.circle(img, (dot_x, dot_y), max(2, int(size * 0.035)), opt_color, -1)
        # horizontal line next to dot
        cv2.line(img, (dot_x + int(size * 0.06), dot_y), (sx2 - int(sheet_w * 0.15), dot_y), (200, 205, 215), max(1, int(size * 0.02)))

    # Main Text Overlay: "NDC" in Crimson Red
    scale_ndc = size / 260.0
    thick_ndc = max(2, int(size * 0.032))
    text_ndc = "NDC"
    (tw1, th1), _ = cv2.getTextSize(text_ndc, cv2.FONT_HERSHEY_DUPLEX, scale_ndc, thick_ndc)
    cv2.putText(img, text_ndc, ((size - tw1) // 2, int(size * 0.38)), cv2.FONT_HERSHEY_DUPLEX, scale_ndc, (38, 38, 220), thick_ndc, cv2.LINE_AA)

    # Main Text Overlay: "OMR" in Royal Blue
    scale_omr = size / 220.0
    thick_omr = max(2, int(size * 0.038))
    text_omr = "OMR"
    (tw2, th2), _ = cv2.getTextSize(text_omr, cv2.FONT_HERSHEY_DUPLEX, scale_omr, thick_omr)
    cv2.putText(img, text_omr, ((size - tw2) // 2, int(size * 0.62)), cv2.FONT_HERSHEY_DUPLEX, scale_omr, (205, 58, 30), thick_omr, cv2.LINE_AA)

    # Bottom Pill Badge: "MANAGER" in Crisp White text on Blue
    scale_sub = size / 520.0
    thick_sub = max(1, int(size * 0.02))
    text_sub = "MANAGER"
    (tw3, th3), _ = cv2.getTextSize(text_sub, cv2.FONT_HERSHEY_DUPLEX, scale_sub, thick_sub)
    
    pill_w = tw3 + int(size * 0.12)
    pill_h = th3 + int(size * 0.06)
    px1 = (size - pill_w) // 2
    py1 = int(size * 0.78)
    cv2.rectangle(img, (px1, py1), (px1 + pill_w, py1 + pill_h), (255, 255, 255), -1)
    cv2.rectangle(img, (px1, py1), (px1 + pill_w, py1 + pill_h), (38, 38, 220), max(1, int(size * 0.015)))
    cv2.putText(img, text_sub, ((size - tw3) // 2, py1 + th3 + int(size * 0.02)), cv2.FONT_HERSHEY_DUPLEX, scale_sub, (205, 58, 30), thick_sub, cv2.LINE_AA)

    return img

def main():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    static_dir = os.path.join(base_dir, "static")
    res_dir = os.path.join(base_dir, "android_app", "app", "src", "main", "res")

    # Generate PWA Web Icons
    icon_192 = create_ndc_omr_icon(192)
    icon_512 = create_ndc_omr_icon(512)
    icon_64 = create_ndc_omr_icon(64)

    cv2.imwrite(os.path.join(static_dir, "icon-192.png"), icon_192)
    cv2.imwrite(os.path.join(static_dir, "icon-512.png"), icon_512)
    cv2.imwrite(os.path.join(static_dir, "favicon.png"), icon_64)
    print("Generated static/icon-192.png and static/icon-512.png")

    # Generate Android Launcher Mipmaps
    mipmap_sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }

    for folder, sz in mipmap_sizes.items():
        fpath = os.path.join(res_dir, folder)
        os.makedirs(fpath, exist_ok=True)
        icon = create_ndc_omr_icon(sz)
        
        cv2.imwrite(os.path.join(fpath, "ic_launcher.png"), icon)
        cv2.imwrite(os.path.join(fpath, "ic_launcher_round.png"), icon)
        print(f"Generated {folder} icon ({sz}x{sz})")

if __name__ == "__main__":
    main()
