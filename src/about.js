const cityStories = [
  ['Fruit Spotted Falling Into {vessel}', 'Two apples touched and a pear took their place. At press time, witnesses were still waiting for a watermelon.'],
  ['A Pear Takes an Unscheduled Roll', 'The pear landed on its side, paused at the rim and rolled back into the pile. The apples barely budged.'],
  ['Gravity Draws a Crowd at the {vessel}', 'The latest arrival bounced once before settling in. A photographer waited for the pile to hold still. Then another apple dropped.'],
];
const galleryStories = [
  ['Visitor Leaves Gallery for the Newsstand', 'A visitor stepped away from the exhibition to open the morning paper. The view they left behind turned up in the culture section.'],
  ['Footsteps Heard on a Silent Screen', 'On the gallery wall, a figure shifts its weight and takes a step. A visitor watches the loop again, this time with an eye on the feet.'],
  ['The Gallery Wall Goes to Press', 'Our picture editor traded the usual exhibition poster for a view from the gallery floor. Even the small print beside the frame made the page.'],
];

function printStory(stories, headline, brief, vesselName) {
  const candidates = stories.filter(([title]) => title !== headline.dataset.story);
  const [title, copy] = candidates[Math.floor(Math.random() * candidates.length)];
  headline.dataset.story = title;
  headline.textContent = title.replace('{vessel}', vesselName);
  brief.textContent = copy;
}

export class AboutNewspaper {
  constructor({ onExitToHome }) {
    this.onExitToHome = onExitToHome;

    this.root = document.getElementById('about-view');
    this.cameraEl = document.getElementById('about-camera');
    this.paperEl = document.getElementById('about-paper');
    this.homePhotoEl = document.getElementById('about-home-photo');
    this.homeImgEl = document.getElementById('about-home-snapshot');
    this.homeHeadlineEl = document.getElementById('about-home-headline');
    this.pubPhotoEl = document.getElementById('about-pub-photo');
    this.pubImgEl = document.getElementById('about-pub-snapshot');
    this.pubHeadlineEl = document.getElementById('about-pub-headline');
    this.portraitImgEl = document.getElementById('about-portrait-img');

    this.active = false;
    this.transitioning = false;
    this.originSource = 'home';
    this.timers = [];
    const stage = this.paperEl.parentElement;
    this.stage = stage;
    this.readingLayout = matchMedia('(max-width: 900px), (pointer: coarse) and (max-height: 600px)');
    const header = document.querySelector('.top-bar');
    const fitSheet = () => {
      if (this.readingLayout.matches) {
        this.root.style.setProperty('--header-height', header.offsetHeight + 'px');
        return;
      }
      const style = getComputedStyle(stage);
      const space = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const sheetHeight = this.paperEl.offsetHeight + this.paperEl.offsetWidth * .008;
      this.paperEl.style.setProperty('--paper-fit', Math.min(1, space / sheetHeight));
    };
    const observer = new ResizeObserver(fitSheet);
    observer.observe(this.paperEl);
    observer.observe(stage);
    observer.observe(header);

    window.addEventListener('keydown', (e) => {
      if (!this.active || this.transitioning) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.exitToHome();
      }
    });
  }

  _clearTimers() {
    while (this.timers.length) clearTimeout(this.timers.pop());
  }

  _getTargetPhotoEl(source) {
    return source === 'publications' ? this.pubPhotoEl : this.homePhotoEl;
  }

  // Compute exact transform so the source article's photo fills 100% of the viewport at t=0!
  _computeZoomIntoPhotoTransform(photoEl) {
    const prevTransition = this.cameraEl.style.transition;
    const prevTransform = this.cameraEl.style.transform;

    this.cameraEl.style.transition = 'none';
    this.cameraEl.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';

    const rect = photoEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.max(vw / Math.max(1, rect.width), vh / Math.max(1, rect.height));
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const tx = (vw * 0.5 - cx) * scale;
    const ty = (vh * 0.5 - cy) * scale;

    this.cameraEl.style.transform = prevTransform;
    this.cameraEl.style.transition = prevTransition;

    return `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0px) scale(${scale.toFixed(4)})`;
  }

  enter({ source = 'home', vesselName = 'Glass', onFirstFrame } = {}) {
    if (this.active || this.transitioning) return;
    this._clearTimers();
    this.active = true;
    this.transitioning = true;
    this.originSource = source;
    this.stage.scrollTop = 0;

    printStory(cityStories, this.homeHeadlineEl, document.getElementById('city-brief'), vesselName);
    printStory(galleryStories, this.pubHeadlineEl, document.getElementById('gallery-brief'), vesselName);

    // Raise z-index above any outgoing subpage so handoff has ZERO 1-frame Home flash!
    this.root.style.zIndex = '18';
    this.root.classList.add('is-active');
    this.root.classList.remove('is-lit', 'is-fading-out');
    this.root.setAttribute('aria-hidden', 'false');

    const targetPhoto = this._getTargetPhotoEl(source);
    const compact = this.readingLayout.matches;
    const zoomTransform = compact ? 'translateY(6px)' : this._computeZoomIntoPhotoTransform(targetPhoto);
    this.cameraEl.style.transition = 'none';
    this.cameraEl.style.transform = zoomTransform;
    void this.cameraEl.offsetWidth;

    requestAnimationFrame(() => {
      // Safe to hide outgoing subpage right after our opaque frame 0 is committed!
      if (onFirstFrame) onFirstFrame();
      this.root.style.zIndex = '16';
      this.cameraEl.style.transition = compact ? 'transform 180ms ease-out' : 'transform 940ms cubic-bezier(0.22, 1, 0.36, 1)';
      this.cameraEl.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
    });

    this.timers.push(
      setTimeout(() => {
        this.root.classList.add('is-lit');
      }, 380)
    );

    this.timers.push(
      setTimeout(() => {
        this.transitioning = false;
      }, compact ? 200 : 980)
    );
  }

  exitToHome() {
    if (!this.active || this.transitioning) return;
    this._clearTimers();
    this.transitioning = true;
    this.root.classList.remove('is-lit');

    if (this.readingLayout.matches) {
      this.root.classList.add('is-fading-out');
      this.timers.push(setTimeout(() => {
        this.closeImmediate();
        if (this.onExitToHome) this.onExitToHome();
      }, 350));
      return;
    }
    // Always zoom smoothly back into the Home photo!
    const zoomTransform = this._computeZoomIntoPhotoTransform(this.homePhotoEl);
    this.cameraEl.style.transition = 'transform 620ms cubic-bezier(0.4, 0, 0.2, 1)';
    this.cameraEl.style.transform = zoomTransform;
    this.timers.push(
      setTimeout(() => {
        this.closeImmediate();
        if (this.onExitToHome) this.onExitToHome();
      }, 640)
    );
  }

  closeImmediate() {
    this._clearTimers();
    this.active = false;
    this.transitioning = false;
    this.root.style.zIndex = '16';
    this.root.classList.remove('is-active', 'is-lit', 'is-fading-out');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
