import { PUBLICATIONS } from '../data/publications.js?v=gallery-2';

// ============================================================================
// WHITE-CUBE CONTEMPORARY ART MUSEUM GALLERY (Publications Page)
// - Seamless cinematic entry: captures the exact screen before navigating,
//   displays it edge-to-edge as Painting #0, pulls the camera back onto the
//   gallery wall, then smoothly pans right to Publication #1!
// - Supports teaser images (<img>), looping teaser videos (<video>), and
//   live sample research teaser canvases (<canvas>) with MoMA-style wall plaques.
// ============================================================================

export class PublicationsMuseum {
  constructor({ onExitToHome, getHomePhoto }) {
    this.getHomePhoto = getHomePhoto;
    this.onExitToHome = onExitToHome;

    this.root = document.getElementById('museum-view');
    this.cameraEl = document.getElementById('museum-camera');
    this.trackEl = document.getElementById('museum-track');
    this.prevBtn = document.getElementById('museum-prev');
    this.nextBtn = document.getElementById('museum-next');
    this.hudEl = document.getElementById('museum-hud');
    this.thumbsEl = document.getElementById('museum-thumbs');
    this.dotsEl = document.getElementById('museum-dots');
    this.counterEl = document.getElementById('museum-counter');

    this.active = false;
    this.transitioning = false;
    this.currentIndex = 0; // 0 = Previous Screen Painting, 1..N = Publications
    this.totalSlides = 1 + PUBLICATIONS.length;
    this.entryIndex = Math.min(2, PUBLICATIONS.length);
    this.timers = [];
    this.suppressClickUntil = 0;

    this.prevArtworkEl = null;
    this.prevImgEl = null;
    this.prevTitleEl = null;
    this.prevMediumEl = null;
    this.thumbCanvases = [];
    this.demoCanvases = [];
    this.videoEls = [];
    this.rafId = null;

    this._buildGallery();
    this._bindControls();
  }

