// Render the same layout and type as the live page into a local, printable image.
// Only the cloned layout is staged, so an unvisited gallery can supply a press photo.
export async function photograph(section, { studioFrame, firstExhibit = false } = {}) {
  const stage = document.getElementById('stage');
  const museum = section === 'publications';
  const paper = section === 'about';
  const home = section === 'home';
  const capture = await window.html2canvas(stage, {
    logging: false,
    scale: Math.min(2, 2800 / Math.max(innerWidth, innerHeight)),
    ignoreElements: el =>
      el.id === 'gl-canvas' ||
      (el.id === 'museum-view' && !museum) ||
      (el.id === 'about-view' && !paper) ||
      (el.classList.contains('vessel-dock') && !home),
    async onclone(doc) {
      doc.body.classList.toggle('is-about', paper);
      doc.body.classList.toggle('is-museum', museum);
      doc.querySelectorAll('.nav-btn').forEach(btn =>
        btn.classList.toggle('is-active', btn.dataset.section === section));
      if (paper) {
        // html2canvas stretches replaced images; a cover background preserves the newspaper crop.
        const portrait = doc.getElementById('about-portrait-img');
        const style = doc.defaultView.getComputedStyle(portrait);
        Object.assign(portrait.parentElement.style, {
          width: style.width,
          height: style.height,
          border: style.border,
          backgroundColor: style.backgroundColor,
          backgroundImage: `url("${portrait.currentSrc || portrait.src}")`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: style.objectFit,
          backgroundPosition: style.objectPosition,
        });
        portrait.style.display = 'none';
      }
      if (home) {
        const img = doc.createElement('img');
        img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1';
        img.src = studioFrame;
        doc.getElementById('stage').prepend(img);
        await img.decode();
      }
      if (firstExhibit) {
        doc.getElementById('museum-view').classList.add('is-active', 'is-chrome-visible');
        doc.getElementById('museum-camera').style.transform = 'none';
        doc.getElementById('museum-track').style.transform = 'translateX(-100vw)';
        doc.getElementById('museum-counter').textContent =
          '01 / ' + String(doc.querySelectorAll('.gallery-bay').length - 1).padStart(2, '0');
      }
    },
  });
  return capture.toDataURL('image/jpeg', 0.95);
}
