import { sleeveArt } from './sleeves.js?v=card-2';
import { projects } from './projects.js?v=card-2';

const views = {
  studio: document.getElementById('studio'),
  project: document.getElementById('project'),
  about: document.getElementById('about'),
  cv: document.getElementById('cv'),
};
const workNav = document.getElementById('work-nav');
const aboutNav = document.getElementById('about-nav');
const cvNav = document.getElementById('cv-nav');
const openDrawer = document.getElementById('open-drawer');
const recordDialog = document.getElementById('record-dialog');
const sleeves = Array.from(document.querySelectorAll('[data-sleeve]'), button => ({
  button,
  id: button.dataset.sleeve,
  cover: document.getElementById(button.dataset.sleeve + '-cover'),
}));
const playSleeve = document.getElementById('play-sleeve');
const instruction = document.getElementById('record-instruction');
const audio = document.getElementById('project-audio');
const projectTitle = document.getElementById('project-title');
const recordTitle = document.getElementById('record-title');
const recordCover = playSleeve.querySelector('canvas');
const playPause = document.getElementById('play-pause');
const transport = document.querySelector('.transport');
const boards = document.getElementById('project-boards');
const zoomBoards = document.getElementById('zoom-boards');
const meter = document.getElementById('reading-meter');
const progressLabel = document.getElementById('reading-value');
const scene = document.querySelector('.desk-scene');
const collection = document.getElementById('drawer-collection');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
if (location.protocol === 'file:') document.querySelector('.wordmark').href = './index.html';

let activeView;
let transitionRun = 0;
let selectedSleeve;
let loadedProject;
let progressFrame = 0;
let coverFrame = 0;

function syncPlayback() {
  const isPlaying = !audio.paused && !audio.ended;
  const label = isPlaying ? 'Pause music' : 'Play music';
  playPause.setAttribute('aria-label', label);
  playPause.title = label;
  playPause.querySelector('.play-icon').toggleAttribute('hidden', isPlaying);
  playPause.querySelector('.pause-icon').toggleAttribute('hidden', !isPlaying);
}

function startPlayback() {
  if (audio.hasAttribute('src')) audio.play().catch(syncPlayback);
}

function updateProgress() {
  progressFrame = 0;
  if (!Object.hasOwn(projects, activeView)) return;

  const distance = boards.getBoundingClientRect().bottom + window.scrollY - window.innerHeight;
  const portion = distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 1;
  const percent = Math.round(portion * 100);
  meter.style.setProperty('--progress', percent + '%');
  meter.setAttribute('aria-valuenow', String(percent));
  progressLabel.textContent = percent + '%';
}

function scheduleProgress() {
  if (!progressFrame && Object.hasOwn(projects, activeView)) progressFrame = requestAnimationFrame(updateProgress);
}

// Keep the browser hit target on the visible face as the 3D desk rotates.
function alignCoverTarget(followCamera = false) {
  cancelAnimationFrame(coverFrame);
  if (activeView !== 'drawer' || scene.dataset.orbit) return;
  const until = performance.now() + (followCamera && !reducedMotion.matches ? 1100 : 0);

  function align(now) {
    if (scene.dataset.orbit) return;
    const stage = scene.getBoundingClientRect();
    for (const { button, cover } of sleeves) {
      const bounds = cover.getBoundingClientRect();
      button.style.left = (bounds.left - stage.left + bounds.width * .04) + 'px';
      button.style.top = (bounds.top - stage.top + bounds.height * .03) + 'px';
      button.style.width = bounds.width * .92 + 'px';
      button.style.height = bounds.height * .76 + 'px';
    }
    if (now < until) coverFrame = requestAnimationFrame(align);
  }

  coverFrame = requestAnimationFrame(align);
}

function updateSleeve(id, inDialog = false) {
  selectedSleeve = id;
  scene.dataset.raised = id ?? '';
  scene.dataset.sleeveOut = inDialog ? id : '';
  for (const { button, cover, id: projectId } of sleeves) {
    const raised = id === projectId;
    button.setAttribute('aria-label', (raised ? 'Open ' : 'Lift ') + projects[projectId].title);
    if (raised) button.setAttribute('aria-haspopup', 'dialog');
    else button.removeAttribute('aria-haspopup');
    button.classList.toggle('sleeve-raised', raised);
    button.classList.toggle('sleeve-out', inDialog && raised);
    cover.classList.toggle('sleeve-raised', raised);
    cover.classList.toggle('sleeve-out', inDialog && raised);
  }
  alignCoverTarget(true);
  scene.dispatchEvent(new Event('desk-selection'));
}

function setTrack(id) {
  const { track } = projects[id];
  transport.hidden = !track;
  if (!track) {
    if (audio.hasAttribute('src')) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    return;
  }
  const source = 'assets/' + track;
  if (audio.getAttribute('src') !== source) {
    audio.src = source;
    syncPlayback();
  }
}

