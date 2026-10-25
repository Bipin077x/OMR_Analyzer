# OMR QuickGrader - Academic Precision CV 2.0 Engine

A modern, high-precision OMR (Optical Mark Recognition) grading and assessment system for educators and teachers. Built with OpenCV, FastAPI, and the "Academic Precision" responsive design system.

---

## 🚀 Quick Start

### 1. Launch the Application
Simply run:
```bash
python main.py
```
This starts the backend server on `http://127.0.0.1:8000` and automatically opens the user interface in your web browser.

---

## 🌟 Key Features

1. **Computer Vision OMR Pipeline (`backend/omr_engine.py`)**:
   - **4-Point Perspective Warp**: Automatically rectifies tilted, angled, or handheld camera photos into a standardized flat grid.
   - **Shadow & Light Adaptive Thresholding**: Robust bubble recognition even under uneven ambient lighting and mobile camera flash.
   - **Multi-Mark & Blank Recognition**: Accurately flags unreadable or double-bubbled answers.
   - **Visual Grading Overlay**: Generates an annotated sheet with green circles on correct answers, red circles on wrong answers, and cyan rings on missed key targets.

2. **Full Transactional Workflow (`static/index.html`, `static/app.js`)**:
   - **Step 1: Session Setup**: Configure exam title, question count (10, 20, 25, 50, 100), choices (4 or 5: A-D/E), positive marks, and negative marking (-0.25 to -1.0).
   - **Step 2: Master Key Definition**: Scan a master sheet with the camera, upload a photo, or click bubbles interactively in the grid editor.
   - **Step 3: Fast Student Scanner**: Single capture or **Continuous Auto-Scan Mode** (with audio chime) + bulk photo upload.
   - **Step 4: Batch Completion & Deep Analytics**: Class average, pass rate, item analysis/hardest questions heatmap, searchable student leaderboard.

3. **Printable Sheet Generator (`/api/generate-omr-sheet`)**:
   - Built-in generator to preview and print perfectly aligned OMR sheets with fiducial corner markers directly from your browser.

4. **Multi-Tab Formatted Excel (`.xlsx`) and CSV Export**:
   - Tab 1: Batch Summary & KPI statistics.
   - Tab 2: Ranked Student Roster with status (Pass/Fail) and mistake breakdown.
   - Tab 3: Item Analysis with question-by-question difficulty and option distribution.

5. **1-Click Interactive Demo**:
   - Hit **"1-Click Demo"** in the top bar to immediately evaluate a pre-packaged exam with 4 student sheets and view the analytics dashboard in 1 second.

---

## 🧪 Testing

Run the automated test suites:
```bash
python tests/test_omr.py
python tests/test_api_endpoints.py
```
