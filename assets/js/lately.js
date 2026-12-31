/* Lately, read in the reader's moment: skeleton first, the .org feed
   when it answers, the build-time record when it does not. */
(function () {
  var list = document.querySelector('[data-lately]');
  if (!list) return;

  var API = location.hostname === 'josephfus.co'
    ? '/wp-activity'
    : 'https://josephfus.co/wp-activity';

  /* the .org feed arrives with its entities intact: decode once, then
     escape on the way into the page */
  var decoder = document.createElement('textarea');
  function decode(s) {
    decoder.innerHTML = String(s == null ? '' : s);
    return decoder.value;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Releases and the SVN sync that follows each one say the same
     thing as the work they ship; they are bookkeeping, not work. A
     release is titled for the branch it is cut from, main in one
     repository and trunk in another, so any branch counts, and so
     does a package named before the version. */
  var NOISE = [
    /^chore(?:\([^)]*\))?!?:\s*release\s+(?:\S+\s+)?v?\d/i,
    /^update to version \S+ from github$/i
  ];

  /* What was done, said plainly: no commit-type prefix, no pin. */
  function clean(s) {
    s = s.replace(/^[\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF\uFE0F\s]+/, '');
    s = s.replace(/^[a-z][\w-]*(?:\([^)]*\))?!?:\s+/, '');
    /* an apostrophe is an apostrophe, not a foot mark */
    s = s.replace(/(\w)'(\w)/g, '$1\u2019$2');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* the repository a line came from, read off its link */
  function repo(url) {
    var m = String(url || '').match(/^https:\/\/github\.com\/([^/]+\/[^/]+)/);
    return m ? m[1] : '';
  }

  function render(items) {
    /* First the lines worth reading: no bookkeeping, no line twice. */
    var seen = {};
    var lines = [];
    items.forEach(function (it) {
      /* Two shapes come back: a title with a verb phrase beside it, or
         the whole sentence in what with subject left empty. Keep only
         what it was done to; the verb is the same handful every day. */
      var subject = decode(it.subject).trim();
      var what = decode(it.what).trim();
      if (!subject) {
        var split = what.match(/^([^:]{3,60}):\s+([\s\S]+)$/);
        subject = split ? split[2] : what;
      }
      if (/plugins svn/i.test(what) || NOISE.some(function (re) { return re.test(subject); })) return;
      subject = clean(subject);
      /* an issue and the pull request that closes it share a title */
      var key = subject.toLowerCase().replace(/\u2026$/, '');
      if (!subject || seen[key]) return;
      seen[key] = 1;
      lines.push({ date: it.date || '', url: it.url, subject: subject, repo: repo(it.url) });
    });

    /* Then a day reads as one line per repository: the latest thing
       done there, and how much else that day, so a busy afternoon
       takes a line and the week still fits. */
    var groups = [];
    var at = {};
    lines.forEach(function (l) {
      var k = l.date + ' ' + (l.repo || l.url);
      if (at[k]) { at[k].more++; return; }
      at[k] = { first: l, more: 0 };
      groups.push(at[k]);
    });

    var html = '';
    var day = '';
    groups.slice(0, 12).forEach(function (g) {
      var l = g.first;
      var d = l.date ? new Date(l.date + 'T00:00:00') : null;
      var label = d && !isNaN(d) ? d.toLocaleDateString(document.documentElement.lang === 'uk' ? 'uk' : 'en-US', { month: 'short', day: 'numeric' }) : '';
      /* the day is written once, the way the archive writes a year once */
      if (label && label !== day) {
        day = label;
        html += '<li class="lately-day"><time datetime="' + esc(l.date) + '">' + esc(label) + '</time></li>';
      }
      var more = '';
      if (g.more && l.repo) {
        var q = encodeURIComponent('involves:josephfusco updated:' + l.date);
        more = ' <a class="lately-more" href="https://github.com/' + esc(l.repo) + '/issues?q=' + q + '">+' + g.more + '</a>';
      }
      html += '<li><span class="lately-line"><a href="' + esc(l.url) + '">' + esc(l.subject) + '</a>' + more + '</span></li>';
    });
    list.innerHTML = html;
    list.removeAttribute('aria-busy');
    fit();
  }

  /* In the margin the feed stands outside the page's flow, so the page
     cannot see how long it is. Tell it, or a long week runs past a
     short front page and into the signature. */
  function fit() {
    var section = list.closest('section');
    var wrap = section && section.parentNode;
    if (!wrap) return;
    wrap.style.minHeight = '';
    if (getComputedStyle(section).position !== 'absolute') return;
    wrap.style.minHeight = (section.offsetTop + section.offsetHeight) + 'px';
  }
  addEventListener('resize', fit, { passive: true });

  function fallback() {
    var el = document.getElementById('lately-fallback');
    if (!el) return;
    try { render(JSON.parse(el.textContent)); } catch (e) { /* skeleton stays */ }
  }

  /* The live relay keeps a short window; the build-time record keeps a
     long one. Take the live items first, then whatever the record has
     that the relay no longer does, so the feed is both fresh and deep. */
  function stored() {
    var el = document.getElementById('lately-fallback');
    if (!el) return [];
    try { return JSON.parse(el.textContent) || []; } catch (e) { return []; }
  }

  function merge(live) {
    var seen = {};
    var out = [];
    live.concat(stored()).forEach(function (it) {
      var key = it && (it.url || (it.date + it.what));
      if (!key || seen[key]) return;
      seen[key] = 1;
      out.push(it);
    });
    return out;
  }

  fetch(API)
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    .then(function (data) {
      var live = (data.items && data.items.length) ? data.items : [];
      var all = merge(live);
      if (all.length) render(all);
      else fallback();
    })
    .catch(fallback);
})();
