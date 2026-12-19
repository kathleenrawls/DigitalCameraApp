// --- SETTINGS ---
const DEV_MODE = true; // Set to true to bypass the 9:00 AM lock; set to false for production

// Register Service Worker for PWA installability
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}

// --- STATE ---
let currentCamera = 'regular';
let facingMode = 'environment';
let stream = null;
let db = null;
let animationFrameId = null;

// --- INDEXEDDB SETUP ---
const request = indexedDB.open('DisposablePWA', 1);
request.onupgradeneeded = (e) => {
  const database = e.target.result;
  database.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
};
request.onsuccess = (e) => {
  db = e.target.result;
};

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

// Draws the active filter onto the viewfinder canvas every frame
function renderLivePreview() {
  if (!stream || video.readyState < 2) {
    animationFrameId = requestAnimationFrame(renderLivePreview);
    return;
  }

  let width = video.videoWidth;
  let height = video.videoHeight;

  // Downscale live resolution for Low-Res mode
  if (currentCamera === 'lowres') {
    const scale = 0.25;
    width = Math.floor(width * scale);
    height = Math.floor(height * scale);
  }

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  ctx.save();
  ctx.imageSmoothingEnabled = currentCamera !== 'lowres';

  // Mirror selfie camera in preview AND final capture
  if (facingMode === 'user') {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }

  // Apply selected disposable filter
  if (currentCamera === 'regular') {
    ctx.filter = 'none';
  } else if (currentCamera === 'lowres') {
    ctx.filter = 'contrast(1.1) saturate(0.9)';
  } else if (currentCamera === 'warm') {
    ctx.filter = 'sepia(0.35) saturate(1.4) contrast(1.15) brightness(1.05)';
  }

  ctx.drawImage(video, 0, 0, width, height);

  // Add subtle warm disposable tint overlay
  if (currentCamera === 'warm') {
    ctx.fillStyle = 'rgba(255, 165, 50, 0.12)';
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
  animationFrameId = requestAnimationFrame(renderLivePreview);
}

document.getElementById('flip-btn').onclick = () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  startCamera();
};

// Switch active disposable camera preset
document.querySelectorAll('.cam-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.cam-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCamera = btn.dataset.cam;
  };
});

// --- CAPTURE & SAVE ---
document.getElementById('shutter').onclick = () => {
  if (!stream) return;

  // Shutter flash effect
  const flash = document.getElementById('flash');
  flash.style.opacity = '1';
  setTimeout(() => flash.style.opacity = '0', 150);

  // Capture directly from the live viewfinder canvas (100% WYSIWYG)
  canvas.toBlob((blob) => {
    const now = new Date();
    const dateKey = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    
    // Set unlock time to 9:00 AM tomorrow
    const unlockDate = new Date(now);
    unlockDate.setDate(unlockDate.getDate() + 1);
    unlockDate.setHours(9, 0, 0, 0);

    const photoRecord = {
      blob: blob,
      dateKey: dateKey,
      createdAt: now.getTime(),
      unlockAt: unlockDate.getTime(),
      camera: currentCamera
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

    // Group photos by day
    const rolls = {};
    photos.forEach(p => {
      if (!rolls[p.dateKey]) rolls[p.dateKey] = [];
      rolls[p.dateKey].push(p);
    });

    const now = Date.now();
    // Sort newest days first
    const sortedDays = Object.keys(rolls).reverse();

    sortedDays.forEach(day => {
      const dayPhotos = rolls[day];
      const unlockTime = dayPhotos[0].unlockAt;
      const isDeveloping = !DEV_MODE && (now < unlockTime);

      const card = document.createElement('div');
      card.className = 'roll-card';

      if (isDeveloping) {
        // Locked until 9:00 AM
        card.innerHTML = `
          <div class="roll-header">
            <div>
              <div class="roll-title">${day}</div>
              <div class="roll-count">${dayPhotos.length} exposure${dayPhotos.length > 1 ? 's' : ''}</div>
            </div>
            <div class="developing-badge">⏳ Developing until 9:00 AM</div>
          </div>
        `;
      } else {
        // Unlocked & Ready to View + Download
        card.innerHTML = `
          <div class="roll-header">
            <div>
              <div class="roll-title">${day}</div>
              <div class="roll-count">${dayPhotos.length} photo${dayPhotos.length > 1 ? 's' : ''}</div>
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

  // Mobile: Opens native iOS/Android Share Sheet with "Save X Images" directly to Camera Roll
  if (navigator.canShare && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, title: `Film Roll - ${day}` });
      return;
    } catch (err) {
      // Fallback to ZIP if user cancels or share fails
    }
  }

  // Desktop / Fallback: Download as a single .zip file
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

// Initialize camera on load
startCamera();