function loadProject(id, project) {
  setTrack(id);
  if (loadedProject === id) return;
  loadedProject = id;
  projectTitle.textContent = project.title;
  boards.setAttribute('aria-label', project.title + ' project boards');
  boards.classList.remove('zoomed');
  zoomBoards.setAttribute('aria-expanded', 'false');
  zoomBoards.textContent = 'Enlarge boards';
  const version = project.boardVersion ? '?v=' + project.boardVersion : '';
  boards.replaceChildren(...project.boardHeights.map((height, index) => {
    const image = document.createElement('img');
    image.src = 'assets/' + id + '-' + (index + 1) + '.jpg' + version;
    image.width = 2400;
    image.height = height;
    image.alt = project.title + ', board ' + (index + 1);
    image.decoding = 'async';
    if (index) image.loading = 'lazy';
    return image;
  }));
}

function renderRoute(moveFocus = true) {
  const hash = location.hash.slice(1);
  const project = Object.hasOwn(projects, hash) ? projects[hash] : undefined;
  const knownRoute = Boolean(project) || hash === 'drawer' || hash === 'about' || hash === 'cv';
  const nextView = knownRoute ? hash : 'studio';
  if (recordDialog.open) dismissRecord(Boolean(project && nextView === selectedSleeve));
  if (activeView === nextView) return;

  activeView = nextView;
  if (!project) {
    audio.pause();
    audio.currentTime = 0;
  } else {
    loadProject(activeView, project);
  }
  const drawerOpen = activeView === 'drawer';
  const atDesk = drawerOpen || activeView === 'studio';
  views.studio.hidden = !atDesk;
  views.project.hidden = !project;
  views.about.hidden = activeView !== 'about';
  views.cv.hidden = activeView !== 'cv';
  document.documentElement.classList.toggle('cv-open', activeView === 'cv');
  views.studio.classList.toggle('drawer-open', drawerOpen);
  collection.inert = !drawerOpen;
  for (const { button } of sleeves) button.hidden = !drawerOpen;
  updateSleeve();
  scene.dispatchEvent(new Event('desk-view'));
  openDrawer.setAttribute('aria-expanded', String(drawerOpen));
  openDrawer.setAttribute('aria-label', drawerOpen ? 'Close drawer' : 'Open drawer');
  const currentNav = activeView === 'cv' ? cvNav : activeView === 'about' ? aboutNav : workNav;
  for (const item of [workNav, aboutNav, cvNav]) {
    if (item === currentNav) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }

  for (const id of Object.keys(projects)) {
    document.body.classList.toggle(id + '-theme', activeView === id);
  }
  const title = project?.title || (activeView === 'cv' ? 'CV' : '');
  document.title = title ? title + ' · Jiaqi Zhang' : 'Jiaqi Zhang';
  window.scrollTo(0, 0);
  if (moveFocus) {
    const target = project ? projectTitle : atDesk ? openDrawer : views[activeView].querySelector('h1');
    target.focus({ preventScroll: true });
  }
  updateProgress();
}

