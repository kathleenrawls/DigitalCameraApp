// --- SETTINGS ---
const DEV_MODE = false; // Set to false for the real 9:00 AM next-day lock
const RETENTION_DAYS = 14; // Automatically delete rolls older than this many days (e.g., 7, 14, or 30)

// Register Service Worker for PWA installability
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}

// --- STATE ---
let activeCamera = CAMERAS[0];
let facingMode = 'environment';
let stream = null;
let db = null;
let animationFrameId = null;

// --- INDEXEDDB SETUP & AUTO-CLEANUP ---
const request = indexedDB.open('DisposablePWA', 1);
request.onupgradeneeded = (e) => {
  const database = e.target.result;
  database.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
};
request.onsuccess = (e) => {
  db = e.target.result;
  cleanExpiredPhotos();
};

function cleanExpiredPhotos() {
  if (!db) return;
  const cutoff = Date.now() - (RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const tx = db.transaction('photos', 'readwrite');
  const store = tx.objectStore('photos');
  const req = store.getAll();

  req.onsuccess = () => {
    req.result.forEach(photo => {
      if (photo.createdAt < cutoff) {
        store.delete(photo.id);
      }
    });
  };
}

// --- NAVIGATION ---
const navCamera = document.getElementById('nav-camera');
const navRolls = document.getElementById('nav-rolls');
const viewCamera = document.getElementById('view-camera');
const viewRolls = document.getElementById('view-rolls');

navCamera.onclick = () => {
  navCamera.classList.add('active');
  navRolls.classList.remove('active');
  viewCamera.classList.add('active');
  viewRolls.classList.remove('active');
  startCamera();
};

navRolls.onclick = () => {
  navRolls.classList.add('active');
  navCamera.classList.remove('active');
  viewRolls.classList.add('active');
  viewCamera.classList.remove('active');
  stopCamera();
  renderRolls();
};

// --- BUILD CAMERA SHELF & MINI BUTTON FROM CAMERAS.JS ---
const shelfOverlay = document.getElementById('shelf-overlay');
const shelfScroll = document.getElementById('shelf-scroll');
const openShelfBtn = document.getElementById('open-shelf-btn');

function renderMiniCameraButton() {
  openShelfBtn.innerHTML = `
    <div class="mini-cam-body" style="background: ${activeCamera.bodyGradient};">
      <div class="mini-cam-grip"></div>
      <div class="mini-cam-flash"></div>
      <div class="mini-cam-vf"></div>
      <div class="mini-cam-lens" style="border-color: ${activeCamera.lensBorder};"></div>
      <div class="mini-cam-label" style="background: ${activeCamera.labelBg}; color: ${activeCamera.labelColor};">${activeCamera.badgeText}</div>
    </div>
  `;
}

function buildCameraShelf() {
  shelfScroll.innerHTML = '';
  renderMiniCameraButton();

  CAMERAS.forEach((cam) => {
    const slot = document.createElement('div');
    slot.className = `cam-slot ${cam.id === activeCamera.id ? 'active' : ''}`;
    slot.innerHTML = `
      <div class="disp-body" style="background: ${cam.bodyGradient};">
        <div class="disp-grip"></div>
        <div class="disp-flash"></div>
        <div class="disp-vf"></div>
        <div class="disp-lens" style="border-color: ${cam.lensBorder};"></div>
        <div class="disp-label" style="background: ${cam.labelBg}; color: ${cam.labelColor};">${cam.badgeText}</div>
      </div>
      <div class="cam-name">${cam.name}</div>
      <div class="cam-desc">${cam.description}</div>
    `;

    slot.onclick = () => {
      activeCamera = cam;
      renderMiniCameraButton();
      document.querySelectorAll('.cam-slot').forEach(s => s.classList.remove('active'));
      slot.classList.add('active');
      shelfOverlay.style.display = 'none';
    };

    shelfScroll.appendChild(slot);
  });
}

openShelfBtn.onclick = () => {
  shelfOverlay.style.display = 'flex';
};
document.getElementById('close-shelf').onclick = () => {
  shelfOverlay.style.display = 'none';
};
shelfOverlay.onclick = (e) => {
  if (e.target === shelfOverlay) shelfOverlay.style.display = 'none';
};


// --- CAMERA LOGIC ---
const video = document.getElementById('video');
const canvas = document.getElementById('viewfinder');
const ctx = canvas.getContext('2d');

async function startCamera() {
  stopCamera();
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: facingMode,
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: false
    });
    video.srcObject = stream;
    video.onloadedmetadata = () => {
      video.play();
      renderLivePreview();
    };
  } catch (err) {
    alert('Camera access is required. Make sure you are on HTTPS.');
  }
}

function stopCamera() {
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
}

// Pre-generate a lightweight, tileable film grain texture once on startup
// Pre-generate a soft, organic film grain texture once on startup
const grainCanvas = document.createElement('canvas');
grainCanvas.width = 256;
grainCanvas.height = 256;
const gCtx = grainCanvas.getContext('2d');

