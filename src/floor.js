// The browser floor. This classic script runs after src/app.js in document order (both are deferred). If the module
// never ran (no module support, or a feature this browser cannot parse), app.js did not mark <html data-started>, and
// the page says so instead of sitting on "Loading…".
(function () {
  if (document.documentElement.getAttribute('data-started')) return;
  var f = document.getElementById('floor');
  if (f) f.hidden = false;
  // the periodic table is filled by the lab's script: without it the section is an empty grid that only scrolls
  var pt = document.getElementById('ptable-scroll');
  if (pt && pt.parentNode) pt.parentNode.hidden = true;
  // so are the Facts card and the version line, and the search, the viewer, its controls and the theme and font menus are
  // driven by it: each was an empty box or a control that did nothing (BUG-101). styles.css hides them under data-floor.
  document.documentElement.setAttribute('data-floor', '');
  var t = document.getElementById('title');
  if (t) t.textContent = 'Molecule Lab could not start';
})();
