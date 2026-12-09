/* Reception pictures: native swipeable track + gentle auto-slide.
   Every picture rests for HOLD ms, then glides to the next; after the last one it glides on into a copy of the
   first and silently snaps back, so the loop never rewinds. Guests can swipe at any time. */
(() => {
  const track = document.querySelector('#amberEditorialTrack');
  if (!track) return;
  const HOLD = 1000;     // ms each picture rests before the next glide
  const GLIDE = 850;     // ms of the glide itself
  const RESUME = 5000;   // ms of calm after a guest touches the gallery
  const slides = Array.from(track.querySelectorAll('figure'));
  const buttons = Array.from(document.querySelectorAll('[data-editorial-slide]'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 900px)');
  const count = slides.length;

  // Copy of the first picture at the end (hidden on desktop and from screen readers).
  const clone = slides[0].cloneNode(true);
  clone.classList.add('ak-clone');
  clone.setAttribute('aria-hidden', 'true');
  clone.querySelectorAll('img').forEach(img => { img.alt = ''; img.loading = 'eager'; });
  track.appendChild(clone);

  const width = () => track.clientWidth || 1;
  const go = index => {
    track.scrollTo({ left: index * width(), behavior: reduce.matches ? 'auto' : 'smooth' });
  };
  buttons.forEach(button => button.addEventListener('click', () => { touched(); go(Number(button.dataset.editorialSlide)); }));
  track.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (desktop.matches) return;
    event.preventDefault();
    touched();
    const current = Math.round(track.scrollLeft / width()) % count;
    go(Math.max(0, Math.min(count - 1, current + (event.key === 'ArrowRight' ? 1 : -1))));
  });

  const sync = () => {
    const index = Math.round(track.scrollLeft / width()) % count;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
  };
  // Landed on the copy (by gliding or by a guest's swipe): jump back to the real first picture, unseen.
  const normalise = () => {
    if (track.scrollLeft >= count * width() - 2) {
      track.style.scrollSnapType = 'none';
      track.scrollLeft = 0;
      requestAnimationFrame(() => { track.style.scrollSnapType = ''; });
    }
  };
  let settle;
  track.addEventListener('scroll', () => {
    sync();
    clearTimeout(settle);
    settle = setTimeout(normalise, 120);
  }, { passive: true });
  window.addEventListener('resize', sync);
  sync();

  // ---- auto-slide ----
  let timer, raf, animating = false, inView = false, calmUntil = 0;
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // easeInOutCubic
  const canPlay = () => inView && !document.hidden && !reduce.matches && !desktop.matches && Date.now() >= calmUntil;

  const stop = () => {
    clearTimeout(timer);
    if (animating) { cancelAnimationFrame(raf); animating = false; track.style.scrollSnapType = ''; }
  };
  const schedule = delay => {
    clearTimeout(timer);
    if (!canPlay()) return;
    timer = setTimeout(step, delay);
  };
  function step() {
    if (!canPlay() || track.scrollWidth <= track.clientWidth + 2) return schedule(HOLD);
    const from = track.scrollLeft;
    const target = (Math.round(from / width()) + 1) * width();
    const start = performance.now();
    animating = true;
    track.style.scrollSnapType = 'none';           // let our easing drive, not the snap points
    const frame = now => {
      const t = Math.min(1, (now - start) / GLIDE);
      track.scrollLeft = from + (target - from) * ease(t);
      if (t < 1) { raf = requestAnimationFrame(frame); return; }
      animating = false;
      track.scrollLeft = target;
      normalise();
      track.style.scrollSnapType = '';
      schedule(HOLD);
    };
    raf = requestAnimationFrame(frame);
  }
  function touched() {
    stop();
    calmUntil = Date.now() + RESUME;
    clearTimeout(touched.t);
    touched.t = setTimeout(() => schedule(HOLD), RESUME + 50);
  }
  ['pointerdown', 'touchstart', 'wheel'].forEach(type => track.addEventListener(type, touched, { passive: true }));

  new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    if (inView) schedule(HOLD); else stop();
  }, { threshold: .55 }).observe(track);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else schedule(HOLD); });
  reduce.addEventListener?.('change', () => { stop(); schedule(HOLD); });
  desktop.addEventListener?.('change', () => { stop(); track.scrollLeft = 0; schedule(HOLD); });
})();
