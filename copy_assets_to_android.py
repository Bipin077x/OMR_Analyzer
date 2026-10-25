import os
import shutil

def copy_assets():
    src_dir = os.path.join(os.path.dirname(__file__), "static")
    dst_dir = os.path.join(os.path.dirname(__file__), "android_app", "app", "src", "main", "assets", "www")
    
    os.makedirs(dst_dir, exist_ok=True)
    
    # Remove any existing APK files from www assets to prevent recursive bloat
    for item in os.listdir(dst_dir):
        if item.endswith(".apk"):
            os.remove(os.path.join(dst_dir, item))
    
    for item in os.listdir(src_dir):
        if item.endswith(".apk"):
            continue  # Do NOT bundle the APK binary inside itself!
        s = os.path.join(src_dir, item)
        d = os.path.join(dst_dir, item)
        if os.path.isfile(s):
            shutil.copy2(s, d)
            print(f"Copied {item} -> {d}")

if __name__ == "__main__":
    copy_assets()