  _buildGallery() {
    this.trackEl.innerHTML = '';
    this.dotsEl.innerHTML = '';
    this.thumbsEl.innerHTML = '';
    this.thumbCanvases = new Array(this.totalSlides).fill(null);

    // The previous page becomes the first exhibit.
    const bay0 = document.createElement('section');
    bay0.className = 'gallery-bay gallery-bay--origin';
    bay0.dataset.index = '0';
    bay0.innerHTML = `
      <div class="gallery-spotlight" aria-hidden="true"></div>
      <div class="gallery-exhibit gallery-exhibit--origin">
        <figure class="museum-frame museum-frame--ebony museum-frame--clickable" id="origin-frame">
          <div class="museum-mat">
            <div class="museum-artwork museum-artwork--origin" id="origin-artwork">
              <img id="origin-snapshot" alt="Previous page captured as a gallery painting" draggable="false" />
              <div class="painting-reference" role="status" aria-live="polite">
                <img class="reference-mosaic" width="3" height="3" alt="Eight representative colors arranged in a 3 by 3 grid" />
                <span class="reference-credit"></span>
              </div>
            </div>
          </div>
          <button type="button" class="painting-reference-trigger" aria-label="Show the inspiration for this painting" disabled></button>
        </figure>
        <aside class="museum-plaque museum-plaque--origin museum-plaque--clickable">
          <div class="plaque-kicker">NO. 00</div>
          <h2 class="plaque-title" id="origin-plaque-title">The Last Fruit Supper</h2>
          <p class="plaque-authors"><strong class="author-self">The Visitor</strong></p>
          <p class="plaque-venue" id="origin-plaque-medium">Fruit in glass</p>
          <button type="button" class="painting-reference-trigger" aria-label="Show the title inspiration from the artwork label" disabled></button>
        </aside>
      </div>
    `;
    this.trackEl.appendChild(bay0);

    this.prevArtworkEl = bay0.querySelector('#origin-artwork');
    this.prevImgEl = bay0.querySelector('#origin-snapshot');
    this.prevTitleEl = bay0.querySelector('#origin-plaque-title');
    this.prevMediumEl = bay0.querySelector('#origin-plaque-medium');
    this.referenceEl = bay0.querySelector('.painting-reference');
    this.referenceImage = this.referenceEl.querySelector('.reference-mosaic');
    this.referenceImage.addEventListener('load', () => this.referenceImage.classList.add('is-ready'));
    this.referenceCredit = this.referenceEl.querySelector('.reference-credit');
    this.referenceButtons = bay0.querySelectorAll('.painting-reference-trigger');
    bay0.addEventListener('click', event => {
      if (!event.target.closest('.painting-reference-trigger')) return;
      if (!this.active || this.transitioning || this.currentIndex !== 0) return;
      clearTimeout(this.referenceTimer);
      this.referenceEl.classList.add('is-visible');
      this.referenceTimer = setTimeout(() => this._hideReference(), 4200);
    });

    // Create low-res thumbnail slot for Painting #0
    this._createThumbButton(0, '00', 'Previous page');

    // --- BAYS 1..N: Framed Research Publications + MoMA Wall Plaques ---
    PUBLICATIONS.forEach((pub, idx) => {
      const slideIndex = idx + 1;
      const bay = document.createElement('section');
      bay.className = 'gallery-bay';
      bay.dataset.index = String(slideIndex);

      const authorsHtml = pub.authors
        .map((name) =>
          name.toLowerCase().includes('seungbin jeong')
            ? `<strong class="author-self">${name}</strong>`
            : `<span>${name}</span>`
        )
        .join(', ');

      const venueLine = pub.award
        ? `${pub.venue}, ${pub.year} · ${pub.award}`
        : `${pub.venue}, ${pub.year}`;

      const projectUrl = pub.projectUrl || (pub.links && pub.links[0] && pub.links[0].href) || '';
      const frameTagOpen = projectUrl
        ? `<a class="museum-frame-link" href="${projectUrl}" target="_blank" rel="noopener noreferrer" draggable="false" aria-label="Open project page: ${pub.title}">`
        : '';
      const frameTagClose = projectUrl ? '</a>' : '';
      const plaqueTagOpen = projectUrl
        ? `<a class="museum-plaque-link" href="${projectUrl}" target="_blank" rel="noopener noreferrer" draggable="false" aria-label="Open project page: ${pub.title}">`
        : '';
      const plaqueTagClose = projectUrl ? '</a>' : '';

      bay.innerHTML = `
        <div class="gallery-spotlight" aria-hidden="true"></div>
        <div class="gallery-exhibit">
          ${frameTagOpen}
          <figure class="museum-frame museum-frame--${pub.frameStyle || 'ebony'}${projectUrl ? ' museum-frame--clickable' : ''}">
            <div class="museum-mat">
              <div class="museum-artwork" data-aspect="${pub.aspect || 16 / 10}"></div>
            </div>
          </figure>
          ${frameTagClose}
          ${plaqueTagOpen}
          <aside class="museum-plaque${projectUrl ? ' museum-plaque--clickable' : ''}">
            <div class="plaque-kicker">${pub.catalogNo || `NO. ${String(slideIndex).padStart(2, '0')}`}</div>
            <h2 class="plaque-title">${pub.title}</h2>
            <p class="plaque-authors">${authorsHtml}</p>
            <p class="plaque-venue">${venueLine}</p>
          </aside>
          ${plaqueTagClose}
        </div>
      `;

      const artSlot = bay.querySelector('.museum-artwork');
      artSlot.style.aspectRatio = String(pub.aspect || 16 / 10);

      // Create low-res thumbnail slot for Publication slideIndex
      const shortLabel = String(slideIndex).padStart(2, '0');
      const thumbCanvas = this._createThumbButton(slideIndex, shortLabel, pub.title);

      if (pub.mediaType === 'video' && pub.mediaSrc) {
        const vid = document.createElement('video');
        vid.src = pub.mediaSrc;
        vid.autoplay = true;
        vid.loop = true;
        vid.muted = true;
        vid.playsInline = true;
        vid.draggable = false;
        vid.addEventListener('loadeddata', () => this._drawLowResThumb(thumbCanvas, vid), { once: true });
        artSlot.appendChild(vid);
        this.videoEls.push({ slideIndex, el: vid });
      } else if (pub.mediaType === 'image' && pub.mediaSrc) {
        const img = document.createElement('img');
        img.src = pub.mediaSrc;
        img.alt = pub.title;
        img.draggable = false;
        img.addEventListener('load', () => this._drawLowResThumb(thumbCanvas, img), { once: true });
        if (img.complete && img.naturalWidth > 0) this._drawLowResThumb(thumbCanvas, img);
        artSlot.appendChild(img);
      } else {
        // High-craft sample scientific/graphics teaser canvas
        const canvas = document.createElement('canvas');
        canvas.width = 960;
        canvas.height = Math.round(960 / (pub.aspect || 16 / 10));
        canvas.className = 'teaser-canvas';
        artSlot.appendChild(canvas);
        this.demoCanvases.push({
          slideIndex,
          kind: pub.demoKind || 'caustics-field',
          canvas,
          ctx: canvas.getContext('2d'),
          animated: pub.mediaBadge === 'TEASER LOOP',
          drawnOnce: false,
          thumbCanvas,
        });
      }

      if (pub.mediaBadge) {
        const badge = document.createElement('span');
        badge.className = 'artwork-badge';
        badge.textContent = pub.mediaBadge;
        artSlot.appendChild(badge);
      }

      this.trackEl.appendChild(bay);
    });

    // --- Bottom-Center Gallery Index Dots (0 = Origin painting, 1..N = Publications) ---
    for (let i = 0; i < this.totalSlides; i++) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'museum-dot' + (i === 0 ? ' museum-dot--origin' : '');
      dot.setAttribute(
        'aria-label',
        i === 0 ? 'Previous page painting' : `Publication ${i}`
      );
      dot.addEventListener('click', () => this.goTo(i));
      this.dotsEl.appendChild(dot);
    }
  }

  _createThumbButton(slideIndex, codeLabel, titleText) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'museum-thumb' + (slideIndex === 0 ? ' museum-thumb--origin' : '');
    btn.dataset.index = String(slideIndex);
    btn.title = titleText;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-label', `${codeLabel}: ${titleText}`);

    const frame = document.createElement('span');
    frame.className = 'museum-thumb-frame';
    const canvas = document.createElement('canvas');
    // Lightweight low-resolution thumbnail bitmap (144x96) crisp even on QHD/4K!
    canvas.width = 144;
    canvas.height = 96;
    frame.appendChild(canvas);

    const caption = document.createElement('span');
    caption.className = 'museum-thumb-label';
    caption.textContent = codeLabel;

    btn.appendChild(frame);
    btn.appendChild(caption);
    btn.addEventListener('click', () => this.goTo(slideIndex));

    this.thumbsEl.appendChild(btn);
    this.thumbCanvases[slideIndex] = canvas;
    return canvas;
  }

  _drawLowResThumb(thumbCanvas, sourceEl) {
    if (!thumbCanvas || !sourceEl) return;
    const ctx = thumbCanvas.getContext('2d');
    const tw = thumbCanvas.width;
    const th = thumbCanvas.height;
    const sw = sourceEl.naturalWidth || sourceEl.videoWidth || sourceEl.width || tw;
    const sh = sourceEl.naturalHeight || sourceEl.videoHeight || sourceEl.height || th;
    if (!sw || !sh) return;

    // Cover-crop cleanly into the low-res 96x64 thumbnail canvas
    const sRatio = sw / sh;
    const tRatio = tw / th;
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (sRatio > tRatio) {
      cw = sh * tRatio;
      sx = (sw - cw) * 0.5;
    } else {
      ch = sw / tRatio;
      sy = (sh - ch) * 0.5;
    }
    ctx.fillStyle = '#f9fafb';
    ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(sourceEl, sx, sy, cw, ch, 0, 0, tw, th);
  }

  _bindControls() {
    this.prevBtn.addEventListener('click', () => this.goTo(this.currentIndex - 1));
    this.nextBtn.addEventListener('click', () => this.goTo(this.currentIndex + 1));

    // Prevent link navigation right after a horizontal swipe/drag gesture
    this.root.addEventListener(
      'click',
      (e) => {
        if (performance.now() < this.suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );

    // Smooth touch swipe & mouse drag sliding between paintings!
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastT = 0;
    let velX = 0;
    let dragging = false;

    this.root.addEventListener('pointerdown', (e) => {
      if (!this.active || this.transitioning) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('.museum-arrow, .museum-hud')) return;
      pointerId = e.pointerId;
      startX = lastX = e.clientX;
      startY = e.clientY;
      lastT = performance.now();
      velX = 0;
      dragging = false;
    });

    this.root.addEventListener('pointermove', (e) => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      if (!this.active || this.transitioning) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!dragging) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
          dragging = true;
          this.root.classList.add('is-dragging');
          try {
            this.root.setPointerCapture(pointerId);
          } catch (_) {}
        } else if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx)) {
          pointerId = null;
          return;
        } else {
          return;
        }
      }

      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      velX = (e.clientX - lastX) / dt;
      lastX = e.clientX;
      lastT = now;

      // Rubber-band resistance at gallery edges (first/last painting)
      let offsetPx = dx;
      if ((this.currentIndex === 0 && dx > 0) || (this.currentIndex === this.totalSlides - 1 && dx < 0)) {
        offsetPx = dx * 0.26;
      }
      this.trackEl.style.transition = 'none';
      this.trackEl.style.transform = `translate3d(calc(${-this.currentIndex * 100}vw + ${offsetPx.toFixed(1)}px), 0, 0)`;
    });

    const finishDrag = (e) => {
      if (pointerId === null || (e && e.pointerId !== pointerId)) return;
      const pid = pointerId;
      pointerId = null;
      if (!dragging) return;

      dragging = false;
      this.root.classList.remove('is-dragging');
      if (this.root.hasPointerCapture(pid)) {
        try {
          this.root.releasePointerCapture(pid);
        } catch (_) {}
      }

      this.suppressClickUntil = performance.now() + 260;
      const dx = (e ? e.clientX : lastX) - startX;
      const threshold = Math.min(92, window.innerWidth * 0.14);

      if ((dx < -threshold || velX < -0.35) && this.currentIndex < this.totalSlides - 1) {
        this.currentIndex += 1;
      } else if ((dx > threshold || velX > 0.35) && this.currentIndex > 0) {
        this.currentIndex -= 1;
      }
      this._applyTrackTransform(true, 560);
      this._updateHud();
    };

    this.root.addEventListener('pointerup', finishDrag);
    this.root.addEventListener('pointercancel', finishDrag);

    window.addEventListener('keydown', (e) => {
      if (!this.active || this.transitioning) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.goTo(this.currentIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.goTo(this.currentIndex - 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.exitToHome();
      }
    });

    // Gentle horizontal wheel/trackpad navigation inside gallery
    let lastWheelAt = 0;
    this.root.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || this.transitioning) return;
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(delta) < 28) return;
        const now = performance.now();
        if (now - lastWheelAt < 520) return;
        lastWheelAt = now;
        if (delta > 0) this.goTo(this.currentIndex + 1);
        else this.goTo(this.currentIndex - 1);
      },
      { passive: true }
    );

    window.addEventListener('resize', () => {
      if (!this.active) return;
      this._applyTrackTransform(false);
    });
  }

  _clearTimers() {
    this._hideReference();
    while (this.timers.length) clearTimeout(this.timers.pop());
  }

  _hideReference() {
    clearTimeout(this.referenceTimer);
    this.referenceEl.classList.remove('is-visible');
  }

  // Compute exact transform so Painting #0's inner artwork canvas fills 100% of the viewport!
  _computeZoomIntoOriginTransform() {
    const prevTransition = this.cameraEl.style.transition;
    const prevTransform = this.cameraEl.style.transform;
    const prevTrackTrans = this.trackEl.style.transition;
    const prevTrackX = this.trackEl.style.transform;

    // Measure at rest (index 0, scale 1)
    this.cameraEl.style.transition = 'none';
    this.cameraEl.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
    this.trackEl.style.transition = 'none';
    this.trackEl.style.transform = 'translate3d(0vw, 0, 0)';

    const rect = this.prevArtworkEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.max(vw / Math.max(1, rect.width), vh / Math.max(1, rect.height));
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    // Transform-origin is center of viewport (vw/2, vh/2)
    const tx = (vw * 0.5 - cx) * scale;
    const ty = (vh * 0.5 - cy) * scale;

    this.cameraEl.style.transform = prevTransform;
    this.cameraEl.style.transition = prevTransition;
    this.trackEl.style.transform = prevTrackX;
    this.trackEl.style.transition = prevTrackTrans;

    return `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0px) scale(${scale.toFixed(4)})`;
  }

  // ============================================================================
  // ENTER PUBLICATIONS GALLERY FROM ANY PAGE
  // Phase 1: Previous screen fills viewport 1:1 -> camera smoothly pulls back
  //          revealing it as a framed painting on the museum wall!
  // Phase 2: Camera smoothly pans right along the gallery wall to Publication #1!
  // ============================================================================
  enter(snapshotDataUrl, meta = {}) {
    if (this.active || this.transitioning) return;
    this._clearTimers();
    this.active = true;
    this.transitioning = true;
    this.currentIndex = 0;

    this.prevImgEl.onload = () => {
      this._drawLowResThumb(this.thumbCanvases[0], this.prevImgEl);
    };
    this.prevImgEl.src = snapshotDataUrl;
    if (this.prevImgEl.complete && this.prevImgEl.naturalWidth > 0) {
      this._drawLowResThumb(this.thumbCanvases[0], this.prevImgEl);
    }
    this.prevTitleEl.textContent = meta.title || 'The Last Fruit Supper';
    this.referenceCredit.textContent = meta.reference;
    const paletteSrc = `./assets/paintings/${meta.palette}.png?v=3x3`;
    if (this.referenceImage.getAttribute('src') !== paletteSrc) {
      this.referenceImage.classList.remove('is-ready');
      this.referenceImage.src = paletteSrc;
    }
    this.referenceButtons.forEach(button => { button.disabled = true; });
    this.prevMediumEl.textContent = meta.medium || 'Fruit in glass';
    this.fromPaper = Boolean(meta.fromPaper);

    // Show museum layer immediately (without chrome yet so frame #0 matches 1:1 edge-to-edge!)
    this.root.classList.add('is-active');
    this.root.classList.remove('is-chrome-visible');
    this.root.setAttribute('aria-hidden', 'false');

    // Start camera zoomed 100% into Painting #0's exact inner canvas!
    const zoomTransform = this._computeZoomIntoOriginTransform();
    this.trackEl.style.transition = 'none';
    this.trackEl.style.transform = 'translate3d(0vw, 0, 0)';
    this.cameraEl.style.transition = 'none';
    this.cameraEl.style.transform = zoomTransform;

    // Force layout flush so the initial zoomed state commits before animating pull-back
    void this.cameraEl.offsetWidth;

    // Start rendering sample teaser artworks cleanly
    this._startTeaserLoop();

    // PHASE 1: Camera pulls smoothly BACK to reveal the previous screen hanging as a painting!
    requestAnimationFrame(() => {
      this.cameraEl.style.transition = 'transform 960ms cubic-bezier(0.22, 1, 0.36, 1)';
      this.cameraEl.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
    });

    // Pan from the origin painting straight to the opening paper.
    this.timers.push(
      setTimeout(() => {
        this.currentIndex = this.entryIndex;
        this._applyTrackTransform(true, 920);
        this.root.classList.add('is-chrome-visible');
        this._updateHud();
      }, 1160)
    );

    this.timers.push(
      setTimeout(() => {
        this.transitioning = false;
        this._updateHud();
      }, 2080)
    );
  }

  // ============================================================================
  // RETURN TO HOME (Pan to Painting #0 if needed -> Smooth Zoom Back Into Live Stage!)
  // ============================================================================
  async exitToHome() {
    if (!this.active || this.transitioning) return;
    this._clearTimers();
    this.transitioning = true;
    this.root.classList.remove('is-chrome-visible');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const panDelay = this.currentIndex === 0 || reduced ? 0 : 440;
    if (this.currentIndex !== 0) {
      this.currentIndex = 0;
      this._applyTrackTransform(!reduced, 420);
    }

    if (this.fromPaper) {
      const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
      let uncrop;
      try {
        const [url] = await Promise.all([this.getHomePhoto(), pause(panDelay)]);
        // Swap only the framed print and give the viewer a beat to see the change.
        this.prevImgEl.src = url;
        await this.prevImgEl.decode();
        if (!reduced) {
          await pause(260);
          const box = this.prevArtworkEl.getBoundingClientRect();
          const w = innerWidth, h = innerHeight;
          const cover = Math.max(box.width / w, box.height / h);
          const cameraScale = Math.max(w / box.width, h / box.height);
          // Match the 6:5 centre crop first; reveal the rest of the home image as we enter.
          const image = this.prevImgEl;
          image.classList.add('is-entering-home');
          image.style.width = w * cover + 'px';
          image.style.height = h * cover + 'px';
          const timing = { duration: 760, easing: 'cubic-bezier(.42,0,.2,1)', fill: 'forwards' };
          const zoom = this._computeZoomIntoOriginTransform();
          this.cameraEl.style.transition = 'transform 760ms ' + timing.easing;
          this.cameraEl.style.transform = zoom;
          uncrop = image.animate([
            { transform: 'translate(-50%, -50%) scale(1)' },
            { transform: `translate(-50%, -50%) scale(${1 / (cameraScale * cover)})` },
          ], timing);
          await uncrop.finished;
        }
      } finally {
        this.closeImmediate();
        this.onExitToHome();
        uncrop?.cancel();
        this.prevImgEl.classList.remove('is-entering-home');
        this.prevImgEl.style.removeProperty('width');
        this.prevImgEl.style.removeProperty('height');
      }
      return;
    }

    this.timers.push(
      setTimeout(() => {
        const zoomTransform = this._computeZoomIntoOriginTransform();
        this.cameraEl.style.transition = 'transform 640ms cubic-bezier(0.4, 0, 0.2, 1)';
        this.cameraEl.style.transform = zoomTransform;
      }, panDelay)
    );

    this.timers.push(
      setTimeout(() => {
        this.active = false;
        this.transitioning = false;
        this.root.classList.remove('is-active');
        this.root.setAttribute('aria-hidden', 'true');
        this._stopTeaserLoop();
        if (this.onExitToHome) this.onExitToHome();
      }, panDelay + 660)
    );
  }

  closeImmediate() {
    this._clearTimers();
    this.active = false;
    this.transitioning = false;
    this.root.classList.remove('is-active', 'is-chrome-visible');
    this.root.setAttribute('aria-hidden', 'true');
    this._stopTeaserLoop();
  }

  goTo(nextIndex) {
    if (!this.active || this.transitioning) return;
    const clamped = Math.max(0, Math.min(this.totalSlides - 1, nextIndex));
    if (clamped === this.currentIndex) return;
    this.currentIndex = clamped;
    this._applyTrackTransform(true, 700);
    this._updateHud();
  }

  _applyTrackTransform(animated = true, durationMs = 700) {
    this.trackEl.style.transition = animated
      ? `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
      : 'none';
    this.trackEl.style.transform = `translate3d(${-this.currentIndex * 100}vw, 0, 0)`;
  }

  _updateHud() {
    const canShowReference = this.active && !this.transitioning && this.currentIndex === 0;
    this.referenceButtons.forEach(button => { button.disabled = !canShowReference; });
    if (this.currentIndex !== 0) this._hideReference();
    this.prevBtn.disabled = this.currentIndex <= 0;
    this.nextBtn.disabled = this.currentIndex >= this.totalSlides - 1;

    Array.from(this.dotsEl.children).forEach((dot, i) => {
      dot.classList.toggle('is-active', i === this.currentIndex);
      dot.setAttribute('aria-current', i === this.currentIndex ? 'true' : 'false');
    });

    Array.from(this.thumbsEl.children).forEach((thumb, i) => {
      thumb.classList.toggle('is-active', i === this.currentIndex);
      thumb.setAttribute('aria-selected', String(i === this.currentIndex));
    });

    const cur = String(this.currentIndex).padStart(2, '0');
    const tot = String(PUBLICATIONS.length).padStart(2, '0');
    this.counterEl.textContent = `${cur} / ${tot}`;

    // Play video only when visible; pause off-screen videos cleanly
    for (const v of this.videoEls) {
      if (v.slideIndex === this.currentIndex) {
        v.el.play().catch(() => {});
      } else {
        v.el.pause();
      }
    }
  }

  // ============================================================================
  // SAMPLE ARTISTIC RESEARCH TEASER RENDERERS (placeholders until real PNG/MP4)
  // ============================================================================
  _startTeaserLoop() {
    if (this.rafId || !this.demoCanvases.length) return;
    const t0 = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      const t = (now - t0) * 0.001;
      for (const item of this.demoCanvases) {
        // Draw static teasers once; animate looping teasers when near current bay!
        const near = Math.abs(item.slideIndex - this.currentIndex) <= 1;
        if (!item.drawnOnce || (item.animated && near)) {
          this._renderDemoTeaser(item.ctx, item.canvas.width, item.canvas.height, item.kind, t);
          item.drawnOnce = true;
        }
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _stopTeaserLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _renderDemoTeaser(ctx, w, h, kind, t) {
    if (kind === 'caustics-field') {
      // Paper 01: Soft-Contact Transport & Optical Caustics Study (Live Loop)
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0f1722');
      bg.addColorStop(0.55, '#172536');
      bg.addColorStop(1, '#0b1119');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle simulation grid
      ctx.strokeStyle = 'rgba(180, 215, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Luminous fluid/contact rings orbiting inside a crystal vessel cross-section
      const cx = w * 0.5;
      const cy = h * 0.53;
      for (let i = 0; i < 6; i++) {
        const ang = t * (0.45 + i * 0.08) + i * 1.15;
        const rx = Math.cos(ang) * (110 + i * 18);
        const ry = Math.sin(ang * 1.3) * (62 + i * 10);
        const rad = 70 + 24 * Math.sin(t * 1.1 + i);
        const grad = ctx.createRadialGradient(cx + rx, cy + ry, 4, cx + rx, cy + ry, rad);
        const hue = 185 + i * 18;
        grad.addColorStop(0, `hsla(${hue}, 88%, 76%, 0.65)`);
        grad.addColorStop(0.55, `hsla(${hue}, 78%, 54%, 0.22)`);
        grad.addColorStop(1, 'hsla(200, 80%, 50%, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx + rx, cy + ry, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Clean wireframe vessel boundary + force vectors
      ctx.strokeStyle = 'rgba(235, 246, 255, 0.58)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.27, h * 0.19);
      ctx.lineTo(w * 0.33, h * 0.80);
      ctx.quadraticCurveTo(w * 0.5, h * 0.87, w * 0.67, h * 0.80);
      ctx.lineTo(w * 0.73, h * 0.19);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(235, 246, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.19, w * 0.23, 24, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle scientific figure caption at bottom-left of teaser
      ctx.fillStyle = 'rgba(220, 236, 250, 0.55)';
      ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('FIG. 1  IMPLICIT CONTACT TENSOR FIELD  ·  120 HZ SOLVER', 28, h - 24);
    } else if (kind === 'relight-prism') {
      // Paper 02: Relightable Specular Fields (Crisp triptych studio comparison figure)
      ctx.fillStyle = '#f6f5f1';
      ctx.fillRect(0, 0, w, h);

      const panels = [
        { label: 'INPUT (3 VIEWS)', tint: ['#d7dce2', '#7a8796', '#2a333d'], lightX: -0.35 },
        { label: 'DECOMPOSED SPECULAR', tint: ['#fff4de', '#e5a45c', '#4c2c18'], lightX: 0.28 },
        { label: 'NOVEL RELIGHTING', tint: ['#dff4ff', '#4b9cd3', '#152d44'], lightX: 0.45 },
      ];
      const pad = 26;
      const gap = 16;
      const pw = (w - pad * 2 - gap * 2) / 3;
      const ph = h - pad * 2 - 28;

      panels.forEach((p, idx) => {
        const px = pad + idx * (pw + gap);
        const py = pad;
        const pg = ctx.createLinearGradient(px, py, px, py + ph);
        pg.addColorStop(0, '#1a1d22');
        pg.addColorStop(1, '#0e1014');
        ctx.fillStyle = pg;
        ctx.fillRect(px, py, pw, ph);

        // Relit ceramic/glass sphere study
        const sx = px + pw * 0.5;
        const sy = py + ph * 0.50;
        const sr = Math.min(pw, ph) * 0.34;
        const sg = ctx.createRadialGradient(
          sx + sr * p.lightX,
          sy - sr * 0.34,
          sr * 0.06,
          sx,
          sy,
          sr
        );
        sg.addColorStop(0, p.tint[0]);
        sg.addColorStop(0.45, p.tint[1]);
        sg.addColorStop(1, p.tint[2]);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();

        // Crisp specular highlight
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.beginPath();
        ctx.ellipse(sx + sr * p.lightX * 0.9, sy - sr * 0.36, sr * 0.14, sr * 0.08, -0.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#3b3c40';
        ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(p.label, px + 2, py + ph + 20);
      });
    } else if (kind === 'manifold-flow') {
      // Paper 03: Non-Orientable Manifold Wireframe Flow (Live Loop)
      ctx.fillStyle = '#faf9f5';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 42; i++) {
        const u = (i / 42) * Math.PI * 2;
        const phase = t * 0.55;
        ctx.beginPath();
        for (let j = 0; j <= 80; j++) {
          const v = (j / 80) * Math.PI * 2;
          // Elegant parametric figure-8 Klein immersion projection
          const r = 148 + 56 * Math.cos(u * 0.5) * Math.sin(v) - 26 * Math.sin(u * 0.5) * Math.sin(2 * v);
          const x = r * Math.cos(u + phase) * 1.45;
          const y = (r * Math.sin(u + phase) * 0.65) + 92 * Math.sin(v + phase * 0.5);
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        const alpha = 0.14 + 0.24 * (0.5 + 0.5 * Math.sin(u + t));
        ctx.strokeStyle = `rgba(26, 46, 68, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.35;
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(26, 36, 48, 0.55)';
      ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('SIGN-INVARIANT NORMAL FIELD  ·  GENUS-2 NON-ORIENTABLE MANIFOLD', 28, h - 24);
    } else {
      // Paper 04: Tactile Micro-Acoustics Spectrogram & Impulse Synthesis
      ctx.fillStyle = '#121318';
      ctx.fillRect(0, 0, w, h);

      const bands = [
        { label: 'GLASS  1920 Hz', y: h * 0.26, col: '#7dd3fc', freq: 0.048, amp: 48 },
        { label: 'BRASS  670 Hz',  y: h * 0.51, col: '#f4c76c', freq: 0.026, amp: 56 },
        { label: 'WOOD   295 Hz',  y: h * 0.76, col: '#e39d74', freq: 0.015, amp: 44 },
      ];

      bands.forEach((b) => {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(40, b.y);
        ctx.lineTo(w - 40, b.y);
        ctx.stroke();

        ctx.strokeStyle = b.col;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let x = 40; x <= w - 40; x += 2) {
          const u = (x - 40) / (w - 80);
          const env = Math.exp(-u * 4.2) * Math.min(1, u * 30);
          const y = b.y + Math.sin(x * b.freq) * Math.cos(x * b.freq * 0.37) * b.amp * env;
          if (x === 40) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.fillStyle = 'rgba(240, 242, 246, 0.68)';
        ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(b.label, 42, b.y - 34);
      });
    }
  }
}
