// Runs before the page paints: apply the saved theme and font so there is no flash of the wrong one, and decide whether
// things move. Motion (the model's turn and the glyph field behind the page) is the person's saved choice (ml-motion),
// or else off when the system asks for reduced motion. data-motion on <html> is what the glyph field and the app read.
(function () {
  var r = document.documentElement, m = null;
  try {
    var t = localStorage.getItem('ml-theme'), f = localStorage.getItem('ml-font');
    m = localStorage.getItem('ml-motion');
    if (t && /^(kr-seoul|kr-gingham|kr-holo|kr-neon)$/.test(t)) r.dataset.theme = t;
    if (f && /^(dyslexic|atkinson)$/.test(f)) r.dataset.font = f;
  } catch (e) { /* storage blocked: defaults apply */ }
  r.dataset.motion = m === 'on' || m === 'off' ? m : (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
})();
