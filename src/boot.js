// Runs before the page paints: apply the saved theme and font so there is no flash of the wrong one.
(function () {
  try {
    var t = localStorage.getItem('ml-theme'), f = localStorage.getItem('ml-font'), r = document.documentElement;
    if (t && /^(kr-seoul|kr-gingham|kr-holo|kr-neon)$/.test(t)) r.dataset.theme = t;
    if (f && /^(dyslexic|atkinson)$/.test(f)) r.dataset.font = f;
  } catch (e) { /* storage blocked: defaults apply */ }
})();