// Generate subtle mid-tone noise (less extreme black/white contrast)
const gData = gCtx.createImageData(256, 256);
for (let i = 0; i < gData.data.length; i += 4) {
  const val = 100 + Math.random() * 55; // Softer range (100-155 instead of 0-255)
  gData.data[i] = val;
  gData.data[i + 1] = val;
  gData.data[i + 2] = val;
  gData.data[i + 3] = 255;
}
gCtx.putImageData(gData, 0, 0);

// Slightly soften the pixels so they look like organic film grain instead of sharp digital static
const softGrainCanvas = document.createElement('canvas');
softGrainCanvas.width = 256;
softGrainCanvas.height = 256;
const sgCtx = softGrainCanvas.getContext('2d');
sgCtx.filter = 'blur(0.6px)';
sgCtx.drawImage(grainCanvas, 0, 0);

const grainPattern = ctx.createPattern(softGrainCanvas, 'repeat');

// Helper: Bakes brightness, contrast, saturate, sepia & hue-rotate onto pixels (works on iOS Safari!)
function applyPixelColorGrade(ctx, width, height, filterStr) {
  if (!filterStr || filterStr === 'none') return;

  // Detect if browser natively supports ctx.filter (Chrome/Android/Desktop)
  const testCanvas = document.createElement('canvas');
  const testCtx = testCanvas.getContext('2d');
  if (typeof testCtx.filter === 'string') {
    // Native support works—no manual pixel loop needed
    return;
  }

  // Fallback for iOS Safari: parse filter values and apply to pixels directly
  const getVal = (name, def) => {
    const match = filterStr.match(new RegExp(`${name}\\(([^)]+)\\)`));
    if (!match) return def;
    const raw = match[1].trim();
    return raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw);
  };

  const brightness = getVal('brightness', 1);
  const contrast = getVal('contrast', 1);
  const saturate = getVal('saturate', 1);
  const sepia = getVal('sepia', 0);

  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * brightness;
    let g = d[i + 1] * brightness;
    let b = d[i + 2] * brightness;

    // Contrast
    r = (r - 128) * contrast + 128;
    g = (g - 128) * contrast + 128;
    b = (b - 128) * contrast + 128;

    // Saturation
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lum + (r - lum) * saturate;
    g = lum + (g - lum) * saturate;
    b = lum + (b - lum) * saturate;

    // Sepia
    if (sepia > 0) {
      const sr = r * 0.393 + g * 0.769 + b * 0.189;
      const sg = r * 0.349 + g * 0.686 + b * 0.168;
      const sb = r * 0.272 + g * 0.534 + b * 0.131;
      r = r * (1 - sepia) + sr * sepia;
      g = g * (1 - sepia) + sg * sepia;
      b = b * (1 - sepia) + sb * sepia;
    }

    d[i] = Math.max(0, Math.min(255, r));
    d[i + 1] = Math.max(0, Math.min(255, g));
    d[i + 2] = Math.max(0, Math.min(255, b));
  }
  ctx.putImageData(imgData, 0, 0);
}