function navigate(name) {
  if (name === activeView) return;
  const hash = name === 'studio' ? '' : '#' + name;
  if (location.protocol === 'file:') location.hash = hash;
  else history.pushState(null, '', hash || location.pathname + location.search);
  renderRoute();
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function dismissRecord(keepPlaying = false) {
  transitionRun++;
  if (!keepPlaying) {
    audio.pause();
    audio.currentTime = 0;
  }
  recordDialog.close();
  recordDialog.classList.remove('spinning', 'departing');
  playSleeve.removeAttribute('aria-disabled');
  instruction.textContent = 'Click the sleeve to play';
  const returned = sleeves.find(({ id }) => id === selectedSleeve)?.button;
  updateSleeve();
  if (!keepPlaying && activeView === 'drawer' && returned) {
    requestAnimationFrame(() => {
      if (activeView === 'drawer' && !recordDialog.open) returned.focus({ preventScroll: true });
    });
  }
}

openDrawer.addEventListener('click', () => navigate(activeView === 'drawer' ? 'studio' : 'drawer'));
workNav.addEventListener('click', () => navigate('drawer'));
aboutNav.addEventListener('click', () => navigate('about'));
cvNav.addEventListener('click', () => navigate('cv'));
for (const id of ['back-to-drawer', 'bottom-back', 'about-drawer']) {
  document.getElementById(id).addEventListener('click', () => navigate('drawer'));
}

document.getElementById('dismiss-record').addEventListener('click', () => dismissRecord());
recordDialog.addEventListener('cancel', event => {
  event.preventDefault();
  dismissRecord();
});
for (const target of [openDrawer, playSleeve, ...sleeves.map(({ button }) => button)]) {
  const cue = document.createElement('span');
  cue.className = 'tap-cue';
  cue.setAttribute('aria-hidden', 'true');
  target.append(cue);
}
for (const { button, id, cover } of sleeves) {
  cover.append(sleeveArt(id));
  button.addEventListener('click', () => {
    if (selectedSleeve !== id) {
      updateSleeve(id);
      return;
    }
    const project = projects[id];
    recordDialog.dataset.project = id;
    recordDialog.style.setProperty('--stock', project.color);
    recordDialog.style.setProperty('--edge', project.spine);
    recordDialog.style.setProperty('--rim', project.rim);
    recordTitle.textContent = project.title;
    recordCover.getContext('2d').drawImage(sleeveArt(id), 0, 0, recordCover.width, recordCover.height);
    playSleeve.setAttribute('aria-label', project.track ? 'Slide out the record and play' : 'Slide out the record and view ' + project.title);
    instruction.textContent = project.track ? 'Click the sleeve to play' : 'Click the sleeve to view the project';
    setTrack(id);
    recordDialog.showModal();
    updateSleeve(id, true);
    playSleeve.focus({ preventScroll: true });
  });
}
scene.addEventListener('keydown', event => {
  if (event.key === 'Escape' && selectedSleeve && !recordDialog.open) updateSleeve();
});
playSleeve.addEventListener('click', async () => {
  if (playSleeve.getAttribute('aria-disabled') === 'true') return;
  const id = selectedSleeve;
  const run = ++transitionRun;
  playSleeve.setAttribute('aria-disabled', 'true');
  recordDialog.classList.add('spinning');
  instruction.textContent = projects[id].track ? 'Now playing' : 'Opening project';
  startPlayback();

  // Let the record come out and play before passing into the project.
  await delay(reducedMotion.matches ? 4300 : 5400);
  if (run !== transitionRun) return;
  if (!reducedMotion.matches) {
    recordDialog.classList.add('departing');
    await delay(650);
  }
  if (run === transitionRun) navigate(id);
});

playPause.addEventListener('click', () => {
  if (audio.paused || audio.ended) startPlayback();
  else audio.pause();
});
document.getElementById('previous').addEventListener('click', () => {
  audio.currentTime = 0;
  startPlayback();
});
for (const event of ['playing', 'pause', 'ended', 'error']) audio.addEventListener(event, syncPlayback);

zoomBoards.addEventListener('click', () => {
  const zoomed = boards.classList.toggle('zoomed');
  zoomBoards.setAttribute('aria-expanded', String(zoomed));
  zoomBoards.textContent = zoomed ? 'Fit boards' : 'Enlarge boards';
  if (!zoomed) boards.scrollLeft = 0;
  scheduleProgress();
});
window.addEventListener('scroll', scheduleProgress, { passive: true });
window.addEventListener('resize', scheduleProgress);
window.addEventListener('popstate', () => renderRoute());
window.addEventListener('hashchange', () => renderRoute());

// Keep a draggable thumb visible even when the OS hides native scrollbars.
// The document itself still handles touch, wheel and keyboard scrolling.
const rail = views.cv.querySelector('.cv-rail');
const thumb = rail.querySelector('.cv-thumb');
let grabOffset = 0;
function syncCvRail() {
  if (views.cv.hidden) return;
  const height = document.documentElement.scrollHeight;
  const range = height - window.innerHeight;
  const length = rail.clientHeight;
  const size = Math.min(length, Math.max(36, length * window.innerHeight / height));
  const ratio = range > 0 ? Math.max(0, Math.min(1, window.scrollY / range)) : 0;
  rail.style.visibility = range > 0 ? 'visible' : 'hidden';
  thumb.style.height = size + 'px';
  thumb.style.transform = 'translateY(' + (length - size) * ratio + 'px)';
}
function dragCvRail(event) {
  if (!rail.hasPointerCapture(event.pointerId)) return;
  const travel = rail.clientHeight - thumb.getBoundingClientRect().height;
  if (travel <= 0) return;
  const offset = event.clientY - rail.getBoundingClientRect().top - grabOffset;
  window.scrollTo(0, offset / travel * (document.documentElement.scrollHeight - window.innerHeight));
}
rail.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  const bounds = thumb.getBoundingClientRect();
  grabOffset = event.target === thumb ? event.clientY - bounds.top : bounds.height / 2;
  rail.setPointerCapture(event.pointerId);
  dragCvRail(event);
});
rail.addEventListener('pointermove', dragCvRail);
window.addEventListener('scroll', syncCvRail, { passive: true });
window.addEventListener('resize', syncCvRail);
new ResizeObserver(syncCvRail).observe(views.cv);
new ResizeObserver(scheduleProgress).observe(boards);
new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect;
  scene.style.setProperty('--desk-scale', String(Math.min(width / 768, height / 545, 1.26)));
  alignCoverTarget();
}).observe(scene);
scene.addEventListener('desk-fallback', () => alignCoverTarget());
history.scrollRestoration = 'manual';
renderRoute(false);
