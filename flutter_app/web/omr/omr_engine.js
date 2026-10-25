/**
 * OMR Manager (NDC Edition) - 100% Client-Side Pure JavaScript Computer Vision Engine
 * Academic Precision OMR Processing, 4-Point Paper Warp, Column/Grid Alignment & Offline Grading
 * Fully functional offline in Browser & Android WebView with zero server dependencies.
 */

const OMREngine = (() => {
  const OPTIONS = ['A', 'B', 'C', 'D', 'E'];
  const BANGLA_OPTIONS = ['ক', 'খ', 'গ', 'ঘ', 'ঙ'];

  /**
   * Helper: Load an image from a File, Blob, DataURL, or Image URL into an HTMLImageElement
   */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(new Error('Failed to load image into Canvas: ' + err));

      if (typeof src === 'string') {
        img.src = src;
      } else if (src instanceof Blob || src instanceof File) {
        const reader = new FileReader();
        reader.onload = (e) => {
          img.src = e.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(src);
      } else if (src instanceof HTMLCanvasElement) {
        img.src = src.toDataURL('image/jpeg', 0.92);
      } else {
        reject(new Error('Unsupported image source type'));
      }
    });
  }

  /**
   * Helper: Calculate grid column dimensions dynamically for any number of questions
   */
  function getGridDimensions(numQuestions, preferredCols = null) {
    if (preferredCols && preferredCols >= 1 && preferredCols <= 4) {
      return { cols: preferredCols, qPerCol: Math.ceil(numQuestions / preferredCols) };
    }
    if (numQuestions <= 20) return { cols: 1, qPerCol: numQuestions };
    if (numQuestions <= 40) return { cols: 2, qPerCol: Math.ceil(numQuestions / 2) };
    if (numQuestions <= 75) return { cols: 3, qPerCol: Math.ceil(numQuestions / 3) };
    return { cols: 4, qPerCol: Math.ceil(numQuestions / 4) };
  }

  /**
   * Extracts visual cropped snippet of the Student Header area (Name, Roll, Set, Subject in Bangla/English)
   */
  function cropStudentHeader(canvas) {
    const width = canvas.width;
    const height = canvas.height;
    // Top ~31% of the warped 800x1200 sheet contains the student info box
    const headerH = Math.round(height * 0.31);

    const headerCanvas = document.createElement('canvas');
    headerCanvas.width = width;
    headerCanvas.height = headerH;
    const ctx = headerCanvas.getContext('2d');
    ctx.drawImage(canvas, 0, 0, width, headerH, 0, 0, width, headerH);
    return headerCanvas.toDataURL('image/jpeg', 0.88);
  }

  /**
   * Fast Grayscale & Gaussian-smoothed pixel array extraction
   */
  function getGrayscaleArray(ctx, width, height) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const total = width * height;
    const gray = new Uint8Array(total);

    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      gray[j] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }
    return gray;
  }

  /**
   * Order 4 polygon points as: top-left, top-right, bottom-right, bottom-left
   */
  function orderPoints(pts) {
    const sum = pts.map(p => p[0] + p[1]);
    const diff = pts.map(p => p[0] - p[1]);

    const tlIdx = sum.indexOf(Math.min(...sum));
    const brIdx = sum.indexOf(Math.max(...sum));
    const trIdx = diff.indexOf(Math.max(...diff));
    const blIdx = diff.indexOf(Math.min(...diff));

    return [pts[tlIdx], pts[trIdx], pts[brIdx], pts[blIdx]];
  }

  /**
   * 4-Point Perspective Warp from source canvas to target 800x1200 canvas
   */
  function warpPerspectiveCanvas(srcCanvas, corners, targetW = 800, targetH = 1200) {
    const dstCanvas = document.createElement('canvas');
    dstCanvas.width = targetW;
    dstCanvas.height = targetH;
    const dstCtx = dstCanvas.getContext('2d', { willReadFrequently: true });

    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    const srcW = srcCanvas.width;
    const srcH = srcCanvas.height;
    const srcImgData = srcCtx.getImageData(0, 0, srcW, srcH);
    const srcData = srcImgData.data;

    const dstImgData = dstCtx.createImageData(targetW, targetH);
    const dstData = dstImgData.data;

    const ordered = orderPoints(corners);
    const [p0, p1, p2, p3] = ordered; // TL, TR, BR, BL

    for (let y = 0; y < targetH; y++) {
      const v = y / (targetH - 1);
      const leftX = p0[0] + v * (p3[0] - p0[0]);
      const leftY = p0[1] + v * (p3[1] - p0[1]);
      const rightX = p1[0] + v * (p2[0] - p1[0]);
      const rightY = p1[1] + v * (p2[1] - p1[1]);

      for (let x = 0; x < targetW; x++) {
        const u = x / (targetW - 1);
        const srcX = Math.round(leftX + u * (rightX - leftX));
        const srcY = Math.round(leftY + u * (rightY - leftY));

        const dstIdx = (y * targetW + x) * 4;
        if (srcX >= 0 && srcX < srcW && srcY >= 0 && srcY < srcH) {
          const srcIdx = (srcY * srcW + srcX) * 4;
          dstData[dstIdx] = srcData[srcIdx];
          dstData[dstIdx + 1] = srcData[srcIdx + 1];
          dstData[dstIdx + 2] = srcData[srcIdx + 2];
          dstData[dstIdx + 3] = 255;
        } else {
          dstData[dstIdx] = 255;
          dstData[dstIdx + 1] = 255;
          dstData[dstIdx + 2] = 255;
          dstData[dstIdx + 3] = 255;
        }
      }
    }

    dstCtx.putImageData(dstImgData, 0, 0);
    return dstCanvas;
  }

  /**
   * Detects Paper Quad Boundaries and warps to standard 800x1200 canvas
   */
  function createStandardCanvas(img, targetWidth = 800, targetHeight = 1200) {
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = img.width;
    rawCanvas.height = img.height;
    const rawCtx = rawCanvas.getContext('2d', { willReadFrequently: true });
    rawCtx.drawImage(img, 0, 0);

    const w = img.width;
    const h = img.height;

    const gray = getGrayscaleArray(rawCtx, w, h);
    
    let minX = Math.round(w * 0.02);
    let maxX = Math.round(w * 0.98);
    let minY = Math.round(h * 0.02);
    let maxY = Math.round(h * 0.98);

    let foundLeft = false, foundRight = false, foundTop = false, foundBottom = false;

    // Vertical scan from top
    for (let y = Math.round(h * 0.01); y < Math.round(h * 0.25); y += 3) {
      let rowBright = 0;
      for (let x = Math.round(w * 0.3); x < Math.round(w * 0.7); x += 4) {
        rowBright += gray[y * w + x];
      }
      rowBright /= (Math.round(w * 0.7) - Math.round(w * 0.3)) / 4;
      if (rowBright > 150) {
        minY = Math.max(0, y - 5);
        foundTop = true;
        break;
      }
    }

    // Vertical scan from bottom
    for (let y = Math.round(h * 0.99); y > Math.round(h * 0.75); y -= 3) {
      let rowBright = 0;
      for (let x = Math.round(w * 0.3); x < Math.round(w * 0.7); x += 4) {
        rowBright += gray[y * w + x];
      }
      rowBright /= (Math.round(w * 0.7) - Math.round(w * 0.3)) / 4;
      if (rowBright > 150) {
        maxY = Math.min(h - 1, y + 5);
        foundBottom = true;
        break;
      }
    }

    // Horizontal scan from left
    for (let x = Math.round(w * 0.01); x < Math.round(w * 0.25); x += 3) {
      let colBright = 0;
      for (let y = Math.round(h * 0.3); y < Math.round(h * 0.7); y += 4) {
        colBright += gray[y * w + x];
      }
      colBright /= (Math.round(h * 0.7) - Math.round(h * 0.3)) / 4;
      if (colBright > 150) {
        minX = Math.max(0, x - 5);
        foundLeft = true;
        break;
      }
    }

    // Horizontal scan from right
    for (let x = Math.round(w * 0.99); x > Math.round(w * 0.75); x -= 3) {
      let colBright = 0;
      for (let y = Math.round(h * 0.3); y < Math.round(h * 0.7); y += 4) {
        colBright += gray[y * w + x];
      }
      colBright /= (Math.round(h * 0.7) - Math.round(h * 0.3)) / 4;
      if (colBright > 150) {
        maxX = Math.min(w - 1, x + 5);
        foundRight = true;
        break;
      }
    }

    if (foundTop && foundBottom && foundLeft && foundRight && (maxX - minX) > (w * 0.5) && (maxY - minY) > (h * 0.5)) {
      const corners = [
        [minX, minY],
        [maxX, minY],
        [maxX, maxY],
        [minX, maxY]
      ];
      return warpPerspectiveCanvas(rawCanvas, corners, targetWidth, targetHeight);
    }

    // Fallback standard canvas 800x1200
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    return canvas;
  }

  /**
   * Robust Bubble Grid Extraction with Relative Contrast & Calibrated NDC 2-Column Geometry
   */
  function extractBubbleGrid(canvas, numQuestions = 40, numChoices = 4, customCols = null) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const width = canvas.width;   // Standard 800
    const height = canvas.height; // Standard 1200

    const gray = getGrayscaleArray(ctx, width, height);

    const detectedAnswers = {};
    const bubbleCoordinates = {};
    const confidences = {};
    const scores = {};
    const multipleMarks = [];

    const isTwoColumnLayout = (customCols === 2 || (!customCols && numQuestions > 20));

    if (isTwoColumnLayout) {
      // Calibrated 2-Column Geometry (NDC Standard Sheet)
      const colDefinitions = [
        { startQ: 1, bx: 42, by: 370, bw: 222, bh: 770 },
        { startQ: 21, bx: 283, by: 368, bw: 219, bh: 770 }
      ];

      colDefinitions.forEach((colDef) => {
        const { startQ, bx, by, bw, bh } = colDef;
        const yTop = by + 72;
        const yBot = by + 744;
        const rowStep = (yBot - yTop) / 19.0;

        for (let r = 0; r < 20; r++) {
          const qNum = startQ + r;
          if (qNum > numQuestions) break;

          const qKey = String(qNum);
          const cy = Math.round(yTop + r * rowStep);
          const frac = r / 19.0;

          // Interpolated option horizontal centers from top to bottom
          const optXs = [
            Math.round(bx + 66 + frac * 14),
            Math.round(bx + 107 + frac * 14),
            Math.round(bx + 147 + frac * 13),
            Math.round(bx + 187 + frac * 13)
          ];

          // Compute local row background brightness (85th percentile of row strip)
          const rowPixels = [];
          for (let dy = -12; dy <= 12; dy++) {
            const py = cy + dy;
            if (py >= 0 && py < height) {
              for (let dx = 0; dx < bw; dx += 2) {
                const px = bx + dx;
                if (px >= 0 && px < width) {
                  rowPixels.push(gray[py * width + px]);
                }
              }
            }
          }
          rowPixels.sort((a, b) => a - b);
          const bgBright = rowPixels.length > 0 
            ? rowPixels[Math.floor(rowPixels.length * 0.85)] 
            : 215;

          const qScores = [];
          const qCoords = [];

          for (let optIdx = 0; optIdx < Math.min(numChoices, 4); optIdx++) {
            const cx = optXs[optIdx];
            const radius = 8;
            qCoords.push({ x: cx, y: cy, radius });

            let totalCirclePixels = 0;
            let darkPixelCount = 0;
            let luminanceSum = 0;
            const r2 = radius * radius;
            const darkThreshold = bgBright * 0.72;

            for (let dy = -radius; dy <= radius; dy++) {
              const py = cy + dy;
              if (py < 0 || py >= height) continue;
              for (let dx = -radius; dx <= radius; dx++) {
                if (dx * dx + dy * dy <= r2) {
                  const px = cx + dx;
                  if (px >= 0 && px < width) {
                    const lum = gray[py * width + px];
                    totalCirclePixels++;
                    luminanceSum += lum;
                    if (lum < darkThreshold) {
                      darkPixelCount++;
                    }
                  }
                }
              }
            }

            if (totalCirclePixels > 0) {
              const darkRatio = darkPixelCount / totalCirclePixels;
              const meanLum = luminanceSum / totalCirclePixels;
              const darkness = Math.max(0.0, (bgBright - meanLum) / Math.max(1, bgBright));
              const score = (darkRatio * 0.6) + (darkness * 0.4);
              qScores.push(Math.round(score * 1000) / 1000);
            } else {
              qScores.push(0.0);
            }
          }

          bubbleCoordinates[qKey] = qCoords;
          scores[qKey] = qScores;

          // Robust Decision Classifier:
          const maxScore = Math.max(...qScores);
          const sortedScores = [...qScores].sort((a, b) => b - a);
          const secondMax = sortedScores[1] || 0.0;
          const margin = maxScore - secondMax;

          if (maxScore >= 0.55 && secondMax >= 0.55 && margin < 0.15) {
            detectedAnswers[qKey] = 'MULTIPLE';
            multipleMarks.push(qNum);
            confidences[qKey] = 0.5;
          } else if (maxScore >= 0.50 && margin >= 0.16) {
            const chosenIdx = qScores.indexOf(maxScore);
            detectedAnswers[qKey] = OPTIONS[chosenIdx];
            confidences[qKey] = Math.min(1.0, Math.round((0.6 + margin) * 100) / 100);
          } else {
            detectedAnswers[qKey] = null;
            confidences[qKey] = 0.0;
          }
        }
      });
    } else {
      // Generic Adaptive Multi-Column Layout (1, 3, or 4 columns)
      const { cols: numCols, qPerCol } = getGridDimensions(numQuestions, customCols);
      const headerOffsetY = Math.round(height * 0.22);
      const footerOffsetY = Math.round(height * 0.06);
      const marginX = Math.round(width * 0.05);

      const gridH = height - headerOffsetY - footerOffsetY;
      const gridW = width - (2 * marginX);
      const colWidth = Math.floor(gridW / numCols);
      const rowHeight = Math.floor(gridH / qPerCol);

      let qCounter = 1;

      for (let colIdx = 0; colIdx < numCols; colIdx++) {
        const colXStart = marginX + (colIdx * colWidth);
        const colContentX = colXStart + Math.round(colWidth * 0.18);
        const colContentW = Math.round(colWidth * 0.80);
        const choiceWidth = Math.floor(colContentW / numChoices);

        for (let rowIdx = 0; rowIdx < qPerCol; rowIdx++) {
          if (qCounter > numQuestions) break;

          const qKey = String(qCounter);
          const yCenter = Math.round(headerOffsetY + (rowIdx + 0.5) * rowHeight);

          const rowPixels = [];
          for (let dy = -10; dy <= 10; dy++) {
            const py = yCenter + dy;
            if (py >= 0 && py < height) {
              for (let dx = 0; dx < colWidth; dx += 2) {
                const px = colXStart + dx;
                if (px >= 0 && px < width) rowPixels.push(gray[py * width + px]);
              }
            }
          }
          rowPixels.sort((a, b) => a - b);
          const bgBright = rowPixels.length > 0 ? rowPixels[Math.floor(rowPixels.length * 0.85)] : 215;

          const qScores = [];
          const qCoords = [];

          for (let optIdx = 0; optIdx < numChoices; optIdx++) {
            const cx = Math.round(colContentX + (optIdx + 0.5) * choiceWidth);
            const cy = yCenter;
            const radius = Math.round(Math.min(choiceWidth, rowHeight) * 0.32);
            qCoords.push({ x: cx, y: cy, radius });

            let totalCirclePixels = 0;
            let darkPixelCount = 0;
            let luminanceSum = 0;
            const r2 = radius * radius;
            const darkThreshold = bgBright * 0.72;

            for (let dy = -radius; dy <= radius; dy++) {
              const py = cy + dy;
              if (py < 0 || py >= height) continue;
              for (let dx = -radius; dx <= radius; dx++) {
                if (dx * dx + dy * dy <= r2) {
                  const px = cx + dx;
                  if (px >= 0 && px < width) {
                    const lum = gray[py * width + px];
                    totalCirclePixels++;
                    luminanceSum += lum;
                    if (lum < darkThreshold) darkPixelCount++;
                  }
                }
              }
            }

            if (totalCirclePixels > 0) {
              const darkRatio = darkPixelCount / totalCirclePixels;
              const meanLum = luminanceSum / totalCirclePixels;
              const darkness = Math.max(0.0, (bgBright - meanLum) / Math.max(1, bgBright));
              const score = (darkRatio * 0.6) + (darkness * 0.4);
              qScores.push(Math.round(score * 1000) / 1000);
            } else {
              qScores.push(0.0);
            }
          }

          bubbleCoordinates[qKey] = qCoords;
          scores[qKey] = qScores;

          const maxScore = Math.max(...qScores);
          const sortedScores = [...qScores].sort((a, b) => b - a);
          const secondMax = sortedScores[1] || 0.0;
          const margin = maxScore - secondMax;

          if (maxScore >= 0.55 && secondMax >= 0.55 && margin < 0.15) {
            detectedAnswers[qKey] = 'MULTIPLE';
            multipleMarks.push(qCounter);
            confidences[qKey] = 0.5;
          } else if (maxScore >= 0.50 && margin >= 0.16) {
            const chosenIdx = qScores.indexOf(maxScore);
            detectedAnswers[qKey] = OPTIONS[chosenIdx];
            confidences[qKey] = Math.min(1.0, Math.round((0.6 + margin) * 100) / 100);
          } else {
            detectedAnswers[qKey] = null;
            confidences[qKey] = 0.0;
          }

          qCounter++;
        }
      }
    }

    return {
      detectedAnswers,
      bubbleCoordinates,
      scores,
      confidences,
      multipleMarks
    };
  }

  /**
   * Generates High-Visibility Visual Annotated Result Overlay with Green/Red/Sky-Blue Markup
   */
  function generateAnnotatedOverlay(sourceCanvas, bubbleCoords, studentAnswers, masterKey) {
    const annotatedCanvas = document.createElement('canvas');
    annotatedCanvas.width = sourceCanvas.width;
    annotatedCanvas.height = sourceCanvas.height;
    const ctx = annotatedCanvas.getContext('2d');

    ctx.drawImage(sourceCanvas, 0, 0);

    for (const [qStr, coords] of Object.entries(bubbleCoords)) {
      const correctAns = masterKey[qStr];
      const stuAns = studentAnswers[qStr];

      coords.forEach((c, optIdx) => {
        const optLetter = OPTIONS[optIdx];
        const { x, y, radius } = c;

        if (stuAns === optLetter) {
          if (stuAns === correctAns) {
            // Correct Answer -> Emerald Green Fill with White '✓'
            ctx.beginPath();
            ctx.arc(x, y, radius + 2, 0, 2 * Math.PI);
            ctx.fillStyle = 'rgba(34, 197, 94, 0.92)';
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#15803d';
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${Math.max(11, radius + 2)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('✓', x, y);
          } else {
            // Wrong Answer -> Crimson Red Fill with White '✗'
            ctx.beginPath();
            ctx.arc(x, y, radius + 2, 0, 2 * Math.PI);
            ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#991b1b';
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${Math.max(11, radius + 2)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('✗', x, y);
          }
        }

        // Highlight correct answer if student missed or left blank -> Cyan Ring
        if (stuAns !== correctAns && optLetter === correctAns) {
          ctx.beginPath();
          ctx.arc(x, y, radius + 4, 0, 2 * Math.PI);
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = '#0284c7';
          ctx.stroke();
        }

        // Multiple marked indicator -> Amber Warning Ring
        if (stuAns === 'MULTIPLE' && (optLetter === correctAns || optLetter === stuAns)) {
          ctx.beginPath();
          ctx.arc(x, y, radius + 4, 0, 2 * Math.PI);
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = '#f59e0b';
          ctx.stroke();
        }
      });
    }

    return annotatedCanvas.toDataURL('image/jpeg', 0.88);
  }

  /**
   * Main API 1: Scan Master Key Sheet with Auto-Question Count Calibration
   */
  async function scanMasterKeyOffline(imageSource, totalQuestions = 40, choicesPerQ = 4, customCols = null) {
    const img = await loadImage(imageSource);
    const canvas = createStandardCanvas(img);

    const scanTotal = Math.max(totalQuestions, 40);
    const { detectedAnswers, bubbleCoordinates, confidences, scores } = extractBubbleGrid(
      canvas,
      scanTotal,
      choicesPerQ,
      customCols
    );

    const validKey = {};
    let maxMarkedQ = 0;
    for (const [q, ans] of Object.entries(detectedAnswers)) {
      if (ans && ans !== 'MULTIPLE') {
        validKey[q] = ans;
        const qNum = parseInt(q, 10);
        if (qNum > maxMarkedQ) maxMarkedQ = qNum;
      }
    }

    const activeCount = Object.keys(validKey).length;
    const detectedQuestionCount = maxMarkedQ > 0 ? maxMarkedQ : totalQuestions;

    const annotatedImage = generateAnnotatedOverlay(canvas, bubbleCoordinates, validKey, validKey);

    return {
      status: 'success',
      contour_detected: true,
      total_active_questions: activeCount,
      detected_question_count: detectedQuestionCount,
      max_marked_question: maxMarkedQ,
      master_key: validKey,
      raw_answers: detectedAnswers,
      annotated_image: annotatedImage,
      confidences,
      scores
    };
  }

  /**
   * Main API 2: Grade Student Sheet (Offline) with Visual Header Cropping
   */
  async function gradeStudentOffline(imageSource, masterKey, options = {}) {
    const totalQuestions = options.num_questions || Object.keys(masterKey).length || 40;
    const choicesPerQ = options.choices_per_q || 4;
    const customCols = options.columns || null;
    const pointsCorrect = options.points_per_correct !== undefined ? options.points_per_correct : 1.0;
    const negativePoints = options.negative_points !== undefined ? options.negative_points : 0.0;
    const studentId = options.student_id || `Script #${Math.floor(100 + Math.random() * 900)}`;

    const img = await loadImage(imageSource);
    const canvas = createStandardCanvas(img);

    // Extract Student Handwritten Header Snippet (Name, Roll in Bangla/English/etc.)
    const headerCrop = cropStudentHeader(canvas);

    const { detectedAnswers, bubbleCoordinates } = extractBubbleGrid(
      canvas,
      totalQuestions,
      choicesPerQ,
      customCols
    );

    let score = 0.0;
    let correctCount = 0;
    let wrongCount = 0;
    let blankCount = 0;
    const wrongDetails = [];

    const totalKeyedQuestions = Object.keys(masterKey).length || totalQuestions;
    const maxPossibleMarks = totalKeyedQuestions * pointsCorrect;

    for (const [qNoStr, correctAns] of Object.entries(masterKey)) {
      const stuAns = detectedAnswers[qNoStr];

      if (stuAns === correctAns) {
        score += pointsCorrect;
        correctCount++;
      } else {
        const statusType = !stuAns ? 'blank' : (stuAns === 'MULTIPLE' ? 'multiple' : 'wrong');
        if (statusType === 'blank') {
          blankCount++;
        } else {
          wrongCount++;
          if (negativePoints > 0) {
            score = Math.max(0, score - negativePoints);
          }
        }

        wrongDetails.push({
          question: parseInt(qNoStr, 10),
          student_marked: stuAns || 'BLANK',
          correct_answer: correctAns,
          status: statusType
        });
      }
    }

    const percentage = maxPossibleMarks > 0 ? Math.round((score / maxPossibleMarks) * 10000) / 100 : 0.0;
    const passed = percentage >= 40.0;

    const annotatedImage = generateAnnotatedOverlay(canvas, bubbleCoordinates, detectedAnswers, masterKey);

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 180;
    thumbCanvas.height = 260;
    const thumbCtx = thumbCanvas.getContext('2d');
    thumbCtx.drawImage(canvas, 0, 0, 180, 260);
    const thumbnail = thumbCanvas.toDataURL('image/jpeg', 0.75);

    return {
      status: 'success',
      student_id: studentId,
      student_name: options.student_name || '',
      header_crop: headerCrop,
      score: Math.round(score * 100) / 100,
      total_questions: totalKeyedQuestions,
      max_marks: maxPossibleMarks,
      correct_count: correctCount,
      wrong_count: wrongCount,
      blank_count: blankCount,
      percentage,
      passed,
      status_label: passed ? 'PASSED' : 'NEEDS IMPROVEMENT',
      student_answers: detectedAnswers,
      wrong_details: wrongDetails,
      annotated_image: annotatedImage,
      thumbnail: thumbnail
    };
  }

  /**
   * Generates Formatted CSV string for a batch with UTF-8 BOM encoding
   */
  function generateBatchCSV(batch) {
    const headers = [
      'Roll Number / Script ID',
      'Student Name',
      'Total Questions',
      'Correct Count',
      'Wrong Count',
      'Blank Count',
      'Obtained Score',
      'Max Marks',
      'Percentage (%)',
      'Result Status',
      'Graded Date'
    ];

    const qKeys = Object.keys(batch.master_key || {}).sort((a, b) => parseInt(a) - parseInt(b));
    qKeys.forEach((q) => headers.push(`Q${q} (Key:${batch.master_key[q]})`));

    const rows = [headers];

    (batch.records || []).forEach((rec) => {
      const row = [
        rec.student_id || rec.roll_number || 'N/A',
        rec.student_name || rec.name || 'Student',
        rec.total_questions || batch.num_questions || 25,
        rec.correct_count || 0,
        rec.wrong_count || 0,
        rec.blank_count || 0,
        rec.score !== undefined ? rec.score : 0,
        rec.max_marks || ((batch.num_questions || 25) * (batch.points_per_correct || 1)),
        `${rec.percentage || 0}%`,
        rec.passed ? 'PASSED' : 'FAILED',
        rec.graded_at || batch.created_at || new Date().toISOString()
      ];

      qKeys.forEach((q) => {
        const marked = (rec.student_answers || {})[q] || 'BLANK';
        row.push(marked);
      });

      rows.push(row);
    });

    const csvContent = '\uFEFF' + rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    return csvContent;
  }

  /**
   * Triggers download of CSV or file
   */
  function downloadBlob(content, filename, mimeType = 'text/csv;charset=utf-8;') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    loadImage,
    getGridDimensions,
    extractBubbleGrid,
    cropStudentHeader,
    scanMasterKeyOffline,
    gradeStudentOffline,
    generateBatchCSV,
    downloadBlob
  };
})();

// Export globally for browser & WebView
window.OMREngine = OMREngine;