function renderLivePreview() {
  if (!stream || video.readyState < 2) {
    animationFrameId = requestAnimationFrame(renderLivePreview);
    return;
  }

  const scale = activeCamera.scale || 1;
  const width = Math.floor(video.videoWidth * scale);
  const height = Math.floor(video.videoHeight * scale);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  // Hardware-accelerated CSS filter on the visible canvas so iOS Safari shows live filters at 60fps
  canvas.style.filter = activeCamera.cssFilter || 'none';

  ctx.save();
  ctx.imageSmoothingEnabled = scale >= 1;

  if (facingMode === 'user') {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }

  // 1. Draw base camera frame
  ctx.drawImage(video, 0, 0, width, height);

  // Restore selfie mirror transform BEFORE bloom, tint, vignette, and grain
  ctx.restore();
  ctx.save();

  // 1b. Optical Light Bloom (drawn AFTER ctx.restore() so it is NEVER double-mirrored!)
  if (activeCamera.bloom > 0) {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = activeCamera.bloom;
    ctx.drawImage(canvas, 0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 2. Film emulsion tint
  if (activeCamera.tintOverlay) {
    ctx.globalCompositeOperation = activeCamera.blendMode || 'source-over';
    ctx.fillStyle = activeCamera.tintOverlay;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }

  // 3. Optical vignette
  if (activeCamera.vignette > 0) {
    const grad = ctx.createRadialGradient(
      width / 2, height / 2, width * 0.28,
      width / 2, height / 2, Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${activeCamera.vignette})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // 4. Soft film grain
  if (activeCamera.grain > 0 && grainPattern) {
    ctx.globalAlpha = activeCamera.grain;
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 5. Optional date stamp
  if (activeCamera.dateStamp) {
    const now = new Date();
    const yr = String(now.getFullYear()).slice(-2);
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const da = String(now.getDate()).padStart(2, '0');
    const stamp = `'${yr}  ${mo}  ${da}`;

    const fontSize = Math.max(16, Math.floor(width * 0.026));
    ctx.font = `bold ${fontSize}px "Courier New", monospace`;
    ctx.fillStyle = '#ff7b1c';
    ctx.shadowColor = 'rgba(255, 90, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.textAlign = 'right';
    ctx.fillText(stamp, width - fontSize * 1.4, height - fontSize * 1.2);
  }

  ctx.restore();
  animationFrameId = requestAnimationFrame(renderLivePreview);
}


document.getElementById('flip-btn').onclick = () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  startCamera();
};

// --- CAPTURE & SAVE ---
document.getElementById('shutter').onclick = () => {
  if (!stream) return;

  const flash = document.getElementById('flash');
  flash.style.opacity = '1';
  setTimeout(() => flash.style.opacity = '0', 150);

  // Copy current viewfinder frame to an export canvas so iOS Safari bakes CSS filters into the saved photo
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = canvas.width;
  exportCanvas.height = canvas.height;
  const eCtx = exportCanvas.getContext('2d');

  if (typeof eCtx.filter === 'string') {
    eCtx.filter = activeCamera.cssFilter || 'none';
    eCtx.drawImage(canvas, 0, 0);
  } else {
    eCtx.drawImage(canvas, 0, 0);
    applyPixelColorGrade(eCtx, exportCanvas.width, exportCanvas.height, activeCamera.cssFilter);
  }

  exportCanvas.toBlob((blob) => {
    const now = new Date();
    const dateKey = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    
    const unlockDate = new Date(now);
    unlockDate.setDate(unlockDate.getDate() + 1);
    unlockDate.setHours(9, 0, 0, 0);

    const photoRecord = {
      blob: blob,
      dateKey: dateKey,
      createdAt: now.getTime(),
      unlockAt: unlockDate.getTime(),
      camera: activeCamera.id
    };

    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').add(photoRecord);
  }, 'image/jpeg', 0.95);
};


// --- GALLERY & 9AM DEVELOPING LOGIC ---
function renderRolls() {
  const container = document.getElementById('rolls-list');
  container.innerHTML = '';

  const tx = db.transaction('photos', 'readonly');
  const req = tx.objectStore('photos').getAll();

  req.onsuccess = () => {
    const photos = req.result;
    if (photos.length === 0) {
      container.innerHTML = '<div class="empty-state">No film rolls yet. Snap some photos!</div>';
      return;
    }

    const rolls = {};
    photos.forEach(p => {
      if (!rolls[p.dateKey]) rolls[p.dateKey] = [];
      rolls[p.dateKey].push(p);
    });

    const now = Date.now();
    const sortedDays = Object.keys(rolls).reverse();

    sortedDays.forEach(day => {
      const dayPhotos = rolls[day];
      const unlockTime = dayPhotos[0].unlockAt;
      const isDeveloping = !DEV_MODE && (now < unlockTime);

      const card = document.createElement('div');
      card.className = 'roll-card';

      if (isDeveloping) {
        card.innerHTML = `
          <div class="roll-header">
            <div>
              <div class="roll-title">${day}</div>
              <div class="roll-count">${dayPhotos.length} exposure${dayPhotos.length > 1 ? 's' : ''}</div>
            </div>
            <div class="developing-badge">In development • 9:00 AM</div>
          </div>
        `;
      } else {
        const msLeft = (dayPhotos[0].createdAt + (RETENTION_DAYS * 24 * 60 * 60 * 1000)) - now;
        const daysLeft = Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));

        card.innerHTML = `
          <div class="roll-header">
            <div>
              <div class="roll-title">${day}</div>
              <div class="roll-count">${dayPhotos.length} photo${dayPhotos.length > 1 ? 's' : ''} • Expires in ${daysLeft}d</div>
            </div>
            <button class="download-btn">Download All</button>
          </div>
          <div class="photo-grid"></div>
        `;


        const grid = card.querySelector('.photo-grid');
        dayPhotos.forEach(p => {
          const img = document.createElement('img');
          img.src = URL.createObjectURL(p.blob);
          grid.appendChild(img);
        });

        card.querySelector('.download-btn').onclick = () => downloadRoll(day, dayPhotos);
      }

      container.appendChild(card);
    });
  };
}

// --- MOBILE-FRIENDLY DOWNLOAD / SAVE TO PHOTOS ---
async function downloadRoll(day, photos) {
  const files = photos.map((p, i) => new File([p.blob], `roll-${day}-${i + 1}.jpg`, { type: 'image/jpeg' }));

  if (navigator.canShare && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, title: `Film Roll - ${day}` });
      return;
    } catch (err) {
      // Fallback to ZIP
    }
  }

  const zip = new JSZip();
  photos.forEach((p, i) => {
    zip.file(`photo-${i + 1}.jpg`, p.blob);
  });
  const content = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(content);
  a.download = `Film-Roll-${day.replace(/[\s,]+/g, '-')}.zip`;
  a.click();
}

// Initialize app
buildCameraShelf();
startCamera();
