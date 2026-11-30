/* Presence: other readers of this page appear as birds on the wire,
   one each. Nobody's cursor is sent or drawn. Progressive enhancement:
   it fails silently without the relay. */
(function () {
  'use strict';

  /* The tab has presence too. Before a bird is assigned: static orange,
     gray when hidden. After: the favicon wears this tab's own bird color,
     dims when you step away, and flashes when someone new arrives. */
  var icon = document.querySelector('link[rel="icon"]');
  var iconStaticHome = icon ? icon.href : '';
  var iconStaticAway = iconStaticHome.replace('mark.svg', 'mark-away.svg');
  var selfColor = null;
  var iconFlashTimer = null;
  var MARK_RECTS = "<rect x='350' y='250' width='100' height='100'/><rect x='50' y='350' width='100' height='100'/><rect x='50' y='450' width='100' height='100'/><rect x='150' y='450' width='100' height='100'/><rect x='250' y='450' width='100' height='100'/><rect x='250' y='350' width='100' height='100'/><rect x='250' y='250' width='100' height='100'/><rect x='250' y='150' width='100' height='100'/><rect x='250' y='50' width='100' height='100'/><rect x='350' y='50' width='100' height='100'/><rect x='450' y='50' width='100' height='100'/>";

  function markURI(color, dim) {
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 600'><g fill='" + color + "'"
      + (dim ? " opacity='0.45'" : "") + ">" + MARK_RECTS + "</g></svg>";
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  function refreshIcon(flash) {
    if (!icon) return;
    if (!selfColor) {
      if (iconStaticAway !== iconStaticHome) icon.href = document.hidden ? iconStaticAway : iconStaticHome;
      return;
    }
    icon.href = markURI(selfColor, document.hidden && !flash);
  }

  function flashIcon() {
    if (!document.hidden) return;
    refreshIcon(true);
    clearTimeout(iconFlashTimer);
    iconFlashTimer = setTimeout(function () { refreshIcon(false); }, 3000);
  }

  document.addEventListener('visibilitychange', function () { refreshIcon(false); });

  /* ---- Presence layer ---- */
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Nothing here moves for a reader who has asked for stillness, or
     whose browser cannot hold the line open. The drawn specimens are
     not motion, though: the field guide, the far wire and the region
     picker still work, and everything after them is skipped. */
  var still = reduced || !('WebSocket' in window);

  /* Invisibility: a human off-switch. Respects Global Privacy Control. */
  /* Invisibility is automatic only: Global Privacy Control opts a
     reader out of the live relay, no toggle, no ceremony. The old
     manual off-switch key is cleared so nobody stays stuck. */
  var invisible = navigator.globalPrivacyControl === true;
  try { localStorage.removeItem('presence:off'); } catch (e) { /* fine */ }

  var DEV = (location.hostname === 'localhost' || location.hostname === '127.0.0.1');
  /* asked each time: the page can change without a load (riff.js) */
  function wsURL() {
    return (DEV ? 'ws://' + location.hostname + ':4001' : 'wss://' + location.host + '/ws')
      + '?path=' + encodeURIComponent(location.pathname);
  }

  var peers = new Map();
  var lastCountLabel = null;
  var ws = null;
  var retry = 0;
  var retryTimer = null;

  var wire = document.querySelector('[data-flock-stage]') || document.querySelector('.powerline');
    /* ---- The bird factory, regional edition ----
     The species on the wire are real wire birds of the reader's own
     region, told from the clock's timezone, which never leaves the
     machine. Two readers on different continents share the same room
     and each see it through their own window. Dials per species:
     puff, neck, tail, beak envelopes; share = how often it turns up,
     size relative to a pigeon, weight = pull on the wire, moves =
     its field-guide tell. */
  var REGIONS = {
    /* Every number is field data under square-root compression: sizes
       from true lengths relative to a rock pigeon, weights from true
       masses. Sizes stay under compression so the smallest birds
       remain readable; weights are TRUE mass ratios, because the
       wire is a scale and its cumulative load should be honest. A
       sparrow barely moves what a wood pigeon bends; the landing
       recoil still announces everyone. forked marks a forked tail,
       crest a crest (true is swept back, 'spike' stands up). stance
       is the angle the body is held at, head scales the head, bill is
       the bill's depth, arch the curve of its top edge, slope how far
       the forehead runs into it, tip the shape of the tail's end. fly
       is how the family crosses open air (see
       FLIGHT_STYLES); wary scales how close a cursor gets before the
       bird bolts, under 1 for the ones that live on our crumbs. */
    nae: [
      { name: 'Rock Pigeon',       share: 0.24, puff: [0.68, 0.9],  neck: [0.02, 0.08], tail: [0.75, 0.9],  beak: [0.85, 1.0],  size: [0.96, 1.03], weight: 1.0,  stance: 48, head: 0.84, bill: 0.3, slope: 0, arch: 0.1, fly: 'direct', wary: 0.7, moves: ['resettle', 'headBob', 'bob'] },
      { name: 'House Sparrow',     share: 0.16, puff: [0.62, 0.8],  neck: [0.0, 0.06],  tail: [0.8, 0.92],  beak: [0.78, 0.88], size: [0.67, 0.74], weight: 0.08, stance: 48, bill: 0.6, tip: 'notch', slope: 0.35, arch: 0.3, fly: 'bound', wary: 0.85, moves: ['turn', 'hop', 'bob', 'resettle'] },
      { name: 'American Robin',    share: 0.12, puff: [0.5, 0.62],  neck: [0.15, 0.25], tail: [0.85, 0.95], beak: [0.85, 0.95], size: [0.85, 0.92], weight: 0.23, stance: 56, bill: 0.36, slope: 0.45, arch: 0.14, fly: 'direct', moves: ['turn', 'bob', 'resettle'] },
      { name: 'Mourning Dove',     share: 0.12, puff: [0.42, 0.55], neck: [0.1, 0.18],  tail: [1.15, 1.3],  beak: [0.75, 0.85], size: [0.9, 0.97],  weight: 0.4,  stance: 50, head: 0.82, bill: 0.28, tip: 'point', slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'European Starling', share: 0.12, puff: [0.28, 0.4],  neck: [0.22, 0.32], tail: [0.6, 0.68],  beak: [1.1, 1.2],   size: [0.78, 0.85], weight: 0.23, stance: 50, bill: 0.3, slope: 0.75, arch: 0.08, fly: 'direct', moves: ['turn', 'bob', 'headBob'] },
      { name: 'American Crow',     share: 0.09, puff: [0.4, 0.52],  neck: [0.2, 0.3],   tail: [0.9, 1.0],   beak: [1.15, 1.25], size: [1.15, 1.22], weight: 1.34,  stance: 38, head: 1.05, bill: 0.62, slope: 0.8, arch: 0.3, fly: 'row', moves: ['turn', 'bob', 'resettle'] },
      { name: 'House Finch',       share: 0.08, puff: [0.55, 0.72], neck: [0.05, 0.12], tail: [0.85, 0.95], beak: [0.75, 0.85], size: [0.63, 0.7], weight: 0.06, stance: 48, bill: 0.6, tip: 'notch', slope: 0.35, arch: 0.3, fly: 'bound', moves: ['turn', 'hop', 'bob', 'resettle'] },
      { name: 'Blue Jay',          share: 0.04, puff: [0.38, 0.5],  neck: [0.2, 0.3],   tail: [1.15, 1.25], beak: [1.0, 1.1],   size: [0.9, 0.97], weight: 0.24, stance: 50, bill: 0.48, crest: true, slope: 0.5, arch: 0.22, fly: 'row', moves: ['turn', 'hop', 'bob'] },
      { name: 'Eastern Kingbird',  share: 0.03, puff: [0.3, 0.42],  neck: [0.35, 0.45], tail: [0.9, 1.0],   beak: [0.95, 1.05], size: [0.78, 0.85], weight: 0.11, stance: 63, head: 1.12, bill: 0.4, slope: 0.4, arch: 0.12, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
    ],
    nac: [
      { name: 'Mourning Dove',             share: 0.2,  puff: [0.42, 0.55], neck: [0.1, 0.18],  tail: [1.15, 1.3],  beak: [0.75, 0.85], size: [0.9, 0.97],  weight: 0.4,  stance: 50, head: 0.82, bill: 0.28, tip: 'point', slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Red-winged Blackbird',      share: 0.18, puff: [0.4, 0.52],  neck: [0.18, 0.28], tail: [0.95, 1.05], beak: [0.95, 1.05], size: [0.79, 0.86], weight: 0.18,  stance: 50, bill: 0.4, slope: 0.7, arch: 0.12, fly: 'direct', moves: ['turn', 'bob', 'resettle'] },
      { name: 'House Sparrow',             share: 0.16, puff: [0.62, 0.8],  neck: [0.0, 0.06],  tail: [0.8, 0.92],  beak: [0.78, 0.88], size: [0.67, 0.74], weight: 0.08, stance: 48, bill: 0.6, tip: 'notch', slope: 0.35, arch: 0.3, fly: 'bound', wary: 0.85, moves: ['turn', 'hop', 'bob', 'resettle'] },
      { name: 'Common Grackle',            share: 0.14, puff: [0.35, 0.47], neck: [0.2, 0.3],   tail: [1.15, 1.25], beak: [1.05, 1.15], size: [0.93, 1.0], weight: 0.33, stance: 50, bill: 0.4, slope: 0.7, arch: 0.12, fly: 'direct', moves: ['turn', 'bob', 'headBob'] },
      { name: 'Western Kingbird',          share: 0.12, puff: [0.32, 0.44], neck: [0.3, 0.4],   tail: [0.95, 1.05], beak: [0.95, 1.05], size: [0.79, 0.86], weight: 0.11, stance: 63, head: 1.12, bill: 0.4, slope: 0.4, arch: 0.12, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
      { name: 'Eurasian Collared-Dove',    share: 0.12, puff: [0.42, 0.55], neck: [0.1, 0.18],  tail: [1.1, 1.25],  beak: [0.75, 0.85], size: [0.94, 1.0],  weight: 0.67, stance: 50, head: 0.82, bill: 0.28, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Scissor-tailed Flycatcher', share: 0.08, puff: [0.3, 0.42],  neck: [0.28, 0.38], tail: [2.2, 2.3],   beak: [0.9, 1.0],   size: [0.98, 1.05], weight: 0.12, stance: 63, head: 1.12, bill: 0.4, forked: true, slope: 0.4, arch: 0.12, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
    ],
    naw: [
      { name: 'House Finch',            share: 0.18, puff: [0.55, 0.72], neck: [0.05, 0.12], tail: [0.85, 0.95], beak: [0.75, 0.85], size: [0.63, 0.7], weight: 0.06, stance: 48, bill: 0.6, tip: 'notch', slope: 0.35, arch: 0.3, fly: 'bound', moves: ['turn', 'hop', 'bob', 'resettle'] },
      { name: 'Mourning Dove',          share: 0.18, puff: [0.42, 0.55], neck: [0.1, 0.18],  tail: [1.15, 1.3],  beak: [0.75, 0.85], size: [0.9, 0.97],  weight: 0.4,  stance: 50, head: 0.82, bill: 0.28, tip: 'point', slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: "Brewer's Blackbird",     share: 0.16, puff: [0.35, 0.47], neck: [0.2, 0.3],   tail: [0.95, 1.05], beak: [0.9, 1.0],   size: [0.81, 0.88], weight: 0.18, stance: 50, bill: 0.4, slope: 0.7, arch: 0.12, fly: 'direct', moves: ['turn', 'headBob', 'bob'] },
      { name: 'Black Phoebe',           share: 0.14, puff: [0.35, 0.45], neck: [0.25, 0.35], tail: [1.0, 1.1],   beak: [0.85, 0.95], size: [0.69, 0.76], weight: 0.05, stance: 63, head: 1.12, bill: 0.4, slope: 0.4, arch: 0.12, fly: 'flutter', moves: ['tailPump', 'sally', 'turn', 'tailPump'] },
      { name: 'Western Kingbird',       share: 0.12, puff: [0.32, 0.44], neck: [0.3, 0.4],   tail: [0.95, 1.05], beak: [0.95, 1.05], size: [0.79, 0.86], weight: 0.11, stance: 63, head: 1.12, bill: 0.4, slope: 0.4, arch: 0.12, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
      { name: 'Eurasian Collared-Dove', share: 0.12, puff: [0.42, 0.55], neck: [0.1, 0.18],  tail: [1.1, 1.25],  beak: [0.75, 0.85], size: [0.94, 1.0],  weight: 0.67, stance: 50, head: 0.82, bill: 0.28, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'California Scrub-Jay',   share: 0.1,  puff: [0.35, 0.47], neck: [0.2, 0.3],   tail: [1.2, 1.3],   beak: [1.0, 1.1],   size: [0.92, 0.99], weight: 0.23, stance: 50, bill: 0.48, slope: 0.5, arch: 0.22, fly: 'row', moves: ['turn', 'hop', 'bob'] },
    ],
    mx: [
      { name: 'Great-tailed Grackle', share: 0.22, puff: [0.35, 0.47], neck: [0.22, 0.32], tail: [1.25, 1.3],  beak: [1.1, 1.2],   size: [1.1, 1.18],  weight: 0.67, stance: 50, bill: 0.4, slope: 0.7, arch: 0.12, fly: 'direct', moves: ['turn', 'bob', 'headBob'] },
      { name: 'White-winged Dove',    share: 0.18, puff: [0.45, 0.58], neck: [0.08, 0.16], tail: [1.0, 1.1],   beak: [0.75, 0.85], size: [0.92, 0.99], weight: 0.44,  stance: 50, head: 0.82, bill: 0.28, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Inca Dove',            share: 0.16, puff: [0.45, 0.58], neck: [0.08, 0.16], tail: [1.1, 1.2],   beak: [0.72, 0.82], size: [0.76, 0.83], weight: 0.13, stance: 50, head: 0.82, bill: 0.28, tip: 'point', slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Great Kiskadee',       share: 0.16, puff: [0.45, 0.55], neck: [0.28, 0.38], tail: [0.9, 1.0],   beak: [1.05, 1.15], size: [0.81, 0.88], weight: 0.18,  stance: 60, head: 1.15, bill: 0.5, slope: 0.5, arch: 0.26, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
      { name: 'Tropical Kingbird',    share: 0.14, puff: [0.32, 0.44], neck: [0.3, 0.4],   tail: [0.95, 1.05], beak: [0.95, 1.05], size: [0.79, 0.86], weight: 0.11, stance: 63, head: 1.12, bill: 0.4, slope: 0.4, arch: 0.12, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
      { name: 'Social Flycatcher',    share: 0.14, puff: [0.4, 0.5],   neck: [0.25, 0.35], tail: [0.95, 1.05], beak: [0.9, 1.0],   size: [0.69, 0.76], weight: 0.07, stance: 63, head: 1.12, bill: 0.4, slope: 0.4, arch: 0.12, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
    ],
    eu: [
      { name: 'Common Wood Pigeon', share: 0.26, puff: [0.75, 0.95], neck: [0.0, 0.06],  tail: [0.8, 0.95],  beak: [0.85, 0.95], size: [1.11, 1.18], weight: 1.4, stance: 48, head: 0.84, bill: 0.3, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'bob'] },
      { name: 'House Sparrow',      share: 0.2,  puff: [0.62, 0.8],  neck: [0.0, 0.06],  tail: [0.8, 0.92],  beak: [0.78, 0.88], size: [0.67, 0.74], weight: 0.08, stance: 48, bill: 0.6, tip: 'notch', slope: 0.35, arch: 0.3, fly: 'bound', wary: 0.85, moves: ['turn', 'hop', 'bob', 'resettle'] },
      { name: 'Collared Dove',      share: 0.18, puff: [0.42, 0.55], neck: [0.1, 0.18],  tail: [1.1, 1.25],  beak: [0.75, 0.85], size: [0.94, 1.0],  weight: 0.67,  stance: 50, head: 0.82, bill: 0.28, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Common Starling',    share: 0.16, puff: [0.28, 0.4],  neck: [0.22, 0.32], tail: [0.6, 0.68],  beak: [1.1, 1.2],   size: [0.78, 0.85], weight: 0.23,  stance: 50, bill: 0.3, slope: 0.75, arch: 0.08, fly: 'direct', moves: ['turn', 'bob', 'headBob'] },
      { name: 'Barn Swallow',       share: 0.12, puff: [0.3, 0.4],   neck: [0.0, 0.06],  tail: [1.25, 1.3],  beak: [0.6, 0.7],   size: [0.71, 0.79], weight: 0.05, stance: 52, head: 0.95, bill: 0.25, forked: true, slope: 0.3, arch: 0.1, fly: 'swoop', moves: ['resettle', 'turn'] },
      { name: 'White Wagtail',      share: 0.08, puff: [0.28, 0.38], neck: [0.15, 0.25], tail: [1.2, 1.3],   beak: [0.7, 0.8],   size: [0.71, 0.79], weight: 0.06, stance: 40, bill: 0.28, slope: 0.5, arch: 0.08, fly: 'bound', moves: ['tailPump', 'turn', 'tailPump'] },
    ],
    as: [
      { name: 'Eurasian Tree Sparrow', share: 0.24, puff: [0.62, 0.8],  neck: [0.0, 0.06],  tail: [0.8, 0.92],  beak: [0.78, 0.86], size: [0.63, 0.7], weight: 0.06, stance: 48, bill: 0.6, tip: 'notch', slope: 0.35, arch: 0.3, fly: 'bound', moves: ['turn', 'hop', 'bob', 'resettle'] },
      { name: 'Rock Pigeon',           share: 0.2,  puff: [0.68, 0.9],  neck: [0.02, 0.08], tail: [0.75, 0.9],  beak: [0.85, 1.0],  size: [0.96, 1.03], weight: 1.0,  stance: 48, head: 0.84, bill: 0.3, slope: 0, arch: 0.1, fly: 'direct', wary: 0.7, moves: ['resettle', 'headBob', 'bob'] },
      { name: 'Spotted Dove',          share: 0.18, puff: [0.45, 0.58], neck: [0.08, 0.16], tail: [1.1, 1.25],  beak: [0.75, 0.85], size: [0.93, 1.0], weight: 0.46, stance: 50, head: 0.82, bill: 0.28, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Common Myna',           share: 0.16, puff: [0.4, 0.52],  neck: [0.25, 0.35], tail: [0.75, 0.85], beak: [1.0, 1.1],   size: [0.83, 0.9], weight: 0.34,  stance: 50, bill: 0.3, slope: 0.75, arch: 0.08, fly: 'direct', moves: ['turn', 'bob', 'headBob'] },
      { name: 'Black Drongo',          share: 0.14, puff: [0.28, 0.38], neck: [0.2, 0.3],   tail: [1.25, 1.3],  beak: [0.85, 0.95], size: [0.92, 0.99], weight: 0.14, stance: 60, bill: 0.42, forked: true, slope: 0.5, arch: 0.2, fly: 'flutter', moves: ['tailPump', 'sally', 'turn', 'resettle'] },
      { name: 'Barn Swallow',          share: 0.08, puff: [0.3, 0.4],   neck: [0.0, 0.06],  tail: [1.25, 1.3],  beak: [0.6, 0.7],   size: [0.71, 0.79], weight: 0.05, stance: 52, head: 0.95, bill: 0.25, forked: true, slope: 0.3, arch: 0.1, fly: 'swoop', moves: ['resettle', 'turn'] },
    ],
    af: [
      { name: 'Laughing Dove',       share: 0.22, puff: [0.45, 0.58], neck: [0.08, 0.16], tail: [1.05, 1.2],  beak: [0.72, 0.82], size: [0.83, 0.9],  weight: 0.33, stance: 50, head: 0.82, bill: 0.28, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Speckled Pigeon',     share: 0.18, puff: [0.68, 0.88], neck: [0.02, 0.08], tail: [0.78, 0.9],  beak: [0.85, 0.95], size: [0.98, 1.05], weight: 1.0, stance: 48, head: 0.84, bill: 0.3, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'bob'] },
      { name: 'Cape Sparrow',        share: 0.18, puff: [0.62, 0.8],  neck: [0.0, 0.06],  tail: [0.8, 0.92],  beak: [0.78, 0.86], size: [0.63, 0.7],  weight: 0.09, stance: 48, bill: 0.6, tip: 'notch', slope: 0.35, arch: 0.3, fly: 'bound', moves: ['turn', 'hop', 'bob', 'resettle'] },
      { name: 'Red-winged Starling', share: 0.14, puff: [0.32, 0.44], neck: [0.2, 0.3],   tail: [0.95, 1.1],  beak: [1.0, 1.1],   size: [0.92, 0.99], weight: 0.37, stance: 50, bill: 0.3, slope: 0.75, arch: 0.08, fly: 'direct', moves: ['turn', 'bob', 'headBob'] },
      { name: 'Fork-tailed Drongo',  share: 0.14, puff: [0.28, 0.38], neck: [0.2, 0.3],   tail: [1.25, 1.3],  beak: [0.85, 0.95], size: [0.83, 0.9],  weight: 0.15, stance: 60, bill: 0.42, forked: true, slope: 0.5, arch: 0.2, fly: 'flutter', moves: ['tailPump', 'sally', 'turn', 'resettle'] },
      { name: 'Southern Fiscal',       share: 0.14, puff: [0.35, 0.45], neck: [0.3, 0.4],   tail: [1.0, 1.15],  beak: [1.0, 1.1],   size: [0.81, 0.88], weight: 0.11, stance: 63, head: 1.12, bill: 0.4, slope: 0.5, arch: 0.26, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
    ],
    oc: [
      { name: 'Crested Pigeon', share: 0.22, puff: [0.6, 0.8],   neck: [0.05, 0.12], tail: [0.95, 1.1],  beak: [0.75, 0.85], size: [0.98, 1.05], weight: 0.57,  stance: 48, head: 0.84, bill: 0.3, crest: 'spike', slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'bob'] },
      { name: 'Willie Wagtail', share: 0.2,  puff: [0.3, 0.4],   neck: [0.15, 0.25], tail: [1.25, 1.3],  beak: [0.8, 0.9],   size: [0.76, 0.83], weight: 0.06, stance: 40, bill: 0.28, slope: 0.5, arch: 0.08, fly: 'flutter', moves: ['tailPump', 'sally', 'turn', 'tailPump'] },
      { name: 'Magpie-lark',    share: 0.16, puff: [0.35, 0.45], neck: [0.25, 0.35], tail: [1.0, 1.15],  beak: [0.95, 1.05], size: [0.9, 0.97], weight: 0.26, bill: 0.35, slope: 0.45, arch: 0.14, fly: 'row', moves: ['turn', 'bob', 'headBob'] },
      { name: 'Spotted Dove',   share: 0.16, puff: [0.45, 0.58], neck: [0.08, 0.16], tail: [1.1, 1.25],  beak: [0.75, 0.85], size: [0.93, 1.0], weight: 0.46, stance: 50, head: 0.82, bill: 0.28, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Noisy Miner',    share: 0.14, puff: [0.4, 0.5],   neck: [0.2, 0.3],   tail: [1.0, 1.1],   beak: [0.95, 1.05], size: [0.87, 0.94], weight: 0.19, bill: 0.35, slope: 0.45, arch: 0.14, fly: 'direct', moves: ['turn', 'hop', 'bob'] },
      { name: 'Welcome Swallow', share: 0.12, puff: [0.3, 0.4],  neck: [0.0, 0.06],  tail: [1.2, 1.3],   beak: [0.6, 0.7],   size: [0.63, 0.7],  weight: 0.05, stance: 52, head: 0.95, bill: 0.25, forked: true, slope: 0.3, arch: 0.1, fly: 'swoop', moves: ['resettle', 'turn'] },
    ],
    sa: [
      { name: 'Eared Dove',                share: 0.22, puff: [0.45, 0.58], neck: [0.08, 0.16], tail: [1.0, 1.15],  beak: [0.72, 0.82], size: [0.83, 0.9], weight: 0.32,  stance: 50, head: 0.82, bill: 0.28, slope: 0, arch: 0.1, fly: 'direct', moves: ['resettle', 'headBob', 'resettle'] },
      { name: 'Rock Pigeon',               share: 0.18, puff: [0.68, 0.9],  neck: [0.02, 0.08], tail: [0.75, 0.9],  beak: [0.85, 1.0],  size: [0.96, 1.03], weight: 1.0,  stance: 48, head: 0.84, bill: 0.3, slope: 0, arch: 0.1, fly: 'direct', wary: 0.7, moves: ['resettle', 'headBob', 'bob'] },
      { name: 'Rufous-collared Sparrow',   share: 0.18, puff: [0.55, 0.72], neck: [0.05, 0.12], tail: [0.9, 1.0],   beak: [0.75, 0.85], size: [0.65, 0.72], weight: 0.06, stance: 48, bill: 0.6, tip: 'notch', slope: 0.35, arch: 0.3, fly: 'bound', moves: ['turn', 'hop', 'bob', 'resettle'] },
      { name: 'Great Kiskadee',            share: 0.16, puff: [0.45, 0.55], neck: [0.28, 0.38], tail: [0.9, 1.0],   beak: [1.05, 1.15], size: [0.81, 0.88], weight: 0.18, stance: 60, head: 1.15, bill: 0.5, slope: 0.5, arch: 0.26, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
      { name: 'Tropical Kingbird',         share: 0.14, puff: [0.32, 0.44], neck: [0.3, 0.4],   tail: [0.95, 1.05], beak: [0.95, 1.05], size: [0.79, 0.86], weight: 0.11, stance: 63, head: 1.12, bill: 0.4, slope: 0.4, arch: 0.12, fly: 'flutter', moves: ['turn', 'sally', 'resettle', 'turn'] },
      { name: 'Chalk-browed Mockingbird',  share: 0.12, puff: [0.35, 0.47], neck: [0.15, 0.25], tail: [1.2, 1.3],   beak: [0.9, 1.0],   size: [0.83, 0.9],  weight: 0.18, stance: 52, bill: 0.32, slope: 0.45, arch: 0.14, fly: 'flutter', moves: ['tailPump', 'turn', 'resettle'] },
    ],
  };

  var SA_TZ = /^America\/(Argentina|Sao_Paulo|Bahia|Fortaleza|Recife|Manaus|Belem|Bogota|Lima|Santiago|Caracas|Montevideo|Asuncion|La_Paz|Guayaquil|Cuiaba|Campo_Grande|Boa_Vista|Porto_Velho|Rio_Branco|Maceio|Santarem|Araguaina|Punta_Arenas|Cayenne|Paramaribo|Guyana|Noronha)/;
  var MX_TZ = /^America\/(Mexico_City|Monterrey|Merida|Cancun|Matamoros|Ojinaga|Chihuahua|Hermosillo|Mazatlan|Bahia_Banderas|Tijuana|Guatemala|Tegucigalpa|Managua|Costa_Rica|Panama|El_Salvador|Belize|Havana|Santo_Domingo|Puerto_Rico|Jamaica|Port-au-Prince|Cayman|Guadeloupe|Martinique|Barbados|Grand_Turk|Nassau)/;
  var NAW_TZ = /^America\/(Los_Angeles|Vancouver|Phoenix|Denver|Edmonton|Boise|Whitehorse|Dawson|Fort_Nelson|Inuvik|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak)/;
  var NAC_TZ = /^America\/(Chicago|Winnipeg|Regina|Swift_Current|North_Dakota|Menominee|Rankin_Inlet|Resolute)/;

  function regionForTZ(tz) {
    if (!tz) return 'nae';
    if (tz.indexOf('Europe/') === 0) return 'eu';
    if (/^Pacific\/(Honolulu|Johnston|Midway|Wake)/.test(tz)) return 'naw';
    if (tz.indexOf('Australia/') === 0 || tz.indexOf('Pacific/') === 0) return 'oc';
    if (tz.indexOf('Atlantic/') === 0) return 'eu';
    if (tz.indexOf('Africa/') === 0) return 'af';
    if (tz.indexOf('Asia/') === 0 || tz.indexOf('Indian/') === 0) return 'as';
    if (SA_TZ.test(tz)) return 'sa';
    if (MX_TZ.test(tz)) return 'mx';
    if (NAW_TZ.test(tz)) return 'naw';
    if (NAC_TZ.test(tz)) return 'nac';
    return 'nae';
  }

  /* Where to read more: Cornell's guide covers North America; the
     rest of the world goes to Wikipedia's exact-match jump */
  function speciesURL(name) {
    var key = regionOverride || regionForTZ(TZ);
    if (key === 'nae' || key === 'nac' || key === 'naw') {
      return 'https://www.allaboutbirds.org/guide/' + name.replace(/'/g, '').replace(/ /g, '_');
    }
    return 'https://en.wikipedia.org/wiki/Special:Search?go=Go&search=' + encodeURIComponent(name);
  }

  var TZ = '';
  try { TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* default region */ }
  var REGION_KEY = 'birds:region';
  var regionOverride = null;
  try { regionOverride = localStorage.getItem(REGION_KEY); } catch (e) { /* fine */ }
  if (!regionOverride || !REGIONS[regionOverride]) regionOverride = null;
  var SPECIES = REGIONS[regionOverride || regionForTZ(TZ)];
  function pickSpecies(r) {
    var roll = r(), acc = 0;
    for (var i = 0; i < SPECIES.length; i++) {
      acc += SPECIES[i].share;
      if (roll < acc) return SPECIES[i];
    }
    return SPECIES[0];
  }
  function makeBorb(rng, species) {
    var r = rng || Math.random;
    var sp = species || pickSpecies(r);
    function dial(range) { return range[0] + r() * (range[1] - range[0]); }
    var p = dial(sp.puff);
    var n = dial(sp.neck);
    var t = dial(sp.tail);
    var b = dial(sp.beak);
    function f(v) { return Math.round(v * 100) / 100; }
    function poly(pts) {
      return '<path d="M' + pts.map(function (q) { return f(q[0]) + ' ' + f(q[1]); }).join(' L') + ' Z"/>';
    }
    /* A perched bird is a body held at an angle, a head on a neck, a
       bill, a tail that carries the line of the back down past the
       wire, and two legs. stance is that angle in degrees: a crow
       sits low and level, a kingbird bolt upright. Everything is laid
       out along the body's own axis, so a change of stance swings the
       whole bird, not just its back. */
    var s = (sp.stance != null ? sp.stance : 42 + n * 45) * Math.PI / 180;
    var ux = Math.cos(s), uy = -Math.sin(s);       /* along the body, toward the head */
    var dx = -Math.sin(s), dy = -Math.cos(s);      /* across it, toward the back */
    var cx = 7.2, cy = 9.05;
    var len = 3.3;                                 /* half the body's length */
    var girth = 1.7 + p * 0.9;                     /* half its depth */
    /* the body is an egg, not an oval: deep through the chest, drawn in
       toward the rump, and fuller below than along the back */
    var bodyPts = [];
    for (var bi = 0; bi < 40; bi++) {
      var th = bi / 40 * Math.PI * 2;
      var along = len * Math.cos(th);
      var across = girth * Math.sin(th) * (1 + 0.24 * Math.cos(th)) * (Math.sin(th) < 0 ? 1.1 : 0.92);
      bodyPts.push([cx + ux * along + dx * across, cy + uy * along + dy * across]);
    }

    var headR = (1.6 - p * 0.22) * (sp.head || 1);
    var reach = len * 0.82 + n * 1.2;
    var hx = cx + ux * reach + 0.35, hy = cy + uy * reach;

    /* bill: beak is its length, bill its depth at the base. A seed
       cracker's is short and deep, a starling's long and fine. */
    var billL = 1.25 * b, billD = sp.bill || 0.42;
    var bx = hx + headR * 0.5, topY = hy - billD - 0.1, tipX = hx + headR + billL, tipY = hy + 0.15;
    /* the top of a bill is an arc, not a ruled line: arch is how much.
       A crow's or a finch's is strongly curved, a starling's nearly straight. */
    var arch = sp.arch != null ? sp.arch : 0.18;
    var bill = '<path d="M' + f(bx) + ' ' + f(topY)
      + ' Q' + f((bx + tipX) / 2 + billL * 0.12) + ' ' + f((topY + tipY) / 2 - billL * arch) + ' ' + f(tipX) + ' ' + f(tipY)
      + ' L' + f(bx) + ' ' + f(hy + billD + 0.2) + ' Z"/>';
    /* slope is how far the forehead runs down into the bill: a crow or
       a starling has one long line from crown to tip, a dove's round
       head stops short and the bill starts under it. */
    var slope = sp.slope != null ? sp.slope : 0.3;
    var reachK = 0.2 + 0.5 * slope;
    var brow = slope ? poly([
      [hx + headR * 0.35, hy - headR * 0.94],
      [bx + (tipX - bx) * reachK, topY + (tipY - topY) * reachK - billL * arch * 0.5],
      [bx, topY + 0.2],
    ]) : '';

    /* tail: drawn from the rump along the body's line, drooping a
       little. tip is its end: square, point (doves), notch (finches),
       or the deep fork that forked already marks. */
    var st = s + 10 * Math.PI / 180;
    var vx = -Math.cos(st), vy = Math.sin(st);
    var qx = Math.sin(st), qy = Math.cos(st);
    var rx = cx - ux * len * 0.7, ry = cy - uy * len * 0.7;
    var tailL = 2 + t * 2.7;
    var tip = sp.forked ? 'fork' : (sp.tip || 'square');
    var baseW = 0.56, tipW = tip === 'point' ? 0.12 : tip === 'fork' ? 0.95 : 0.64;
    var ex = rx + vx * tailL, ey = ry + vy * tailL;
    var tailPts = [[rx + qx * baseW, ry + qy * baseW], [rx - qx * baseW, ry - qy * baseW], [ex - qx * tipW, ey - qy * tipW]];
    if (tip === 'notch' || tip === 'fork') {
      var cut = tip === 'fork' ? tailL * 0.5 : 0.55;
      tailPts.push([ex - vx * cut, ey - vy * cut]);
    }
    tailPts.push([ex + qx * tipW, ey + qy * tipW]);

    /* the folded wing shows only where its tip overruns the rump */
    var wing = poly([
      [cx + ux * len * 0.3 + dx * girth * 0.8, cy + uy * len * 0.3 + dy * girth * 0.8],
      [cx - ux * len * 1.3 + dx * girth * 0.12, cy - uy * len * 1.3 + dy * girth * 0.12],
      [cx - ux * len * 0.5 - dx * girth * 0.3, cy - uy * len * 0.5 - dy * girth * 0.3],
    ]);

    /* crest: swept back off the crown (jays), or one thin spike
       standing straight up (the crested pigeon) */
    var crest = '';
    if (sp.crest === 'spike') {
      crest = poly([[hx - 0.3, hy - headR * 0.85], [hx - 0.05, hy - headR - 2.1], [hx + 0.3, hy - headR * 0.9]]);
    } else if (sp.crest) {
      crest = poly([[hx + headR * 0.25, hy - headR * 0.95], [hx - headR * 0.95 - 0.8, hy - headR - 0.75], [hx - headR * 0.9, hy + headR * 0.2]]);
    }

    var neck = '<path d="M' + f(cx + ux * len * 0.35) + ' ' + f(cy + uy * len * 0.35) + ' L' + f(hx) + ' ' + f(hy)
      + '" fill="none" stroke="currentColor" stroke-width="' + f(headR * 1.9) + '"/>';
    /* two legs to the wire, and the toes that hold it */
    /* they start inside the body, so however it is held they are attached */
    var legs = '<path d="M' + f(cx + 0.5) + ' ' + f(cy + 0.6) + ' L' + f(cx + 0.35) + ' 12.55 M' + f(cx + 1) + ' ' + f(cy + 0.6)
      + ' L' + f(cx + 1.05) + ' 12.55 M' + f(cx - 0.05) + ' 12.55 L' + f(cx + 1.4) + ' 12.55" fill="none" stroke="currentColor" stroke-width="0.36" stroke-linecap="round"/>';

    return {
      /* drawn at a working size, then grown from the feet to fill the frame */
      svg: '<svg viewBox="0 0 15 13" fill="currentColor" aria-hidden="true" style="overflow:visible">'
        + '<g transform="translate(' + f(cx + 0.65) + ' 12.55) scale(1.22) translate(' + f(-cx - 0.65) + ' -12.55)">'
        + poly(tailPts) + wing
        + poly(bodyPts)
        + neck + '<circle cx="' + f(hx) + '" cy="' + f(hy) + '" r="' + f(headR) + '"/>' + bill + brow + crest + legs + '</g></svg>',
      species: sp,
      size: dial(sp.size),
    };
  }

  var BIRD_BASE = 1.6; /* display scale: 15x13 viewBox to ~24x21px */

  /* In the air a bird is still itself: the same body, bill, tail and
     crest, seen from the side, with the near wing drawn three ways.
     Up and down alternate like a sprite; out is the wing held for a
     glide. The wing is the family's: long and swept for a swallow,
     broad and blunt for a crow, short and round for a sparrow. */
  var WINGS = {
    direct:  { span: 6,   chord: 2.9, sweep: 1.2, blunt: 0 },
    bound:   { span: 4.6, chord: 2.7, sweep: 0.7, blunt: 0.7 },
    swoop:   { span: 7.2, chord: 1.9, sweep: 2.6, blunt: 0 },
    row:     { span: 6.4, chord: 3.6, sweep: 0.7, blunt: 1.4 },
    flutter: { span: 5.2, chord: 2.8, sweep: 1,   blunt: 0.4 },
  };

  function flightSVG(sp) {
    sp = sp || SPECIES[0];
    function mid(range) { return (range[0] + range[1]) / 2; }
    function f(v) { return Math.round(v * 100) / 100; }
    function poly(pts) {
      return '<path d="M' + pts.map(function (q) { return f(q[0]) + ' ' + f(q[1]); }).join(' L') + ' Z"/>';
    }
    var p = mid(sp.puff), t = mid(sp.tail), b = mid(sp.beak);
    var w = WINGS[sp.fly] || WINGS.flutter;
    var cx = 7.4, cy = 6.6, len = 2.4, girth = 0.85 + p * 0.45;
    var headR = (1.2 - p * 0.15) * (sp.head || 1);
    var hx = cx + len + headR * 0.3, hy = cy - 0.3;
    var billD = (sp.bill || 0.42) * 0.8, billL = 1.1 * b;
    var bill = poly([[hx + headR * 0.5, hy - billD], [hx + headR + billL, hy + 0.1], [hx + headR * 0.5, hy + billD + 0.1]]);

    /* the tail trails level behind, spread a little wider than at rest */
    var tx = cx - len * 0.8, ty = cy + 0.05, tailL = 1.4 + t * 1.9;
    var tip = sp.forked ? 'fork' : (sp.tip || 'square');
    var tipW = tip === 'point' ? 0.12 : tip === 'fork' ? 1.05 : 0.8;
    var tailPts = [[tx, ty - 0.5], [tx - tailL, ty - tipW + 0.1]];
    if (tip === 'notch' || tip === 'fork') tailPts.push([tx - tailL + (tip === 'fork' ? tailL * 0.55 : 0.5), ty + 0.1]);
    tailPts.push([tx - tailL, ty + tipW + 0.1], [tx, ty + 0.5]);

    var crest = '';
    if (sp.crest === 'spike') {
      crest = poly([[hx - 0.3, hy - headR * 0.8], [hx - 0.9, hy - headR - 1.5], [hx + 0.2, hy - headR * 0.9]]);
    } else if (sp.crest) {
      crest = poly([[hx + headR * 0.2, hy - headR * 0.95], [hx - headR - 1.1, hy - headR * 0.9], [hx - headR * 0.8, hy + headR * 0.2]]);
    }

    /* one wing, from its two roots on the back to a tip */
    var fx = cx + 1.1, fy = cy - 0.3, rx = fx - Math.min(w.chord, 2.8), ry = cy - 0.1;
    function wing(cls, tx2, ty2) {
      var d = 'M' + f(fx) + ' ' + f(fy)
        + ' Q' + f((fx + tx2) / 2 + 0.7) + ' ' + f((fy + ty2) / 2) + ' ' + f(tx2) + ' ' + f(ty2)
        + (w.blunt ? ' L' + f(tx2 - w.blunt) + ' ' + f(ty2 + (ty2 < cy ? 0.25 : -0.25)) : '')
        + ' Q' + f((rx + tx2) / 2 - w.chord * 0.3) + ' ' + f((ry + ty2) / 2) + ' ' + f(rx) + ' ' + f(ry) + ' Z';
      return '<path class="' + cls + '" d="' + d + '"/>';
    }

    /* grown about its middle to the size it has on the wire */
    return '<svg viewBox="0 0 15 13" fill="currentColor" aria-hidden="true" style="overflow:visible">'
      + '<g transform="translate(' + cx + ' ' + cy + ') scale(1.22) translate(' + (-cx) + ' ' + (-cy) + ')">'
      + poly(tailPts)
      + '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + len + '" ry="' + f(girth) + '"/>'
      + '<circle cx="' + f(hx) + '" cy="' + f(hy) + '" r="' + f(headR) + '"/>' + bill + crest
      + wing('w-up', cx + 0.3 - w.sweep, cy - 0.3 - w.span)
      + wing('w-down', cx + 0.5 - w.sweep * 0.6, cy + w.span * 0.8)
      + wing('w-out', cx - 1.2 - w.sweep * 1.3, cy - 1 - w.span * 0.2)
      + '</g></svg>';
  }

  /* The wire: flat at rest, flexed by the weight of whoever perches */
  /* perBird is sag per pigeon-weight; lighter species pull less */
  /* Sag saturates instead of clamping: every added gram still bends
     the wire a little, but the curve approaches a limit, so a full
     flock never folds the masthead in half. */
  /* y=10 puts the wire one baseline unit (28px) below the masthead row,
     which centers the nameplate exactly between viewport top and wire */
  var WIRE_GEOM = { y: 10, scale: 2.8, minSag: 0.6, maxSag: 6.5, halfLoad: 1.6 };
  var wirePathEl = wire ? wire.querySelector('.wire-svg path') : null;
  var currentSag = WIRE_GEOM.minSag;

  function setSag() {
    var load = 0;
    flock.forEach(function (b) { if (!b.flown) load += (b.weight || 1); });
    var span = WIRE_GEOM.maxSag - WIRE_GEOM.minSag;
    currentSag = WIRE_GEOM.minSag + span * (1 - Math.exp(-load / WIRE_GEOM.halfLoad));
    drawWire();
    placeBirds();
  }

  /* A hand on the wire. Whoever takes hold of it pulls it out of its
     sag at the point they took, up or down, and no further than a wire
     gives. t is where along the span; pull is how far, in wire units. */
  var WIRE_PULL = { range: 4.2, limit: 2.4 };
  var held = null;
  var wireGrip = null;

  /* The wire is one curve with one control point. At rest it hangs
     under the middle of the span; held, it leans toward the hand. */
  function wireControl(grip) {
    var g = grip || held;
    var c = { x: 50, y: WIRE_GEOM.y + currentSag };
    if (g) {
      c.x = 50 + (g.t * 100 - 50) * 0.8;
      /* a curve passes half as far as its control point is moved */
      c.y += g.pull * 2;
    }
    return c;
  }

  function wirePath(grip) {
    var c = wireControl(grip);
    return 'path("M0 ' + WIRE_GEOM.y + ' Q ' + c.x.toFixed(2) + ' ' + c.y.toFixed(2) + ' 100 ' + WIRE_GEOM.y + '")';
  }

  /* how high the wire stands at a point along the span, in wire units */
  function wireHeight(t, grip) {
    var c = wireControl(grip);
    var x = t * 100;
    var a = 100 - 2 * c.x;
    var u = Math.abs(a) < 0.001 ? x / 100 : (-2 * c.x + Math.sqrt(4 * c.x * c.x + 4 * a * x)) / (2 * a);
    return WIRE_GEOM.y + 2 * u * (1 - u) * (c.y - WIRE_GEOM.y);
  }

  function drawWire() {
    if (!wirePathEl) return;
    var d = wirePath();
    wirePathEl.style.d = d;
    if (wireGrip) wireGrip.style.d = d;
  }

  function placeBirds() {
    flock.forEach(function (b) {
      if (b.flown || !b.el || b.slot == null) return;
      var pt = curvePoint(b.slot);
      b.el.style.left = pt.left + '%';
      b.el.style.top = (pt.top + b.topAdj) + 'px';
    });
  }

  function wireUnit() {
    var box = wirePathEl ? wirePathEl.ownerSVGElement.getBoundingClientRect().height : 0;
    return box ? box / 20 : WIRE_GEOM.scale;
  }

  /* Let go, and the wire swings back through its rest and settles,
     each swing smaller than the last. The birds ride it. */
  var WIRE_SWING = [1, -0.56, 0.31, -0.17, 0.08, 0];
  function releaseWire() {
    if (!held) return;
    var was = { t: held.t, pull: held.pull };
    held = null;
    wire.classList.remove('held', 'at-limit');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || Math.abs(was.pull) < 0.15) {
      drawWire();
      placeBirds();
      return;
    }
    var swings = WIRE_SWING.map(function (k, i) {
      /* as it settles, the bend drifts back under the middle of the span */
      var back = i / (WIRE_SWING.length - 1);
      return { t: was.t + (0.5 - was.t) * back, pull: was.pull * k };
    });
    var timing = { duration: 620 + Math.abs(was.pull) * 110, easing: 'ease-out' };
    var paths = swings.map(function (s) { return { d: wirePath(s) }; });
    drawWire();
    wirePathEl.animate(paths, timing);
    if (wireGrip) wireGrip.animate(paths, timing);
    var unit = wireUnit();
    wire.classList.add('swinging');
    flock.forEach(function (b) {
      if (b.flown || !b.el || b.slot == null) return;
      var rest = wireHeight(b.slot, null);
      b.el.animate(swings.map(function (s) {
        return { transform: 'translateY(' + ((wireHeight(b.slot, s) - rest) * unit).toFixed(2) + 'px)' };
      }), timing);
    });
    placeBirds();
    setTimeout(function () { wire.classList.remove('swinging'); }, timing.duration);
  }

  /* The wire can be taken hold of with a mouse or a pen. A finger on a
     phone is scrolling the page, and is left to. */
  function offerWire() {
    if (!wirePathEl || wireGrip) return;
    wireGrip = wirePathEl.cloneNode(false);
    wireGrip.setAttribute('class', 'wire-grip');
    wireGrip.setAttribute('stroke', 'transparent');
    wireGrip.setAttribute('stroke-width', '18');
    wirePathEl.parentNode.appendChild(wireGrip);
    wireGrip.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      var box = wirePathEl.ownerSVGElement.getBoundingClientRect();
      held = {
        t: Math.max(0.08, Math.min(0.92, (e.clientX - box.left) / box.width)),
        from: e.clientY,
        unit: box.height / 20,
        pull: 0
      };
      wireGrip.setPointerCapture(e.pointerId);
      wire.classList.add('held');
      e.preventDefault();
    });
    wireGrip.addEventListener('pointermove', function (e) {
      if (!held) return;
      var want = (e.clientY - held.from) / held.unit;
      /* it gives easily at first and then hardly at all */
      held.pull = WIRE_PULL.range * Math.tanh(want / WIRE_PULL.range);
      wire.classList.toggle('at-limit', Math.abs(want) > WIRE_PULL.range * WIRE_PULL.limit);
      drawWire();
      placeBirds();
    });
    wireGrip.addEventListener('pointerup', releaseWire);
    wireGrip.addEventListener('pointercancel', releaseWire);
    wireGrip.addEventListener('lostpointercapture', releaseWire);
  }
  offerWire();

  /* The trees at the foot of the page go through their year under a
     hand. Coming near a tree leafs it out; how near is handed to the
     stylesheet as --near, from 0 to 1, tree by tree, and only ever
     rises. Dragging across a tree with the button held turns it to
     autumn. The stylesheet does the painting. */
  (function () {
    var trees = [].slice.call(document.querySelectorAll('[data-tree]'));
    if (!trees.length || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var forest = document.querySelector('.grove');
    var queued = false;
    var at = null;
    function measure() {
      queued = false;
      /* the forest is at the foot of the page; until it is on screen
         there is nothing to measure */
      if (forest && forest.getBoundingClientRect().top > window.innerHeight + 600) return;
      trees = trees.filter(function (tree) {
        var r = tree.getBoundingClientRect();
        if (!r.width || r.top > window.innerHeight || r.bottom < 0) return true;
        var dx = at.x - (r.left + r.width / 2);
        var dy = at.y - (r.top + r.height * 0.55);
        var reach = Math.max(r.width, r.height, 150);
        var near = Math.max(0, Math.min(1, 1.35 - Math.sqrt(dx * dx + dy * dy) / (reach * 1.6)));
        if (near > (tree.nearest || 0)) {
          tree.nearest = near;
          tree.style.setProperty('--near', near.toFixed(3));
        }
        if (near >= 0.5) tree.classList.add('leafed');
        if (at.held && near >= 0.8) {
          tree.nearest = 1;
          tree.style.setProperty('--near', '1');
          tree.classList.add('leafed', 'fallen');
          return false;
        }
        return true;
      });
    }
    document.addEventListener('pointermove', function (e) {
      if (!trees.length || e.pointerType === 'touch') return;
      at = { x: e.clientX, y: e.clientY, held: (e.buttons & 1) === 1 };
      if (!queued) {
        queued = true;
        requestAnimationFrame(measure);
      }
    }, { passive: true });
  })();

  /* Flight styles as data: [progress, fx, fy, rotate, opacity, scale].
     Every flight opens with the crouch: birds push off before they rise. */
  var FLIGHTS = [
    /* burst-climb, bobbing */
    [[0, 0, 0, 0, 1, 1], [0.07, 0.01, -0.025, 0, 1, 1.05],
     [0.2, 0.14, 0.5, 0.5, 1, 1], [0.38, 0.32, 0.68, 1, 1, 0.96],
     [0.56, 0.52, 0.62, 1, 1, 0.9], [0.75, 0.74, 0.95, 1, 0.9, 0.82],
     [1, 1, 1.15, 1, 0, 0.7]],
    /* the pigeon move: crouch, drop off the wire, swoop away */
    [[0, 0, 0, 0, 1, 1], [0.07, 0.01, -0.02, 0, 1, 1.05],
     [0.2, 0.09, -0.17, -0.6, 1, 1], [0.4, 0.32, -0.04, 0, 1, 0.95],
     [0.6, 0.58, 0.52, 1, 1, 0.86], [0.8, 0.8, 0.78, 1, 0.9, 0.78],
     [1, 1, 1, 1, 0, 0.68]],
    /* straight and level: up off the wire and gone */
    [[0, 0, 0, 0, 1, 1], [0.07, 0.01, -0.02, 0, 1, 1.05],
     [0.22, 0.16, 0.34, 0.6, 1, 1], [0.5, 0.46, 0.6, 1, 1, 0.92],
     [0.78, 0.76, 0.76, 1, 0.9, 0.82], [1, 1, 0.86, 1, 0, 0.7]],
    /* bounding: a burst of beats, a dip on closed wings, another burst */
    [[0, 0, 0, 0, 1, 1], [0.07, 0.01, -0.025, 0, 1, 1.05],
     [0.22, 0.16, 0.46, 0.4, 1, 1], [0.36, 0.3, 0.32, 1.3, 1, 0.97],
     [0.52, 0.48, 0.78, 0.5, 1, 0.92], [0.66, 0.63, 0.62, 1.3, 1, 0.87],
     [0.82, 0.81, 1.02, 0.6, 0.9, 0.8], [1, 1, 0.94, 1, 0, 0.7]],
    /* the swallow's line: off the wire downward, then one long rising arc */
    [[0, 0, 0, 0, 1, 1], [0.06, 0.01, -0.02, 0, 1, 1.04],
     [0.2, 0.12, -0.3, -1, 1, 1], [0.42, 0.38, -0.24, -0.2, 1, 0.96],
     [0.66, 0.66, 0.3, 0.9, 1, 0.88], [0.84, 0.85, 0.74, 1.1, 0.9, 0.8],
     [1, 1, 1.05, 1, 0, 0.7]],
    /* rowing: a shallow, unhurried climb on deep beats */
    [[0, 0, 0, 0, 1, 1], [0.09, 0.01, -0.03, 0, 1, 1.05],
     [0.26, 0.15, 0.2, 0.4, 1, 1], [0.5, 0.42, 0.44, 0.8, 1, 0.95],
     [0.75, 0.71, 0.68, 1, 0.9, 0.86], [1, 1, 0.86, 1, 0, 0.74]],
  ];

  /* How each family crosses open air. paths index FLIGHTS; reach and
     lift scale the distance covered, pace the time it takes, flap the
     wingbeat. hold is what the wings do between beats: pigeons and
     doves never stop flapping, finches and sparrows close up and dip,
     swallows hang on open wings, crows and jays row with a glide, and
     the flycatchers flutter on shallow, quick beats. */
  var FLIGHT_STYLES = {
    direct:  { paths: [1, 2], reach: 1.15, lift: 0.85, pace: 0.85, flap: 1,    hold: 'none' },
    bound:   { paths: [3],    reach: 1,    lift: 1,    pace: 1,    flap: 1,    hold: 'tuck' },
    swoop:   { paths: [4],    reach: 1.3,  lift: 1,    pace: 1.15, flap: 1.1,  hold: 'soar' },
    row:     { paths: [5],    reach: 1,    lift: 0.8,  pace: 1.2,  flap: 1.3,  hold: 'glide' },
    flutter: { paths: [0],    reach: 0.9,  lift: 1,    pace: 1,    flap: 0.8,  hold: 'none' },
  };

  function flightStyle(bird) {
    return FLIGHT_STYLES[bird.fly] || FLIGHT_STYLES.flutter;
  }

  /* Wingbeat slows with the cube root of mass, which is roughly what
     it does in life: a sparrow whirrs, a pigeon claps, a crow rows. */
  function flapMs(bird) {
    var ms = 150 * Math.pow(bird.weight || 0.4, 1 / 3) * flightStyle(bird).flap;
    return Math.round(Math.max(70, Math.min(230, ms)));
  }

  /* heavy birds labor through the air; light ones flick across it */
  function heftOf(bird) {
    return Math.max(0.5, Math.min(1.9, Math.sqrt((bird.weight || 0.4) / 0.3)));
  }

  /* Static specimens anywhere in the page hydrate a named species:
     data-species is an index into SPECIES, drawn deterministically */
  function hydrateSpecimens() {
    /* The legend is generated from the roster, however many species
       a region carries */
    document.querySelectorAll('[data-legend]').forEach(function (box) {
      /* A plate reads largest to smallest, so the scale is the first
         thing you see */
      var order = SPECIES.map(function (sp, i) { return i; }).sort(function (a, b) {
        return (SPECIES[b].size[0] + SPECIES[b].size[1]) - (SPECIES[a].size[0] + SPECIES[a].size[1]);
      });
      var html = '';
      for (var oi = 0; oi < order.length; oi++) {
        var li = order[oi];
        var nm = SPECIES[li].name;
        html += '<figure><span class="legend-perch"><span class="wire-bird" data-species="' + li
          + '"></span></span><figcaption><a href="' + speciesURL(nm)
          + '" target="_blank" rel="noopener">' + nm + '</a></figcaption></figure>';
      }
      box.innerHTML = html;
    });
    document.querySelectorAll('[data-species]').forEach(function (el) {
      var i = parseInt(el.getAttribute('data-species'), 10) || 0;
      var sp = SPECIES[i % SPECIES.length];
      var born = makeBorb(seedFrom('specimen:' + i), sp);
      el.innerHTML = born.svg;
      el.title = sp.name;
      if (el.hasAttribute('data-inline')) return;
      /* On the wire, sizes stay compressed so the smallest bird is
         still hoverable. On the plate, where showing scale is the
         whole job, the compression is undone and the birds stand in
         true proportion: a crow really is three finches long. */
      var scale = born.size * BIRD_BASE;
      if (el.closest('.bird-legend')) scale = born.size * born.size * BIRD_BASE * 1.25;
      el.style.width = Math.round(15 * scale) + 'px';
      el.style.height = Math.round(13 * scale) + 'px';
      /* on the wire a bird is centred on its perch; on the plate every
         bird starts at the same edge so the lengths compare at a glance */
      el.style.marginLeft = el.closest('.bird-legend') ? '0' : -Math.round(15 * scale / 2) + 'px';
    });
  }
  hydrateSpecimens();

  /* The region is choosable: preview another field guide, and keep
     it for the whole site until you come back to local */
  function reflectRegionSelect(key) {
    var home = regionForTZ(TZ);
    document.querySelectorAll('.region-select').forEach(function (el) {
      el.value = key || home;
    });
  }

  function applyRegion(key) {
    /* choosing your own region is not an override; it is coming home,
       so the clock keeps deciding if you travel */
    if (key === regionForTZ(TZ)) key = null;
    try {
      if (key) localStorage.setItem(REGION_KEY, key);
      else localStorage.removeItem(REGION_KEY);
    } catch (e) { /* fine */ }
    SPECIES = REGIONS[key] || REGIONS[regionForTZ(TZ)];
    if (still) {
      /* no flock to send off: only the drawn specimens change */
      hydrateSpecimens();
      reflectRegionSelect(key);
      return;
    }
    clearBirdIds();
    /* the old flock leaves the way birds leave, and the new one
       flies in behind it */
    var keys = [];
    flock.forEach(function (b, k) {
      keys.push(k);
      if (!b.flown && b.el) flyAway(b, Math.random() < 0.5 ? -1 : 1);
    });
    setTimeout(function () {
      keys.forEach(function (k) { removePigeon(k); });
      keys.forEach(function (k) { addPigeon(k); });
    }, 750);
    hydrateSpecimens();
    reflectRegionSelect(key);
  }

  document.querySelectorAll('.region-select').forEach(function (el) {
    el.addEventListener('change', function () {
      applyRegion(el.value || null);
    });
    /* "your region" says which one it resolved to, so the claim is
       checkable at a glance */
    /* nothing to relabel: every option is a real region now */
  });
  reflectRegionSelect(regionOverride);

  /* a page brought in without a load (riff.js) has specimens of its own */
  document.addEventListener('site:page', hydrateSpecimens);

  if (still) return;

  /* Seeded randomness: each page keeps its own regulars */
  function seedFrom(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 15), h | 1);
      h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
      return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* The flock is not the cursors. Pigeons are the room's census:
     one per reader present, you included, perched where birds perch.
     Cursors stay human; pigeons stay birds. */
  var flock = new Map();
  var SLOTS = (function () {
    var base = [0.14, 0.21, 0.29, 0.44, 0.57, 0.69, 0.8, 0.88, 0.36, 0.63, 0.75, 0.25];
    var r = seedFrom('slots:' + location.pathname);
    for (var i = base.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tmp = base[i]; base[i] = base[j]; base[j] = tmp;
    }
    return base;
  })();
  var slotCursor = 0;
  var navigatingAway = false;

  function curvePoint(t) {
    var y = wireHeight(t);
    /* the wire is drawn in a 20-unit box stretched to whatever height
       its stage has (56px in the masthead, 44px on the watching page),
       so the perch is measured, not assumed */
    var box = wirePathEl ? wirePathEl.ownerSVGElement.getBoundingClientRect().height : 0;
    var scale = box ? box / 20 : WIRE_GEOM.scale;
    return { left: t * 100, top: y * scale - 19.5 };
  }

  function addPigeon(key) {
    if (!wire || flock.has(key)) return;
    var idx = slotCursor++;
    /* wire birds keep individual distance; take the next free perch */
    var taken = [];
    flock.forEach(function (b) { if (b.slot != null) taken.push(b.slot); });
    /* the distance is a bird's width, so it is wider on a narrow wire */
    var need = Math.max(0.075, 34 / (wire.getBoundingClientRect().width || 1200));
    var slot = null;
    for (var si = 0; si < SLOTS.length; si++) {
      var cand = SLOTS[(idx + si) % SLOTS.length];
      var clear = true;
      for (var ti = 0; ti < taken.length; ti++) {
        if (Math.abs(taken[ti] - cand) < need) { clear = false; break; }
      }
      if (clear) { slot = cand; break; }
    }
    if (slot == null) {
      /* every regular perch is crowded: land in the middle of the
         widest stretch of wire still open, never on another bird */
      var edges = [0.06].concat(taken.slice().sort(function (a, b) { return a - b; }), [0.94]);
      var widest = 0;
      slot = SLOTS[idx % SLOTS.length];
      for (var ei = 1; ei < edges.length; ei++) {
        if (edges[ei] - edges[ei - 1] > widest) {
          widest = edges[ei] - edges[ei - 1];
          slot = (edges[ei] + edges[ei - 1]) / 2;
        }
      }
    }
    /* the perch number leads the seed: with the path first, neighbouring
       perches drew the same few species in the same order */
    var rng = seedFrom((idx % SLOTS.length) + ':' + location.pathname);
    var el = document.createElement('span');
    el.className = 'wire-bird';
    var born = makeBorb(rng);
    var markup = born.svg;
    el.innerHTML = markup;
    var scale = born.size * BIRD_BASE;
    el.style.width = Math.round(15 * scale) + 'px';
    el.style.height = Math.round(13 * scale) + 'px';
    var svgEl = el.querySelector('svg');
    var flip = rng() < 0.45;
    if (flip) svgEl.style.transform = 'scaleX(-1)';
    var pt = curvePoint(slot);
    el.style.left = pt.left + '%';
    el.style.top = (pt.top + (21 - Math.round(13 * scale))) + 'px';
    wire.appendChild(el);
    /* temperament comes with the species: doves sit, phoebes pump, sparrows hop */
    var moves = born.species.moves.map(function (k) { return MICRO[k]; });
    el.style.transformOrigin = '50% 100%';
    var bird = { el: el, svgEl: svgEl, scale: scale, markup: markup, flip: flip, slot: slot, topAdj: (21 - Math.round(13 * scale)), moves: moves, weight: born.species.weight, species: born.species, fly: born.species.fly, wary: born.species.wary || 1, flown: false, returnTimer: null };
    flock.set(key, bird);
    bird.name = born.species.name;
    /* the regulars fly home when you arrive */
    bird.flown = true;
    el.style.visibility = 'hidden';
    setTimeout(function () { arrive(bird, Math.random() < 0.5 ? -1 : 1); }, Math.random() * 700);
  }

  function removePigeon(key) {
    var b = flock.get(key);
    if (!b) return;
    clearTimeout(b.returnTimer);
    if (b.el) b.el.remove();
    flock.delete(key);
    setSag();
  }

  var WIRE_RECOIL = [
    { transform: 'translateY(0)' }, { transform: 'translateY(2.5px)' },
    { transform: 'translateY(-1.5px)' }, { transform: 'translateY(0.8px)' },
    { transform: 'translateY(0)' },
  ];

  /* What the wings do between beats, by family. at and span are
     fractions of the flight as flown from the wire; an arrival is the
     same flight reversed, so its holds are mirrored. */
  function scheduleHolds(el, dur, hold, reversed) {
    function during(cls, at, span) {
      var start = reversed ? 1 - at - span : at;
      setTimeout(function () {
        el.classList.add(cls);
        setTimeout(function () { el.classList.remove(cls); }, dur * span);
      }, dur * start);
    }
    if (hold === 'tuck') {
      /* the dips of a bounding flight are flown on closed wings */
      during('tuck', 0.27, 0.11);
      during('tuck', 0.57, 0.11);
    } else if (hold === 'soar') {
      during('glide', 0.3, 0.38);
    } else if (hold === 'glide' && dur >= 680) {
      /* flap-flap-flap, wings out, flap-flap */
      during('glide', 0.38 + Math.random() * 0.15, (180 + Math.random() * 140) / dur);
    }
  }

  function bounceWire(mass) {
    /* the wire answers in proportion to what left or landed on it */
    var amp = Math.max(0.35, Math.min(2.2, Math.sqrt((mass || 0.4) / 0.4)));
    var dur = Math.round(520 + amp * 180);
    var frames = WIRE_RECOIL.map(function (f) {
      var px = parseFloat(f.transform.replace(/[^0-9.-]/g, '')) || 0;
      return { transform: 'translateY(' + (px * amp).toFixed(2) + 'px)' };
    });
    var w = wire && wire.querySelector('.wire-svg');
    if (w) w.animate(frames, { duration: dur, easing: 'ease-out' });
    /* everything perched rides the same oscillation, labels included */
    flock.forEach(function (b) {
      if (!b.flown && b.el) b.el.animate(frames, { duration: dur, easing: 'ease-out' });
    });
    /* a label is centred on its bird by a transform of its own, so
       its bounce has to carry that centring or it jumps sideways */
    var tagFrames = frames.map(function (f) { return { transform: 'translateX(-50%) ' + f.transform }; });
    idTags.forEach(function (t) {
      if (t.el) t.el.animate(tagFrames, { duration: dur, easing: 'ease-out' });
    });
  }

  function flyAway(bird, dir) {
    if (bird.flown || !bird.el) return;
    bird.flown = true;
    var el = bird.el;
    bird.lastDir = dir;
    setTimeout(setSag, 120);
    bounceWire(bird.weight);
    var flip = dir < 0 ? 'scaleX(-1)' : '';
    el.innerHTML = flightSVG(bird.species);
    bird.svgEl = el.querySelector('svg');
    bird.svgEl.style.transform = flip;
    el.classList.add('airborne');
    el.style.setProperty('--flapms', flapMs(bird) + 'ms');
    /* anticipation: a glance the way it is about to go */
    if (bird.svgEl) {
      bird.svgEl.animate(
        [{ rotate: '0deg' }, { rotate: (dir * -7) + 'deg' }, { rotate: '0deg' }],
        { duration: 190, easing: 'ease-out' }
      );
    }
    var style = flightStyle(bird);
    var heft = heftOf(bird);
    var fx = dir * (160 + Math.random() * 280) / heft * style.reach;
    var fy = -(90 + Math.random() * 130) / Math.sqrt(heft) * style.lift;
    var fr = dir * (6 + Math.random() * 12);
    var dur = (620 + Math.random() * 320) * (0.8 + heft * 0.28) * style.pace;
    var frames = FLIGHTS[style.paths[Math.floor(Math.random() * style.paths.length)]].map(function (f) {
      return {
        offset: f[0],
        transform: 'translate(' + fx * f[1] + 'px,' + fy * f[2] + 'px) rotate(' + fr * f[3] + 'deg) scale(' + f[5] + ')',
        opacity: f[4],
      };
    });
    bounceWire();
    scheduleHolds(el, dur, style.hold, false);
    var flight = el.animate(frames, { duration: dur, easing: 'cubic-bezier(0.18, 0.65, 0.45, 1)', fill: 'forwards' });
    flight.finished.then(function () {
      flight.cancel();
      el.classList.remove('airborne');
      el.style.visibility = 'hidden';
      bird.returnTimer = setTimeout(function () {
        arrive(bird, bird.lastDir || 1);
      }, 9000 + Math.random() * 16000);
    }).catch(function () { /* removed mid-flight */ });
  }

  /* An arrival is a takeoff reversed: in from the side it left,
     wings beating, decelerating into the perch. The wire takes the weight. */
  function arrive(bird, side) {
    if (!bird.el) return;
    var el = bird.el;
    /* the same family flight, flown toward the wire */
    var style = flightStyle(bird);
    var heft = heftOf(bird);
    var fx = side * (160 + Math.random() * 240) * style.reach;
    var fy = -(90 + Math.random() * 120) * style.lift;
    var fr = -side * (6 + Math.random() * 10);
    var dur = (700 + Math.random() * 260) * (0.8 + heft * 0.28) * style.pace;
    el.innerHTML = flightSVG(bird.species);
    bird.svgEl = el.querySelector('svg');
    var flip = side > 0 ? 'scaleX(-1)' : '';
    bird.svgEl.style.transform = flip;
    el.classList.add('airborne');
    el.style.setProperty('--flapms', flapMs(bird) + 'ms');
    el.style.visibility = '';
    var frames = FLIGHTS[style.paths[Math.floor(Math.random() * style.paths.length)]].slice().reverse().map(function (f) {
      return {
        offset: Math.round((1 - f[0]) * 100) / 100,
        transform: 'translate(' + fx * f[1] + 'px,' + fy * f[2] + 'px) rotate(' + fr * f[3] + 'deg) scale(' + f[5] + ')',
        opacity: f[4],
      };
    });
    var flight = el.animate(frames, { duration: dur, easing: 'cubic-bezier(0.3, 0.55, 0.3, 1)', fill: 'backwards' });
    scheduleHolds(el, dur, style.hold, true);
    /* the flare: nose up just before the wire */
    setTimeout(function () {
      if (bird.svgEl) {
        bird.svgEl.animate(
          [{ transform: flip + ' rotate(0deg)' }, { transform: flip + ' rotate(' + (side * 14) + 'deg)' }, { transform: flip + ' rotate(0deg)' }],
          { duration: dur * 0.3, easing: 'ease-out' }
        );
      }
    }, dur * 0.68);
    flight.finished.then(function () {
      flight.cancel();
      el.classList.remove('airborne');
      el.innerHTML = bird.markup;
      bird.svgEl = el.querySelector('svg');
      bird.svgEl.style.transform = flip;
      bird.flown = false;
      bounceWire(bird.weight);
      setSag();
      /* follow-through: the body keeps going a moment, then settles */
      bird.svgEl.animate(
        [{ rotate: (side * -7) + 'deg' }, { rotate: (side * 3) + 'deg' }, { rotate: '0deg' }],
        { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
      announceBird(bird);
    }).catch(function () { /* removed mid-arrival */ });
  }

  /* The Merlin moment: arriving birds identify themselves. A second
     of the same species increments a count rather than stacking a
     duplicate, and labels step down a row instead of colliding. */
  var idTags = [];
  var ID_LIFE = 2600;

  function dropTag(tag) {
    var i = idTags.indexOf(tag);
    if (i > -1) idTags.splice(i, 1);
    if (tag.el) tag.el.remove();
  }

  function clearBirdIds() {
    idTags.slice().forEach(function (t) { clearTimeout(t.timer); dropTag(t); });
  }

  /* A label keeps inside the wire's own width, so a name at either
     end is never cut by the edge of a narrow screen, and steps down
     until it clears the ones already up. Run again whenever a label
     grows, since a count can widen it into its neighbour. */
  function settleTag(tag) {
    var el = tag.el;
    el.style.marginLeft = '0';
    var box = wire.getBoundingClientRect();
    var rect = el.getBoundingClientRect();
    var nudge = 0;
    if (rect.left < box.left + 6) nudge = box.left + 6 - rect.left;
    else if (rect.right > box.right - 6) nudge = box.right - 6 - rect.right;
    if (nudge) {
      el.style.marginLeft = nudge + 'px';
      rect = el.getBoundingClientRect();
    }
    var moved = true;
    while (moved && tag.row < 4) {
      moved = false;
      for (var j = 0; j < idTags.length; j++) {
        var o = idTags[j];
        if (o === tag || o.row !== tag.row) continue;
        var or = o.el.getBoundingClientRect();
        if (rect.left < or.right + 8 && or.left < rect.right + 8) {
          tag.row++;
          el.style.top = (40 + tag.row * 15) + 'px';
          moved = true;
          break;
        }
      }
    }
  }

  function announceBird(bird) {
    if (!wire || !bird.name || !bird.el) return;
    for (var i = 0; i < idTags.length; i++) {
      if (idTags[i].name === bird.name) {
        var t = idTags[i];
        t.count++;
        t.el.textContent = t.name + ' \u00d7' + t.count;
        t.el.style.animation = 'none';
        void t.el.offsetWidth;
        t.el.style.animation = '';
        settleTag(t);
        clearTimeout(t.timer);
        t.timer = setTimeout(function () { dropTag(t); }, ID_LIFE);
        return;
      }
    }
    var el = document.createElement('span');
    el.className = 'bird-id';
    el.textContent = bird.name;
    el.style.left = (bird.slot * 100) + '%';
    wire.appendChild(el);
    var tag = { el: el, name: bird.name, count: 1, row: 0 };
    idTags.push(tag);
    settleTag(tag);
    tag.timer = setTimeout(function () { dropTag(tag); }, ID_LIFE);
  }

  /* One wind over the whole wire. It turns slowly, gusts rarely, and
     every bird leans into the same air, which is what makes a row of
     them read as one scene instead of several sprites. */
  function startWind() {
    if (!wire) return;
    var phase = 0;
    function breathe() {
      phase += 0.7 + Math.random() * 0.6;
      var w = Math.sin(phase) * 0.6 + Math.sin(phase * 0.37) * 0.4;
      wire.style.setProperty('--wind', w.toFixed(2));
      setTimeout(breathe, 2600 + Math.random() * 2600);
    }
    breathe();
    function gust() {
      setTimeout(function () {
        if (!document.hidden) {
          wire.classList.add('gust');
          setTimeout(function () { wire.classList.remove('gust'); }, 1400);
        }
        gust();
      }, 24000 + Math.random() * 40000);
    }
    gust();
  }

  /* Perched birds live a little: a turn, a bob, a resettle. Rare and small. */
  var MICRO = {
    turn: function (bird) {
      bird.el.animate(
        [{ translate: '0 0' }, { translate: '0 -3px' }, { translate: '0 0' }],
        { duration: 200, easing: 'ease-out' }
      );
      setTimeout(function () {
        bird.flip = !bird.flip;
        if (bird.svgEl) bird.svgEl.style.transform = bird.flip ? 'scaleX(-1)' : '';
      }, 100);
    },
    bob: function (bird) {
      bird.el.animate(
        [{ translate: '0 0' }, { translate: '0 1.5px' }, { translate: '0 0' }],
        { duration: 280, easing: 'ease-in-out' }
      );
    },
    resettle: function (bird) {
      bird.el.animate(
        [{ scale: '1 1' }, { scale: '1.05 0.93' }, { scale: '0.98 1.03' }, { scale: '1 1' }],
        { duration: 340, easing: 'ease-in-out' }
      );
    },
    /* the wagtail and drongo tell: quick tail pumps from the feet */
    tailPump: function (bird) {
      bird.el.animate(
        [{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '2deg' }, { rotate: '-4deg' }, { rotate: '0deg' }],
        { duration: 420, easing: 'ease-in-out' }
      );
    },
    /* the pigeon walk, in place: pigeons, doves, and the birds that
       walk rather than hop (starlings, grackles, mynas) */
    headBob: function (bird) {
      bird.el.animate(
        [{ translate: '0 0' }, { translate: '1.5px 0.8px' }, { translate: '0 0' },
         { translate: '1.5px 0.8px' }, { translate: '0 0' }],
        { duration: 540, easing: 'ease-in-out' }
      );
    },
    /* sparrows, finches and jays do not walk: two quick hops along
       the wire and back */
    hop: function (bird) {
      var step = (bird.flip ? -1 : 1) * 3;
      bird.el.animate(
        [{ translate: '0 0' }, { translate: (step / 2) + 'px -3px' }, { translate: step + 'px 0' },
         { translate: step + 'px 0' }, { translate: (step / 2) + 'px -3px' }, { translate: '0 0' }],
        { duration: 460, easing: 'ease-out' }
      );
    },
    /* the flycatcher tell: out after something, and back to the same perch */
    sally: function (bird) { sally(bird); },
  };

  /* A sally is a short loop flown from the perch: out the way the
     bird was facing, a turn at the catch, and home again. The wire
     feels it leave and feels it land. */
  function sally(bird) {
    if (bird.flown || !bird.el) return;
    bird.flown = true;
    var el = bird.el;
    var dir = bird.flip ? -1 : 1;
    var ox = dir * (46 + Math.random() * 44);
    var oy = -(26 + Math.random() * 30);
    var dur = 900 + Math.random() * 300;
    el.innerHTML = flightSVG(bird.species);
    bird.svgEl = el.querySelector('svg');
    bird.svgEl.style.transform = dir < 0 ? 'scaleX(-1)' : '';
    el.classList.add('airborne');
    el.style.setProperty('--flapms', flapMs(bird) + 'ms');
    setTimeout(setSag, 120);
    bounceWire(bird.weight);
    /* the turn at the far end of the loop */
    var turn = setTimeout(function () {
      if (bird.svgEl) bird.svgEl.style.transform = dir < 0 ? '' : 'scaleX(-1)';
    }, dur * 0.5);
    var flight = el.animate([
      { offset: 0, transform: 'translate(0px,0px) rotate(0deg)' },
      { offset: 0.08, transform: 'translate(0px,1.5px) rotate(0deg)' },
      { offset: 0.3, transform: 'translate(' + ox * 0.6 + 'px,' + oy * 0.8 + 'px) rotate(' + (dir * -10) + 'deg)' },
      { offset: 0.5, transform: 'translate(' + ox + 'px,' + oy + 'px) rotate(0deg)' },
      { offset: 0.72, transform: 'translate(' + ox * 0.55 + 'px,' + oy * 0.45 + 'px) rotate(' + (dir * -8) + 'deg)' },
      { offset: 1, transform: 'translate(0px,0px) rotate(0deg)' },
    ], { duration: dur, easing: 'cubic-bezier(0.4, 0.1, 0.4, 1)' });
    flight.finished.then(function () {
      el.classList.remove('airborne');
      el.innerHTML = bird.markup;
      bird.svgEl = el.querySelector('svg');
      /* it lands facing the way it flew home */
      bird.flip = dir > 0;
      bird.svgEl.style.transform = bird.flip ? 'scaleX(-1)' : '';
      bird.flown = false;
      bounceWire(bird.weight);
      setSag();
    }).catch(function () { clearTimeout(turn); /* removed mid-sally */ });
  }

  setInterval(function () {
    if (document.hidden) return;
    var perched = [];
    flock.forEach(function (b) { if (!b.flown && b.el) perched.push(b); });
    /* after dusk they roost: still on the wire, but far less restless */
    var hour = new Date().getHours();
    var roosting = hour >= 20 || hour < 5;
    if (!perched.length || Math.random() < (roosting ? 0.85 : 0.5)) return;
    var bird = perched[Math.floor(Math.random() * perched.length)];
    var set = bird.moves || [MICRO.bob];
    set[Math.floor(Math.random() * set.length)](bird);
  }, 7500);

  /* A cursor that comes too close disturbs the bird */
  /* Alarm is contagious. A bird that bolts takes its neighbors with
     it, the nearer ones sooner, the calmer ones sometimes not at all. */
  function spreadAlarm(origin, dir) {
    var or = origin.el && origin.el.getBoundingClientRect();
    if (!or) return;
    var ox = or.left + or.width / 2;
    flock.forEach(function (b) {
      if (b === origin || b.flown || !b.el) return;
      var r = b.el.getBoundingClientRect();
      if (!r.width) return;
      var gap = Math.abs(r.left + r.width / 2 - ox);
      if (gap > 340) return;
      var nerve = 1 - Math.min(1, gap / 340);
      if (Math.random() > 0.25 + nerve * 0.6) return;
      setTimeout(function () { flyAway(b, dir); }, 60 + gap * 1.4 + Math.random() * 120);
    });
  }

  function checkStartle(cx, cy) {
    flock.forEach(function (bird) {
      if (bird.flown || !bird.el) return;
      var r = bird.el.getBoundingClientRect();
      if (!r.width) return;
      var bx = r.left + r.width / 2;
      var by = r.top + r.height / 2;
      var dx = cx - bx;
      var dy = cy - by;
      var d2 = dx * dx + dy * dy;
      /* attention has a gradient: from a distance a bird watches you,
         turning to keep you in view; only up close does it bolt */
      /* how close is too close depends on the bird: big birds flush
         from further off than small ones, and the species that live
         among people let you nearer than their size suggests */
      var flush = 47 * (0.75 + 0.5 * Math.sqrt(bird.weight || 0.4)) * (bird.wary || 1);
      var near = flush * flush;
      if (d2 > near && d2 < 120000) {
        var want = dx < 0;
        if (bird.flip !== want) {
          bird.flip = want;
          if (bird.svgEl) bird.svgEl.style.transform = want ? 'scaleX(-1)' : '';
        }
      }
      if (d2 < near) {
        var dir = dx > 0 ? -1 : 1;
        flyAway(bird, dir);
        spreadAlarm(bird, dir);
      }
    });
  }

  /* A click that leaves the page startles the whole flock */
  document.addEventListener('click', function (e) {
    if (navigatingAway || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.origin !== location.origin) return;
    if (a.pathname === location.pathname && a.hash) return;
    var hasBirds = false;
    flock.forEach(function (b) { if (!b.flown) hasBirds = true; });
    if (!hasBirds || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    navigatingAway = true;
    var clickX = e.clientX || innerWidth / 2;
    flock.forEach(function (b) {
      var r = b.el && b.el.getBoundingClientRect();
      var dir = r && r.left + r.width / 2 > clickX ? 1 : -1;
      setTimeout(function () { flyAway(b, dir); }, Math.random() * 130);
    });
    /* while music plays the page changes without a load, if riff.js takes it */
    setTimeout(function () {
      if (!(window.siteGo && window.siteGo(a.href))) location.href = a.href;
    }, 420);
  });

  function updateCount() {
    /* the Ukrainian is worded so no count needs its own ending */
    var UK = document.documentElement.lang === 'uk';
    if (invisible) {
      document.querySelectorAll('[data-presence-count]').forEach(function (el) {
        el.textContent = UK ? 'невидимо, з поваги до сигналу приватності вашого браузера' : 'invisible, honoring your browser privacy signal';
      });
      return;
    }
    var n = 0;
    var ownHere = 0;
    peers.forEach(function (p) {
      if (p.own) ownHere++; else n++;
    });
    var ownElsewhere = 0;
    for (var k in ownTabs) if (!peers.has(isNaN(+k) ? k : +k)) ownElsewhere++;
    var tabs = 1 + ownHere + ownElsewhere;
    var elsewhere = Math.max(0, censusTotal - 1 - n - ownHere - ownElsewhere);
    var label = UK
      ? (n ? 'ще ' + n + ' тут із вами' : 'тут лише ви')
      : (n ? n + ' other' + (n > 1 ? 's' : '') + ' here with you' : 'just you here');
    if (tabs > 1) label += UK ? ', у ' + tabs + ' вкладках' : ', in ' + tabs + ' tabs';
    if (elsewhere) label += UK ? ', ще ' + elsewhere + ' деінде на сайті' : ', ' + elsewhere + ' elsewhere on the site';
    /* The tab hint is its own quiet line, never a stranded word */
    var hint = (!n && !elsewhere && tabs === 1) ? (UK ? 'з другою вкладкою вас буде двоє' : 'a second tab makes two') : '';
    document.querySelectorAll('[data-presence-count]').forEach(function (el) {
      el.textContent = label;
      /* the hint is its own line beside the status, not inside it:
         nested, it stretched the line and stranded the dot */
      var host = el.closest('.status');
      var holder = host && host.parentNode ? host.parentNode : null;
      if (holder) {
        var stale = holder.querySelector(':scope > .note-hint');
        if (stale) stale.remove();
      }
      if (!hint) return;
      var h = document.createElement('span');
      h.className = 'note-hint';
      h.textContent = hint;
      if (holder) holder.insertBefore(h, host.nextSibling);
      else el.appendChild(h);
    });
    /* The dot rests still; it pulses only when the room changes */
    if (label !== lastCountLabel) {
      var first = lastCountLabel === null;
      lastCountLabel = label;
      if (!first) document.querySelectorAll('.presence-dot').forEach(function (d) {
        d.classList.remove('tick');
        void d.offsetWidth;
        d.classList.add('tick');
      });
    }
  }

  /* A peer is a bird and nothing else: no cursor, no trail, no state */
  function addPeer(p) {
    addPigeon(p.id);
    peers.set(p.id, { name: p.name, color: p.color });
  }

  function removePeer(id) {
    if (!peers.has(id)) return;
    peers.delete(id);
    removePigeon(id);
  }

  var censusTotal = 0;
  var selfId = null;

  /* Your other tabs recognize each other; they are you, not strangers */
  var ownTabs = {};
  var bc = ('BroadcastChannel' in window) ? new BroadcastChannel('presence-tabs') : null;
  if (bc) {
    bc.onmessage = function (ev) {
      var d = ev.data || {};
      if (d.id == null || d.id === selfId) return;
      ownTabs[d.id] = Date.now();
      var p = peers.get(d.id);
      if (p && !p.own) p.own = true;
      updateCount();
    };
  }
  function announceSelf() {
    if (bc && selfId != null) bc.postMessage({ id: selfId });
  }
  setInterval(function () {
    announceSelf();
    var cutoff = Date.now() - 12000;
    for (var k in ownTabs) if (ownTabs[k] < cutoff) delete ownTabs[k];
  }, 5000);

  /* Which one is me? Brushing the count answers it: your own bird
     bobs, the strangers stay put. */
  document.querySelectorAll('.field-note .status').forEach(function (el) {
    el.addEventListener('mouseenter', function () {
      var mine = flock.get('self');
      if (mine && !mine.flown && mine.el) {
        MICRO.bob(mine);
        setTimeout(function () { if (!mine.flown) MICRO.bob(mine); }, 320);
      }
    });
  });

  /* The seal stirs when someone walks in */
  function waveGlyph() {
    var mark = document.querySelector('.site-header .site-mark');
    if (!mark) return;
    mark.classList.add('wave-once');
    setTimeout(function () { mark.classList.remove('wave-once'); }, 1700);
  }

  /* Registry: every message the relay can send, and what it does */
  var MESSAGES = {
    welcome: function (m) {
      selfId = m.self && m.self.id;
      if (m.self && m.self.color) { selfColor = m.self.color; refreshIcon(false); }
      addPigeon('self');
      announceSelf();
      /* The welcome is the room's own account of itself, so it replaces
         what this tab thinks it knows. Adding to the old list let a tab
         that slept through a leave keep the ghost for as long as it
         stayed open. */
      var here = {};
      m.peers.forEach(function (p) { if (p && p.id) here[p.id] = 1; });
      Array.prototype.slice.call(peers.keys()).forEach(function (id) {
        if (!here[id]) removePeer(id);
      });
      m.peers.forEach(addPeer);
    },
    join: function (m) {
      addPeer(m.peer);
      var id = m.peer.id;
      setTimeout(function () {
        var p = peers.get(id);
        if (ownTabs[id]) { if (p && !p.own) { p.own = true; updateCount(); } }
        else if (p) { waveGlyph(); flashIcon(); }
      }, 350);
    },
    census: function (m) { censusTotal = m.total || 0; },
    leave: function (m) { removePeer(m.id); },
  };

  function connect() {
    try { ws = new WebSocket(wsURL()); } catch (e) { return; }

    ws.onopen = function () {
      retry = 0;
      window.__presenceLive = true;
      ws.send(JSON.stringify({ type: 'hello', path: location.pathname }));
    };

    ws.onmessage = function (ev) {
      var m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      var handle = MESSAGES[m.type];
      if (!handle) return;
      handle(m);
      updateCount();
    };

    ws.onclose = function () {
      peers.forEach(function (p, k) { removePeer(k); });
      censusTotal = 0;
      updateCount();
      if (!invisible && retry < 5) retryTimer = setTimeout(connect, 1000 * Math.pow(2, retry++));
    };
  }

  /* A heartbeat, so the room can tell a reader from a dead socket */
  setInterval(function () {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping' }));
  }, 45000);

  /* The reader's own cursor startles the birds on their own screen.
     It goes no further: where you point is never sent. */
  var lastLook = 0;
  addEventListener('mousemove', function (e) {
    var now = Date.now();
    if (now - lastLook < 50) return;
    lastLook = now;
    checkStartle(e.clientX, e.clientY);
  }, { passive: true });

  /* The watching page: birds come and go on their own, forever */
  function beginAmbient() {
    var stage = document.querySelector('[data-ambient]');
    if (!stage) return;
    var n = 0;
    for (var i = 0; i < 5; i++) addPigeon('amb' + (n++));
    setInterval(function () {
      if (document.hidden) return;
      var keys = [];
      flock.forEach(function (b, k) { if (String(k).indexOf('amb') === 0) keys.push(k); });
      if (keys.length > 6 || (keys.length > 2 && Math.random() < 0.55)) {
        removePigeon(keys[Math.floor(Math.random() * keys.length)]);
      } else {
        addPigeon('amb' + (n++));
      }
    }, 7000 + Math.random() * 6000);
  }

  /* The wire remembers the old code: a whole flock lands at once,
     stays a minute, and drifts off the way it came */
  var OLD_CODE = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  var codeAt = 0;
  addEventListener('keydown', function (e) {
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    codeAt = (k === OLD_CODE[codeAt]) ? codeAt + 1 : (k === OLD_CODE[0] ? 1 : 0);
    if (codeAt < OLD_CODE.length) return;
    codeAt = 0;
    /* the flock lands on the wire, so the page rises to meet it */
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    var landed = 0;
    var arrival = setInterval(function () {
      var key = 'flock' + Date.now();
      addPigeon(key);
      setTimeout(function () { removePigeon(key); }, 45000 + Math.random() * 30000);
      if (++landed >= 9) clearInterval(arrival);
    }, 320);
  });

  /* A note for the reader who opens the hood */
  try {
    console.log(
      '%c(o>  every bird on the wire is a real reader.\n' +
      '~~)~  the old customs: /humans.txt · /wire · ↑↑↓↓←→←→ba',
      'font-family: Georgia, serif; font-style: italic;'
    );
  } catch (err) {}

  function beginPresence() {
    /* Your own bird perches whether or not the relay answers;
       the wire is never empty for the reader on it */
    addPigeon('self');
    updateCount();
    startWind();
    beginAmbient();
    if (!invisible) connect();
  }


  /* Speculation-rules prerendered pages are not real visits: wait until shown */
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', beginPresence, { once: true });
  } else {
    beginPresence();
  }

  /* A page brought in without a load: the birds that left come back,
     and the reader moves to the new page's room */
  document.addEventListener('site:page', function () {
    navigatingAway = false;
    /* the names called out on the last page stay there */
    clearBirdIds();
    peers.forEach(function (p, k) { removePeer(k); });
    var mine = flock.get('self');
    if (!mine || mine.flown) {
      removePigeon('self');
      addPigeon('self');
    }
    censusTotal = 0;
    updateCount();
    if (ws) {
      ws.onclose = null;
      ws.close();
    }
    clearTimeout(retryTimer);
    retry = 0;
    if (!invisible) connect();
  });

  /* bfcache restore: the old socket is dead and retries are spent — start over */
  addEventListener('pageshow', function (e) {
    if (e.persisted && !invisible && (!ws || ws.readyState > 1)) {
      retry = 0;
      connect();
    }
  });

})();
