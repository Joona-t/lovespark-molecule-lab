// The statement pages (credits, privacy, accessibility): the theme and font menus, the same choices as the lab's
// (kept in this browser as ml-theme and ml-font; src/boot.js applies them before the page paints).
(function () {
  var root = document.documentElement, theme = document.getElementById('theme'), font = document.getElementById('font');
  var save = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: the choice lasts for this visit */ } };
  // Built-in only travels with the person (decision 1): while it is on (?pubchem=off in this page's address, or the
  // saved choice), every link to another page of this site carries ?pubchem=off, so "Back to Molecule Lab" keeps it.
  var off = /[?&]pubchem=off(&|$)/.test(location.search), stored = null;
  try { stored = localStorage.getItem('ml-pubchem'); } catch (e) { /* storage blocked: the address carries it */ }
  if (off) save('ml-pubchem', 'off');
  if (off || stored === 'off') {
    var links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute('href');
      if (/^([a-z][\w+.-]*:|\/\/|#)/i.test(h) || /[?&]pubchem=off(&|#|$)/.test(h)) continue;
      var cut = h.search(/[?#]/), path = cut < 0 ? h : h.slice(0, cut), rest = cut < 0 ? '' : h.slice(cut);
      var q = rest.charAt(0) === '?' ? rest.slice(1).split('#')[0] : '', hash = rest.indexOf('#') >= 0 ? rest.slice(rest.indexOf('#')) : '';
      links[i].setAttribute('href', path + '?' + (q ? q + '&' : '') + 'pubchem=off' + hash);
    }
  }
  if (!theme || !font) return;
  theme.value = root.dataset.theme || 'kr-seoul';
  font.value = root.dataset.font || '';
  theme.addEventListener('change', function () { root.dataset.theme = theme.value; save('ml-theme', theme.value); });
  font.addEventListener('change', function () { if (font.value) root.dataset.font = font.value; else delete root.dataset.font; save('ml-font', font.value); });
})();
