import {
  allPaths,
  chapterPaths,
  createLibrary,
  describeLoadError,
  formatReference,
  formatVerseId,
  keepPaths,
  loadBooks,
  loadChapter,
  loadConcordance,
  loadDictionary,
  loadDictionarySources,
  loadGuideText,
  loadIssueText,
  loadIssues,
  loadLetters,
  loadLexicon,
  loadLexiconIndex,
  loadMorphology,
  loadSourcesText,
  loadOriginals,
  loadTranslations,
  loadWordForms,
  parseReference,
  parseVerseId,
  searchLexicon,
  soundOut,
  stepChapter,
} from '@bible/data';
import type {
  Book,
  Chapter,
  DataSource,
  IssueRef,
  Language,
  Letter,
  LetterTable,
  LexiconEntry,
  Library,
  Reference,
  TranslationSource,
  Verse,
  ViewName,
  ViewWord,
} from '@bible/data';
import { writeClipboardText } from '@flighthq/clipboard';
import { getPlatformName } from '@flighthq/platform';
import { canShareContent, shareContent } from '@flighthq/share';
import { formatAcceleratorForDisplay } from '@flighthq/shortcut';

import { clear, h } from './dom.ts';
import type { ReaderHost } from './host.ts';
import { renderMarkdown } from './markdown.ts';
import { mergePersonal, personalFiles, readPersonalFiles, unzipFiles, verseOrder, zipFiles } from './files.ts';
import { isKnown, loadPersonal, saveKept, saveKnown, saveNotes, savePersonal, saveTranslation, toggleKnown } from './personal.ts';
import type { Personal } from './personal.ts';
import { PANEL_DEFAULT, PANEL_MAX, PANEL_MIN, isOriginal, keptOriginals, loadSettings, saveSettings, setStandingOriginals, toggleOriginal } from './settings.ts';
import type { ReadingPlace, Settings } from './settings.ts';

type Route =
  | { readonly kind: 'read'; readonly ref: Reference }
  | { readonly kind: 'word'; readonly lang: Language; readonly key: string }
  | { readonly kind: 'issue'; readonly file: string }
  | { readonly kind: 'sources' }
  | { readonly kind: 'guide' }
  | { readonly kind: 'letters'; readonly lang: Language | null }
  | { readonly kind: 'mine' }
  | { readonly kind: 'list'; readonly name: string };

type Panel =
  | { readonly kind: 'word'; readonly verse: number; readonly token: number }
  | { readonly kind: 'verse'; readonly verse: number }
  | null;

interface App {
  readonly root: HTMLElement;
  readonly host: Readonly<ReaderHost>;
  readonly library: Library;
  readonly settings: Settings;
  books: readonly Book[];
  issues: readonly IssueRef[];
  translations: Readonly<Record<string, TranslationSource>>;
  route: Route;
  chapter: Chapter | null;
  panel: Panel;
  /** Reading: the chapter of the word or verse opened beside the page, which stays as it was. Null while studying. */
  look: Chapter | null;
  readonly lexicon: Partial<Record<Language, ReadonlyMap<string, LexiconEntry>>>;
  morphology: Readonly<Record<Language, Readonly<Record<string, string>>>> | null;
  /** The letters of each language, their names and sounds, once asked for. */
  letters: Readonly<Record<Language, LetterTable>> | null;
  /** Bumped on every navigation, so a slow load that finishes late is dropped. */
  generation: number;
  /** Paged reading: the verse at the top of the page shown (its element's id), and what watches the page's size. */
  pageAt: string;
  pageWatch: ResizeObserver | null;
  /** Reading: the chapters of one book now drawn as one text. Null while studying. */
  reading: ReadWindow | null;
  /** Ends the showing of the bar and the verse numbers over a page being read. */
  revealTimer: number;
  /** A page was turned out of one book into another: the place being read from goes with the reader. */
  carry: boolean;
  /** The verse a page was opened at (its element's id), until a page is turned: where to stand when the text is set again. */
  aim: string;
  /** The verse reading was left at for study (a verse id): gone back to, if it is still in sight. */
  left: string;
  /** The last verse of the page being read (a verse id), and of the page reading was left at. */
  pageEnd: string;
  leftEnd: string;
  /** The place that was being read from when the reader went elsewhere (its id): it can be brought along. */
  lastPlace: string;
  /** The place being gone to (its id): it becomes the one read from on arrival. */
  going: string;
  /** Set when a press was a hold or a swipe, so the click that ends it does nothing more. */
  swallow: boolean;
  /** The last press was a mouse's: a mouse can point at a word, so a click on one opens it. */
  mouse: boolean;
  /** Draws a word's places again when another translation is chosen while they are listed in one. */
  relist: (() => void) | null;
  /** The page was opened from a link to a verse, which is then marked. */
  linked: boolean;
  /** The window's title with no place in it. */
  title: string;
  /** Set when a page turn went back a chapter, so that chapter opens on its last page. */
  landLast: boolean;
  /** What the reader has added of their own. */
  readonly personal: Personal;
  /** Why the chapter asked for last could not be loaded, in words; empty when it was. */
  failure: string;
  wheeled: number;
  readonly el: {
    place: HTMLButtonElement;
    viewbtn: HTMLButtonElement;
    runhead: HTMLElement;
    runfoot: HTMLElement;
    readbar: HTMLElement;
    views: HTMLElement;
    search: HTMLInputElement;
    results: HTMLElement;
    page: HTMLElement;
    panel: HTMLElement;
    grip: HTMLElement;
    dialog: HTMLDialogElement;
    toast: HTMLElement;
  };
}

export interface Reader {
  destroy(): void;
}

/** The chapters of a book drawn one after another for reading, each fetched as the reader nears it. */
interface ReadWindow {
  readonly book: Book;
  /** The chapters drawn, by number: `first` to `last` with none missing. */
  readonly chapters: Map<number, Chapter>;
  first: number;
  last: number;
  /** The chapter after the last is being fetched. */
  fetching: boolean;
}

/** More chapters than this are not kept drawn: those read and left behind are taken away. */
const READ_CHAPTERS = 5;

const VIEW_LABELS: Readonly<Record<ViewName, string>> = {
  reading: 'Literal',
  interlinear: 'Interlinear',
  translation: 'Translation',
};
const VIEW_HINTS: Readonly<Record<ViewName, string>> = {
  reading: 'The mechanical rendering in English word order',
  interlinear: 'The Greek or Hebrew text, with the mechanical rendering under each word',
  translation: 'The Berean Standard Bible, a hand-written translation',
};
/** A verse can also be set as one line of the plain rendering or of the original alone. */
type LineKind = ViewName | 'plain' | 'original';
const LINE_LABELS: Readonly<Record<Exclude<LineKind, 'interlinear'>, string>> = {
  reading: 'Literal',
  plain: 'Plain: the same words in the original order',
  original: 'Original',
  translation: 'Translation',
};
/** Editions that add words to our text; such a word is drawn faded wherever it stands. */
const EDITION_NAMES: Readonly<Record<string, string>> = { tr: 'Only in the Textus Receptus, the Greek the King James was made from. Not in the SBL text.' };
const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { grc: 'Greek', hbo: 'Hebrew' };
const SEARCH_ACCELERATOR = 'CommandOrControl+K';
const PAGE_SIZE = 150;

/** Builds the reader inside `root` and shows the last place read, or what the address names. */
export async function mountReader(root: HTMLElement, host: Readonly<ReaderHost>, source: DataSource): Promise<Reader> {
  const library = createLibrary(source);
  const settings = loadSettings(host);
  const app: App = {
    root,
    host,
    library,
    settings,
    books: [],
    issues: [],
    translations: {},
    route: { kind: 'read', ref: { book: 'jhn', chapter: 1, verse: 0 } },
    chapter: null,
    panel: null,
    look: null,
    lexicon: {},
    morphology: null,
    letters: null,
    pageAt: '',
    pageWatch: null,
    reading: null,
    revealTimer: 0,
    carry: false,
    going: '',
    lastPlace: '',
    left: '',
    pageEnd: '',
    leftEnd: '',
    aim: '',
    swallow: false,
    mouse: false,
    relist: null,
    linked: false,
    title: document.title,
    landLast: false,
    personal: loadPersonal(host),
    failure: '',
    wheeled: 0,
    generation: 0,
    el: buildShell(root),
  };
  applyAppearance(app);
  wireShell(app);
  try {
    [app.books, app.issues, app.translations] = await Promise.all([loadBooks(library), loadIssues(library), loadTranslations(library)]);
    // A build without the file has no such words; the reader's own list still works.
    setStandingOriginals(await loadOriginals(library).catch(() => ({})));
  } catch (error) {
    clear(app.el.page);
    app.el.page.append(
      h('div', { class: 'notice' }, h('h2', null, 'The text is not here yet'), h('p', null, 'Run “npm run data” to compile it, then reload.'), h('p', { class: 'dim' }, String(error))),
    );
    return { destroy: () => clear(root) };
  }
  const onHash = (): void => void showRoute(app, parseHash(app, location.hash));
  window.addEventListener('hashchange', onHash);
  const onKey = (event: KeyboardEvent): void => handleKey(app, event);
  window.addEventListener('keydown', onKey);
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onScheme = (): void => applyAppearance(app);
  media.addEventListener('change', onScheme);
  const onResize = (): void => makeRoom(app);
  gripPanel(app);
  window.addEventListener('resize', onResize);
  const onFonts = (): void => settle(app);
  document.fonts.addEventListener('loadingdone', onFonts);
  const arriving = parseHash(app, location.hash || '#/' + settings.last.replace(/\./g, '/'));
  // A link to a verse, followed from somewhere else, asks for that verse: it opens where it can
  // be seen marked and looked into. The reader's own place, which the address also keeps,
  // opens as it was left.
  if (arriving.kind === 'read' && arriving.ref.verse > 0) {
    const at = formatVerseId(arriving.ref);
    if (at !== settings.last && !settings.places.some((place) => place.at === at)) {
      settings.mode = 'study';
      app.linked = true;
    }
  }
  await showRoute(app, arriving);
  // A page with nothing on it but the text: the way to everything else is shown once, on arrival.
  if (isReading(app)) reveal(app, true, 4000);
  if (isReading(app) && !settings.hinted) showHint(app);
  return {
    destroy() {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      media.removeEventListener('change', onScheme);
      document.fonts.removeEventListener('loadingdone', onFonts);
      clear(root);
    },
  };
}

// ---------------------------------------------------------------- shell

function buildShell(root: HTMLElement): App['el'] {
  clear(root);
  root.classList.add('reader');
  const place = h('button', { class: 'place', type: 'button', title: 'Choose a book and chapter' }, '…');
  const views = h('div', { class: 'views', role: 'tablist', 'aria-label': 'View' });
  // Reading and studying are left and entered at one place in the bar, whichever one is in.
  const back = h(
    'div',
    { class: 'views modes', role: 'tablist', 'aria-label': 'Reading or studying' },
    h('button', { type: 'button', role: 'tab', dataset: { mode: 'read' }, title: 'The page and nothing else, turned like a book' }, 'Read'),
    h('button', { type: 'button', role: 'tab', dataset: { mode: 'study' }, title: 'This place with every verse numbered, where any word can be opened' }, 'Study'),
  );
  const find = h('button', { class: 'icon find', type: 'button', dataset: { action: 'goto' }, title: 'Go to a book, a reference or a word', 'aria-label': 'Go to a book, a reference or a word' }, icon('search'));
  const viewbtn = h('button', { class: 'viewbtn', type: 'button', dataset: { action: 'views' }, title: 'The text shown' });
  // What a page being read keeps in its margins: the book over it, and how far through it under.
  const runhead = h('div', { class: 'runhead', 'aria-hidden': 'true' });
  const runfoot = h('div', { class: 'runfoot', 'aria-hidden': 'true' });
  const readbar = h('div', { class: 'readbar' });
  const search = h('input', { class: 'search-input', type: 'search', placeholder: 'Search', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Go to a reference or find a word' });
  const results = h('ul', { class: 'results', hidden: true });
  const page = h('main', { class: 'page', tabindex: '-1' });
  const panel = h('aside', { class: 'panel', hidden: true, 'aria-label': 'Details' });
  const grip = h('div', { class: 'grip', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Width of the panel', title: 'Drag to widen or narrow; double-click for the usual width' });
  const dialog = h('dialog', { class: 'sheet' });
  const toast = h('div', { class: 'toast', role: 'status', hidden: true });
  root.append(
    h(
      'header',
      { class: 'bar' },
      back,
      find,
      h('div', { class: 'bar-place' }, h('button', { class: 'icon', type: 'button', dataset: { step: '-1' }, title: 'Previous chapter', 'aria-label': 'Previous chapter' }, '‹'), place, h('button', { class: 'icon', type: 'button', dataset: { step: '1' }, title: 'Next chapter', 'aria-label': 'Next chapter' }, '›')),
      views,
      viewbtn,
      h('div', { class: 'search' }, search, results),
      h('button', { class: 'icon gear', type: 'button', title: 'Settings', 'aria-label': 'Settings', dataset: { action: 'settings' } }, 'Aa'),
    ),
    h('div', { class: 'body' }, page, grip, panel),
    runhead,
    runfoot,
    // Shown with the bar: the edges of the page are what turn it.
    h('div', { class: 'edge prev', 'aria-hidden': 'true' }, '‹'),
    h('div', { class: 'edge next', 'aria-hidden': 'true' }, '›'),
    readbar,
    dialog,
    toast,
  );
  return { place, viewbtn, runhead, runfoot, readbar, views, search, results, page, panel, grip, dialog, toast };
}

const ICONS = {
  search: '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4.5 4.5"/></svg>',
} as const;

/** A drawn sign for a button that has no room for a word. */
function icon(name: keyof typeof ICONS): HTMLElement {
  const span = h('span', { class: 'ic' });
  span.innerHTML = ICONS[name];
  return span;
}

/** A box to type a reference or a word in, and the list of what it finds. */
function wireSearch(app: App, search: HTMLInputElement, results: HTMLElement): void {
  search.addEventListener('input', () => void showResults(app, search, results));
  search.addEventListener('focus', () => void showResults(app, search, results));
  search.addEventListener('keydown', (event) => {
    const items = [...results.querySelectorAll<HTMLElement>('li[data-hash]')];
    const at = items.findIndex((i) => i.classList.contains('on'));
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % Math.max(items.length, 1)];
      items[at]?.classList.remove('on');
      next?.classList.add('on');
      next?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      // Not also a press of whatever the sheet, closing, hands the keyboard back to.
      event.preventDefault();
      const chosen = items[at] ?? items[0];
      if (chosen) choose(app, chosen.dataset['hash'] ?? '');
    } else if (event.key === 'Escape' && search === app.el.search) {
      search.blur();
      results.hidden = true;
    }
  });
  results.addEventListener('mousedown', (event) => {
    const item = (event.target as HTMLElement).closest<HTMLElement>('li[data-hash]');
    if (item) {
      event.preventDefault();
      choose(app, item.dataset['hash'] ?? '');
    }
  });
}

function wireShell(app: App): void {
  const { el } = app;
  // From the nearest to the original to the furthest: word for word, in English order, translated.
  for (const view of ['interlinear', 'reading', 'translation'] as const) {
    el.views.append(h('button', { type: 'button', role: 'tab', dataset: { view }, title: VIEW_HINTS[view] }, VIEW_LABELS[view]));
  }
  const platform = app.host.platform ? getPlatformName(app.host.platform) : 'web';
  el.search.placeholder = `Reference or word  (${formatAcceleratorForDisplay(SEARCH_ACCELERATOR, platform)})`;

  // A new press: whatever the last one was, it is over.
  app.root.addEventListener(
    'pointerdown',
    (event) => {
      app.swallow = false;
      app.mouse = event.pointerType === 'mouse';
    },
    true,
  );
  // A mouse is over the page before it presses: coming to the top calls up the bar, and
  // coming to an edge shows that the edge turns the page.
  app.root.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !isReading(app) || !pagerOf(app)) return;
    const box = el.page.getBoundingClientRect();
    const over = event.target as HTMLElement;
    const free = !over.closest('.w[data-t], .vn[data-v], a, .bar, .readbar, .panel, dialog');
    const edge = Math.min(box.width * 0.22, 96);
    app.root.classList.toggle('near-prev', free && event.clientX - box.left < edge && event.clientX >= box.left);
    app.root.classList.toggle('near-next', free && box.right - event.clientX < edge && event.clientX <= box.right);
    if (event.clientY < 44 && !app.root.classList.contains('reveal')) reveal(app, true);
  });
  app.root.addEventListener('pointerleave', () => app.root.classList.remove('near-prev', 'near-next'));
  app.root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const hit = <T extends HTMLElement>(selector: string): T | null => target.closest<T>(selector);
    if (app.swallow) return void (app.swallow = false);
    const mode = hit('[data-mode]')?.dataset['mode'];
    if (mode === 'read' || mode === 'study') return setMode(app, mode);
    const place = hit('[data-place]')?.dataset['place'];
    if (place) return place === '+' ? addPlace(app) : place === 'move' ? movePlace(app) : goToPlace(app, place);
    // The bar over a page being read stays while it is in use.
    if (isReading(app) && hit('.bar, .readbar')) reveal(app, true);
    if (isReading(app) && pagerOf(app) && hit('.page') && !hit('a')) {
      const number = hit('.vn[data-v]');
      if (number) return lookAt(app, number, { kind: 'verse', verse: Number(number.dataset['v']) });
      // Text being selected is not a tap.
      if (document.getSelection()?.isCollapsed === false) return;
      // With one word open beside the page, the next needs no holding.
      // Nor does it under a mouse, which can point at one word without covering it.
      const word = app.panel || app.mouse ? hit('.w[data-t]') : null;
      if (word) return lookAt(app, word, { kind: 'word', verse: Number(word.dataset['v']), token: Number(word.dataset['t']) });
      // As a book is held: the edges turn the page, the middle shows where one is.
      const box = el.page.getBoundingClientRect();
      // A strip at each edge, never wider than a thumb: on a wide window the margin beside the text is not it.
      const edge = Math.min(box.width * 0.22, 96);
      if (event.clientX - box.left < edge) turnPage(app, -1);
      else if (box.right - event.clientX < edge) turnPage(app, 1);
      else if (app.panel) setPanel(app, null);
      else reveal(app, !app.root.classList.contains('reveal'));
      return;
    }
    const step = hit('[data-step]');
    if (step) return void stepBy(app, step.dataset['step'] === '1' ? 1 : -1);
    if (hit('.place, [data-action="goto"]')) return openPicker(app, false);
    if (hit('[data-action="views"]')) return openViews(app);
    if (hit('[data-action="translations"]')) return openTranslations(app);
    if (hit('[data-action="beside"]')) return openBeside(app);
    const view = hit('[data-view]');
    if (view) return setView(app, view.dataset['view'] as ViewName);
    if (hit('[data-action="settings"]')) return openSettings(app);
    const glosses = hit('[data-glosses]')?.dataset['glosses'];
    if (glosses === 'all' || glosses === 'rare' || glosses === 'none') return setGlosses(app, glosses);
    const turn = hit('[data-turn]');
    if (turn) return turnPage(app, turn.dataset['turn'] === '1' ? 1 : -1);
    if (hit('[data-action="close-panel"]')) return setPanel(app, null);
    const issue = hit('[data-issue]');
    if (issue) {
      event.preventDefault();
      const file = issue.dataset['issue'] ?? '';
      if (app.issues.some((i) => i.file === file)) location.hash = '#/issue/' + file;
      return;
    }
    const word = hit('.w[data-t]');
    if (word && word.dataset['v']) {
      const ref = word.dataset['ref'];
      // A word in a list of references belongs to another chapter: go there first.
      if (ref) return void (location.hash = '#/' + ref.replace(/\./g, '/'));
      return setPanel(app, { kind: 'word', verse: Number(word.dataset['v']), token: Number(word.dataset['t']) });
    }
    const far = hit('.far[data-strong]');
    if (far && app.chapter) {
      // A tagged word with no counterpart in this verse: go to the word with that number, if our text has it anywhere.
      const lang = app.chapter.lang;
      const strong = far.dataset['strong'] ?? '';
      return void needLexicon(app, lang).then((lexicon) => {
        const entry = [...(lexicon?.values() ?? [])].find((e) => e.strong === strong || e.strong.replace(/[a-z]$/, '') === strong);
        if (entry) location.hash = wordHash(lang, entry.key);
        else toast(app, `${strong} is not a word of our text`);
      });
    }
    const number = hit('.vn[data-v]');
    if (number) return setPanel(app, { kind: 'verse', verse: Number(number.dataset['v']) });
  });

  wireSearch(app, el.search, el.results);
  el.search.addEventListener('blur', () => window.setTimeout(() => (el.results.hidden = true), 120));
  el.dialog.addEventListener('click', (event) => {
    if (event.target === el.dialog) el.dialog.close();
  });
}

/** Goes to the search box: the one in the bar where it is shown, or the one that heads the list of books. */
function seek(app: App): void {
  if (app.el.search.offsetParent) {
    app.el.search.focus();
    app.el.search.select();
  } else if (!app.el.dialog.open) openPicker(app, true);
}

function choose(app: App, hash: string): void {
  app.el.search.value = '';
  app.el.results.hidden = true;
  app.el.search.blur();
  if (app.el.dialog.open) app.el.dialog.close();
  if (hash) location.hash = hash;
}

function handleKey(app: App, event: KeyboardEvent): void {
  const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    return seek(app);
  }
  if (typing || event.ctrlKey || event.metaKey || event.altKey || app.el.dialog.open) return;
  if (event.key === '/') {
    event.preventDefault();
    seek(app);
  } else if (event.key === 'Escape' && isReading(app) && app.panel) setPanel(app, null);
  else if (event.key === 'Escape' && isReading(app)) reveal(app, !app.root.classList.contains('reveal'));
  else if (event.key === 'Escape') setPanel(app, null);
  else if (/^[1-9]$/.test(event.key) && isReading(app)) goToPlace(app, app.settings.places[Number(event.key) - 1]?.id ?? '');
  else if (event.key.toLowerCase() === 'g' && app.settings.view === 'interlinear') setGlosses(app, GLOSS_ORDER[(GLOSS_ORDER.indexOf(app.settings.glosses) + 1) % GLOSS_ORDER.length] ?? 'all');
  else if (event.key === 'ArrowLeft') turnPage(app, -1);
  else if (event.key === 'ArrowRight') turnPage(app, 1);
  else if (pagerOf(app) && ['PageDown', 'PageUp', ' '].includes(event.key)) {
    event.preventDefault();
    turnPage(app, event.key === 'PageUp' || (event.key === ' ' && event.shiftKey) ? -1 : 1);
  }
}

/* ---------------------------------------------------------------- paged reading */

/** The space between two pages, in pixels; the same as the column gap in the style sheet. */
const PAGE_GAP = 48;

function pagerOf(app: App): HTMLElement | null {
  return app.route.kind === 'read' ? app.el.page.querySelector<HTMLElement>('.pager') : null;
}

/** How many columns of text make one page shown: two where the pages are set side by side. */
function columnsOf(pager: HTMLElement): number {
  return pager.closest('.reader')?.classList.contains('spread') ? 2 : 1;
}

/** Which column of all those set a place stands in, counted from the first. */
function columnAt(pager: HTMLElement, rect: DOMRect): number {
  return Math.round((rect.left - pager.getBoundingClientRect().left + pager.scrollLeft) / (pageStep(pager) / columnsOf(pager)));
}

/**
 * From one page's left edge to the next. The width is taken as the browser lays it out and not
 * in whole pixels: a phone's page is often a fraction wide, and a step rounded to the pixel lands
 * each page a little further off, until the text's edge is cut.
 */
function pageStep(pager: HTMLElement): number {
  return pager.getBoundingClientRect().width + PAGE_GAP;
}

function pageCount(pager: HTMLElement): number {
  return Math.max(1, Math.round((pager.scrollWidth + PAGE_GAP) / pageStep(pager)));
}

/**
 * Where an element's text begins on the screen. A verse among the interlinear's units has
 * no box of its own, and begins where its first word does.
 */
function firstRect(el: Element): DOMRect | undefined {
  return el.getClientRects()[0] ?? el.querySelector('.unit, .w')?.getClientRects()[0];
}

/** Where an element's text ends on the screen. */
function lastRect(el: Element): DOMRect | undefined {
  const own = el.getClientRects();
  if (own.length) return own[own.length - 1];
  const inner = [...el.querySelectorAll('.unit, .w')].at(-1)?.getClientRects();
  return inner?.[inner.length - 1];
}

/** Where the element with this id begins (a verse, a chapter), as a page number. */
function pageOf(pager: HTMLElement, id: string): number {
  const el = id ? document.getElementById(id) : null;
  const rect = el ? firstRect(el) : undefined;
  if (!rect) return 0;
  // A verse's number hangs a little to the left of its page, into the gap before it.
  return Math.max(0, Math.floor((rect.left - pager.getBoundingClientRect().left + pager.scrollLeft + PAGE_GAP - 8) / pageStep(pager)));
}

function showPage(app: App, pager: HTMLElement, page: number): void {
  const count = pageCount(pager);
  const at = Math.min(Math.max(page, 0), count - 1);
  pager.scrollLeft = at * pageStep(pager);
  const bar = app.el.page.querySelector('.pagebar .count');
  if (bar) bar.textContent = `${at + 1} / ${count}`;
  // The verse that begins on this page, or failing that the one before: kept so the same
  // text stays in view when the page changes size or is drawn again.
  const box = pager.getBoundingClientRect();
  let before = app.pageAt;
  let begins = '';
  let ends = '';
  let running: HTMLElement | null = null;
  let first: DOMRect | null = null;
  for (const verse of pager.querySelectorAll<HTMLElement>('.verse')) {
    const rect = firstRect(verse);
    if (!rect) continue;
    if (rect.left > box.right) break;
    if (rect.left >= box.left - (PAGE_GAP - 8)) {
      if (!begins) first = rect;
      begins ||= verse.id;
      ends = verse.id;
    } else {
      before = verse.id;
      running = verse;
    }
  }
  app.pageAt = begins || before;
  if (!app.reading) return;
  // The reader's place is where the page's first line is: in the verse running on from the
  // page before, if it has a line here above the first verse that begins here.
  const tail = running ? lastRect(running) : undefined;
  const runs = !!tail && tail.left >= box.left - 1 && tail.left < box.right && (!first || tail.top < first.top - 2);
  placeRead(app, runs ? before : app.pageAt, ends || app.pageAt);
}

/** The next or the previous page; past either end of what is drawn, the next or previous chapter. */
function turnPage(app: App, step: -1 | 1): void {
  const pager = pagerOf(app);
  if (!pager) return void stepBy(app, step);
  if (app.reading) reveal(app, false);
  app.aim = '';
  const to = Math.round(pager.scrollLeft / pageStep(pager)) + step;
  if (to >= 0 && to < pageCount(pager)) return showPage(app, pager, to);
  const reading = app.reading;
  if (reading && step < 0 && reading.first > 1) return void readBack(app, reading);
  if (reading && step > 0 && reading.last < reading.book.chapters.length) {
    // The next chapter is fetched before it is reached; here it was not there in time, or could not be had.
    return void extendRead(app, true).then((grew) => (grew ? turnPage(app, 1) : toast(app, 'The next chapter could not be loaded.')));
  }
  app.landLast = step < 0;
  if (reading && app.route.kind === 'read' && stepChapter(app.route.ref, step, app.books)) app.carry = true;
  void stepBy(app, step);
}

/** The place being read from, if the page shown is one. */
function placeNow(app: App): ReadingPlace | undefined {
  return app.settings.place ? app.settings.places.find((place) => place.id === app.settings.place) : undefined;
}

/** How far through its book a verse is, in hundredths. */
function progress(book: Readonly<Book>, chapter: number, verse: number): number {
  const total = book.chapters.reduce((sum, verses) => sum + verses, 0);
  const done = book.chapters.slice(0, chapter - 1).reduce((sum, verses) => sum + verses, 0) + Math.max(verse - 1, 0);
  return Math.round((100 * done) / Math.max(total, 1));
}

/** Moves a place one step earlier or later among the reader's places. */
function reorderPlace(app: App, id: string, by: -1 | 1): void {
  const { places } = app.settings;
  const at = places.findIndex((place) => place.id === id);
  const other = places[at + by];
  const place = places[at];
  if (!place || !other) return;
  places[at] = other;
  places[at + by] = place;
  saveSettings(app.host, app.settings);
  drawPlaces(app);
}

/** The reader's places in the order they were made, each as an address and in words. */
function readingPlaces(app: App): { id: string; now: boolean; hash: string; label: string; percent: number }[] {
  return app.settings.places.flatMap((place) => {
    const ref = parseVerseId(place.at);
    const book = ref && app.books.find((b) => b.code === ref.book);
    if (!ref || !book) return [];
    return [{ id: place.id, now: place.id === app.settings.place, hash: '#/' + formatVerseId(ref).replace(/\./g, '/'), label: formatReference({ ...ref, verse: 0 }, app.books), percent: progress(book, ref.chapter, ref.verse) }];
  });
}

/** Goes to one of the reader's places, which is then the one read from. */
function goToPlace(app: App, id: string): void {
  const place = readingPlaces(app).find((p) => p.id === id);
  if (!place) return;
  if (location.hash === place.hash) {
    app.settings.place = id;
    saveSettings(app.host, app.settings);
    return drawPlaces(app);
  }
  app.going = id;
  location.hash = place.hash;
}

/** Brings the place last read from to the page shown, to be read from here. */
function movePlace(app: App): void {
  const place = app.settings.places.find((p) => p.id === app.lastPlace);
  if (!place || app.route.kind !== 'read') return;
  place.at = formatVerseId(app.route.ref);
  place.when = Date.now();
  app.settings.place = place.id;
  saveSettings(app.host, app.settings);
  drawPlaces(app);
}

/** Makes the page shown a new place, and the one read from. */
function addPlace(app: App): void {
  if (app.route.kind !== 'read') return;
  const id = Date.now().toString(36);
  app.settings.places.push({ id, at: formatVerseId(app.route.ref), when: Date.now() });
  app.settings.place = id;
  saveSettings(app.host, app.settings);
  drawPlaces(app);
}

/**
 * The reader's places at the foot of a page being read: the one read from marked, the
 * others a tap away, and a way to keep this page as one more.
 */
function drawPlaces(app: App): void {
  const row = app.el.readbar.querySelector('.threads');
  if (!row) return;
  clear(row);
  const places = readingPlaces(app);
  row.append(
    ...places.map((place, index) =>
      h('button', { type: 'button', class: 'thread', dataset: { place: place.id }, 'aria-pressed': String(place.now), title: place.now ? 'The place you are reading from: it moves as you turn the page' : `Go back to this place (${index + 1})` }, place.label),
    ),
    h('button', { type: 'button', class: 'thread add', dataset: { place: '+' }, title: 'Keep this page as a place to come back to' }, places.length ? '+' : '+ Keep a place here'),
  );
  // Gone elsewhere, the place that was being read from stays where it was. It can be brought here instead.
  const left = app.settings.place ? undefined : places.find((place) => place.id === app.lastPlace);
  if (left) row.prepend(h('button', { type: 'button', class: 'thread add', dataset: { place: 'move' }, title: `Read from here: the place at ${left.label} comes to this page` }, `Move ${left.label} here`));
}

/** Sets a chapter that was just drawn into pages, and keeps it on its page as its size changes. */
function setPages(app: App, pager: HTMLElement, at: string): void {
  app.pageWatch?.disconnect();
  showPage(app, pager, pageOf(pager, at));
  // Only a change of size: the first report, of the size it already has, must not move the page.
  let size = `${pager.clientWidth}x${pager.clientHeight}`;
  app.pageWatch = new ResizeObserver(() => {
    const now = `${pager.clientWidth}x${pager.clientHeight}`;
    if (now === size) return;
    size = now;
    // What stood in for chapters taken away was measured for the old size.
    pager.querySelectorAll('.spacer, .colbreak, .colskip').forEach((spacer) => spacer.remove());
    settle(app);
  });
  app.pageWatch.observe(pager);
  pager.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const now = Date.now();
      if (now - app.wheeled < 320 || Math.abs(event.deltaY) + Math.abs(event.deltaX) < 8) return;
      app.wheeled = now;
      turnPage(app, event.deltaY + event.deltaX > 0 ? 1 : -1);
    },
    { passive: false },
  );
  let from: { x: number; y: number } | null = null;
  pager.addEventListener('pointerdown', (event) => (from = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY }));
  pager.addEventListener('pointerup', (event) => {
    if (!from) return;
    const dx = event.clientX - from.x;
    if (Math.abs(dx) > 48 && Math.abs(dx) > 2 * Math.abs(event.clientY - from.y)) {
      app.swallow = true;
      turnPage(app, dx < 0 ? 1 : -1);
    }
    from = null;
  });
}

/* ---------------------------------------------------------------- reading */

/** Whether the page is one being read: the text alone, in pages, its chapters following one another. */
function isReading(app: App): boolean {
  return app.settings.mode === 'read' && app.route.kind === 'read';
}

/** Shows which view is chosen, on the switch and on the button that stands for it where there is no room. */
function syncViews(app: App): void {
  app.el.views.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset['view'] === app.settings.view)));
  app.el.viewbtn.textContent = VIEW_LABELS[app.settings.view] + ' ▾';
}

function chooseTranslation(app: App, name: string): void {
  app.settings.translation = name;
  saveSettings(app.host, app.settings);
  if (app.route.kind === 'read') renderChapter(app);
  app.relist?.();
  renderPanel(app);
}

/** Keeps the shell in step with the mode: the bar is part of the page while studying, and over it while reading. */
function syncMode(app: App): void {
  const reading = isReading(app);
  app.root.classList.toggle('mode-read', reading);
  if (!reading) {
    window.clearTimeout(app.revealTimer);
    app.root.classList.remove('reveal');
    app.reading = null;
    app.look = null;
  }
  app.root.classList.toggle('route-read', app.route.kind === 'read');
  app.root.querySelectorAll<HTMLElement>('.modes [data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset['mode'] === app.settings.mode)));
  // A word's places have their own choice of view, by the list: the bar's would change the text being read.
  app.root.classList.toggle('route-word', app.route.kind === 'word' || app.route.kind === 'list' || app.route.kind === 'letters');
  syncViews(app);
}

/**
 * Shows or hides what a page being read leaves out: the bar, the place, and a number at each
 * verse's beginning. Shown, it goes again by itself unless it is in use.
 */
function reveal(app: App, on: boolean, linger = 5000): void {
  window.clearTimeout(app.revealTimer);
  app.root.classList.toggle('reveal', on && isReading(app));
  if (!on) return;
  app.revealTimer = window.setTimeout(() => {
    const busy = !!app.panel || app.el.dialog.open || document.activeElement === app.el.search || !!app.root.querySelector('.bar:hover, .readbar:hover');
    reveal(app, busy, 2500);
  }, linger);
}

function sectionOf(chapter: number): string {
  return 'c' + chapter;
}

/** The chapter and verse an element's id names while reading ("v5-12"). */
function readPlace(id: string): { chapter: number; verse: number } | null {
  const found = /^v(\d+)-(\d+)$/.exec(id);
  return found ? { chapter: Number(found[1]), verse: Number(found[2]) } : null;
}

/**
 * Records where the page shown is: for the bar, for the address, and for opening here again.
 * Then sees to it that the text goes on past the pages drawn.
 */
function placeRead(app: App, fromId: string, toId: string): void {
  const reading = app.reading;
  const from = readPlace(fromId);
  if (!reading || !from) return;
  const to = readPlace(toId) ?? from;
  const { book } = reading;
  const ref: Reference = { book: book.code, chapter: from.chapter, verse: from.verse };
  app.route = { kind: 'read', ref };
  app.chapter = reading.chapters.get(from.chapter) ?? app.chapter;
  app.settings.last = formatVerseId(ref);
  app.pageEnd = formatVerseId({ book: book.code, chapter: to.chapter, verse: to.verse });
  // The place being read from follows the page.
  const place = placeNow(app);
  if (place) {
    place.at = app.settings.last;
    place.when = Date.now();
  }
  saveSettings(app.host, app.settings);
  history.replaceState(null, '', '#/' + app.settings.last.replace(/\./g, '/'));
  const end = to.chapter !== from.chapter ? `–${to.chapter}:${to.verse}` : to.verse !== from.verse ? `–${to.verse}` : '';
  const percent = progress(book, from.chapter, from.verse);
  // At rest the margins say only the book and how far; asked, the bar says the verses too.
  app.el.place.textContent = `${book.name} ${from.chapter}:${from.verse}${end}`;
  app.el.runhead.textContent = book.written ?? book.name;
  setTitle(app, `${book.name} ${from.chapter}`);
  app.el.runfoot.textContent = `${percent}%`;
  drawPlaces(app);
  void extendRead(app, false);
}

/**
 * Draws the chapter after the last, when the page shown is near the end of what is drawn (or,
 * asked for outright, now). Chapters read and left well behind are then taken away.
 */
async function extendRead(app: App, now: boolean): Promise<boolean> {
  const reading = app.reading;
  const pager = pagerOf(app);
  if (!reading || !pager || reading.fetching || reading.last >= reading.book.chapters.length) return false;
  if (!now && Math.round(pager.scrollLeft / pageStep(pager)) < pageCount(pager) - 2) return false;
  reading.fetching = true;
  const chapter = await loadChapter(app.library, reading.book, reading.last + 1).catch(() => null);
  reading.fetching = false;
  // The page may have been drawn again meanwhile (a view, a setting); the chapter goes onto the one there now.
  const article = app.reading === reading ? pagerOf(app)?.querySelector<HTMLElement>('.chapter') : null;
  if (!chapter || !article) return false;
  reading.last += 1;
  reading.chapters.set(reading.last, chapter);
  article.append(readSection(app, reading.book, chapter));
  if (reading.last === reading.book.chapters.length) article.append(bookEnd(app, reading.book, chapter));
  trimRead(app, reading);
  void extendRead(app, false);
  return true;
}

/**
 * Takes away the chapters well behind the page shown. What comes after them is set exactly as
 * it was: the first chapter left keeps its place in its page, held there by a blank of the
 * height the text before it took, so no line on the page shown moves.
 */
function trimRead(app: App, reading: ReadWindow): void {
  const pager = pagerOf(app);
  const here = app.route.kind === 'read' ? app.route.ref.chapter : 0;
  const keep = here - 1;
  if (!pager || reading.last - reading.first + 1 <= READ_CHAPTERS || keep <= reading.first) return;
  const section = document.getElementById(sectionOf(keep));
  const rect = section?.getClientRects()[0];
  if (!section || !rect) return;
  const box = pager.getBoundingClientRect();
  // Where two columns make a page, what is kept stays in the column of the pair it was in.
  const columns = columnAt(pager, rect);
  const across = columnsOf(pager);
  const pages = Math.floor(columns / across);
  const offset = rect.top - box.top + (columns % across) * (pager.querySelector<HTMLElement>('.chapter')?.clientHeight ?? 0);
  const at = pager.scrollLeft;
  for (let chapter = reading.first; chapter < keep; chapter += 1) {
    document.getElementById(sectionOf(chapter))?.remove();
    reading.chapters.delete(chapter);
  }
  reading.first = keep;
  section.classList.remove('top');
  if (offset > 0.5) section.prepend(h('div', { class: 'spacer', style: `height:${offset}px` }));
  pager.scrollLeft = at - pages * pageStep(pager);
}

/**
 * The page before the first drawn: the chapter before is drawn ahead of it. What was first
 * still begins its own page, so the pages already read are the same pages on the way forward.
 */
async function readBack(app: App, reading: ReadWindow): Promise<void> {
  if (reading.fetching) return;
  reading.fetching = true;
  const chapter = await loadChapter(app.library, reading.book, reading.first - 1).catch(() => null);
  reading.fetching = false;
  const pager = app.reading === reading ? pagerOf(app) : null;
  const article = pager?.querySelector<HTMLElement>('.chapter');
  const first = document.getElementById(sectionOf(reading.first));
  if (!chapter) return toast(app, 'The chapter before could not be loaded.');
  if (!pager || !article || !first) return;
  first.classList.add('top');
  reading.first -= 1;
  reading.chapters.set(reading.first, chapter);
  const before = readSection(app, reading.book, chapter);
  article.prepend(before);
  // Of two pages side by side, what was first stays on the left: the chapter before it ends with an empty page if it must.
  const rect = firstRect(first);
  if (rect && columnAt(pager, rect) % columnsOf(pager)) before.append(h('div', { class: 'colskip' }));
  showPage(app, pager, pageOf(pager, first.id) - 1);
}

/** One chapter of a text being read: a mark where it begins, then its verses as running text. */
function readSection(app: App, book: Readonly<Book>, chapter: Readonly<Chapter>): HTMLElement {
  const section = h('section', { class: 'chap', id: sectionOf(chapter.chapter), 'aria-label': `Chapter ${chapter.chapter}` });
  const view = app.settings.view;
  // A book opens with its title; a later chapter with an ornament, which shows its number when asked.
  if (chapter.chapter === 1) {
    // In the literal view the book's name heads it, and the old title's words stand under the name as a smaller line.
    const under = view === 'reading' && chapter.title;
    const title = h('div', { class: 'title', role: 'heading', 'aria-level': '1', 'aria-label': book.name }, ...(under ? [book.written ?? book.name] : bookTitle(app, book, chapter, view)));
    // A translation's title can run to a sentence: it is set smaller, so it heads the page without filling it.
    if (view === 'translation' && (title.textContent?.length ?? 0) > 24) title.classList.add('long');
    section.append(title);
    if (under) {
      title.classList.add('named');
      section.append(h('div', { class: 'undertitle' }, ...bookTitle(app, book, chapter, view)));
    }
  }
  else section.append(h('div', { class: 'ornament' }, h('span', { class: 'mid' }, h('span', { class: 'orn' }), h('span', { class: 'chn' }, String(chapter.chapter)))));
  const rtl = view === 'interlinear' && chapter.lang === 'hbo' && hebrewRunsRight(app);
  const flows = flowOf(app, chapter, view, 'float', rtl);
  if (flows.some((flow) => flow.childNodes.length)) section.append(...flows);
  else section.append(h('p', { class: 'flow dim' }, 'Nothing of yours is written in this chapter yet.'));
  return section;
}

/** What closes a book being read: the way on, and whose work the text is. */
function bookEnd(app: App, book: Readonly<Book>, chapter: Readonly<Chapter>): HTMLElement {
  const next = stepChapter({ book: book.code, chapter: book.chapters.length, verse: 0 }, 1, app.books);
  return h(
    'div',
    { class: 'bookend' },
    h('nav', { class: 'turn' }, h('span', null), next ? h('a', { href: '#/' + formatVerseId(next).replace(/\./g, '/') }, formatReference(next, app.books) + ' →') : h('span', null)),
    credits(app, chapter),
  );
}

/** Draws the chapters being read as one text in pages, at the place they were, or at the first page. */
function renderRead(app: App, chapter: Readonly<Chapter>, book: Readonly<Book>, kept: string): void {
  let reading = app.reading;
  if (!reading || reading.book !== book || !reading.chapters.has(chapter.chapter)) {
    reading = app.reading = { book, chapters: new Map([[chapter.chapter, chapter]]), first: chapter.chapter, last: chapter.chapter, fetching: false };
    kept = '';
  }
  const view = app.settings.view;
  const article = h('article', { class: chapterClass(app, chapter, view) });
  for (let at = reading.first; at <= reading.last; at += 1) {
    const drawn = reading.chapters.get(at);
    if (drawn) article.append(readSection(app, book, drawn));
  }
  if (reading.last === book.chapters.length) article.append(bookEnd(app, book, chapter));
  const pager = h('div', { class: 'pager' }, article);
  clear(app.el.readbar);
  const tools = view === 'interlinear' ? glossSwitch(app) : view === 'translation' ? translationSwitch(app) : null;
  app.el.readbar.append(
    h('span', { class: 'threads', role: 'group', 'aria-label': 'Your places' }),
    ...(tools ? [tools] : []),
  );
  app.el.page.append(pager);
  holdToStudy(app, pager);
  makeRoom(app);
  setPages(app, pager, kept);
  // Drawn again before a page was turned (the lexicon came, a view was chosen): still at the verse opened at.
  if (kept && app.aim) settle(app);
}

/** A word held down while reading is opened for study, where it stands. */
function holdToStudy(app: App, pager: HTMLElement): void {
  let timer = 0;
  let from = { x: 0, y: 0 };
  const stop = (): void => {
    window.clearTimeout(timer);
    timer = 0;
  };
  pager.addEventListener('pointerdown', (event) => {
    stop();
    const word = (event.target as HTMLElement).closest<HTMLElement>('.w[data-t]');
    if (!word || event.button !== 0) return;
    from = { x: event.clientX, y: event.clientY };
    timer = window.setTimeout(() => {
      timer = 0;
      app.swallow = true;
      lookAt(app, word, { kind: 'word', verse: Number(word.dataset['v']), token: Number(word.dataset['t']) });
    }, 520);
  });
  pager.addEventListener('pointermove', (event) => {
    if (timer && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 8) stop();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) pager.addEventListener(type, stop);
  // Under a finger a hold would otherwise call up the system's own menu over the word.
  pager.addEventListener('contextmenu', (event) => {
    if (app.swallow || timer) event.preventDefault();
  });
}

/**
 * Shown once, to a reader who has not seen it: a page being read has nothing on it to say
 * how it is handled. It goes at the first press or key, or of itself, and is not shown again.
 */
function showHint(app: App): void {
  const pointing = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hint = h(
    'div',
    { class: 'hint', role: 'status' },
    ...(pointing ? ['Click a word to open it', 'Move to the top for the menu', 'Click an edge, or press ← →, to turn the page'] : ['Hold a word to open it', 'Tap the middle for the menu', 'Tap an edge to turn the page']).map((line) => h('span', null, line)),
    h('a', { href: '#/guide' }, 'What this is'),
  );
  app.root.append(hint);
  let timer = 0;
  const done = (): void => {
    window.clearTimeout(timer);
    window.removeEventListener('pointerdown', done, true);
    window.removeEventListener('keydown', done, true);
    hint.classList.add('gone');
    window.setTimeout(() => hint.remove(), 600);
    app.settings.hinted = true;
    saveSettings(app.host, app.settings);
  };
  timer = window.setTimeout(done, 12000);
  window.addEventListener('pointerdown', done, true);
  window.addEventListener('keydown', done, true);
}

/** The widest the panel may be made now: the page beside it keeps room for a line, and stays laid out as it is. */
function panelLimit(app: App): number {
  const { root, settings } = app;
  let page = 340;
  if (isReading(app)) page = (root.classList.contains('spread') ? 60 * settings.size + PAGE_GAP : 30 * settings.size) + 52;
  return Math.max(PANEL_MIN, Math.min(PANEL_MAX, root.clientWidth - page - 1));
}

/**
 * The panel as wide as was asked for, or as wide as there is room for now. Where it lies over
 * the page it is no wider than it comes, whatever was asked for beside a page being studied.
 */
function fitPanel(app: App): void {
  const { root, settings } = app;
  const lying = root.classList.contains('over') || root.classList.contains('sheeted');
  const width = lying ? Math.min(settings.panelWidth, PANEL_DEFAULT) : Math.min(settings.panelWidth, panelLimit(app));
  root.style.setProperty('--panel-width', width + 'px');
}

/** The edge between the page and the panel is dragged to give either more room; the width is kept. */
function gripPanel(app: App): void {
  const { grip } = app.el;
  const set = (width: number, keep: boolean): void => {
    app.settings.panelWidth = Math.round(Math.max(PANEL_MIN, Math.min(panelLimit(app), width)));
    fitPanel(app);
    if (keep) saveSettings(app.host, app.settings);
  };
  let from: { x: number; width: number } | null = null;
  grip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    from = { x: event.clientX, width: app.el.panel.getBoundingClientRect().width };
    grip.setPointerCapture(event.pointerId);
    app.root.classList.add('gripping');
  });
  grip.addEventListener('pointermove', (event) => {
    if (from) set(from.width + from.x - event.clientX, false);
  });
  const done = (): void => {
    if (!from) return;
    from = null;
    app.root.classList.remove('gripping');
    saveSettings(app.host, app.settings);
  };
  grip.addEventListener('pointerup', done);
  grip.addEventListener('pointercancel', done);
  // A press here is not a press on the page: it turns no page and opens no word.
  grip.addEventListener('click', (event) => event.stopPropagation());
  grip.addEventListener('dblclick', () => set(PANEL_DEFAULT, true));
  grip.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowLeft' ? 24 : event.key === 'ArrowRight' ? -24 : 0;
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    set(app.settings.panelWidth + step, true);
  });
}

/**
 * Opens a word or a verse of the page being read beside it. The page is not drawn again and
 * no line of it moves: what is opened comes to the reader, who has not gone anywhere.
 */
function lookAt(app: App, within: HTMLElement, panel: NonNullable<Panel>): void {
  const chapter = app.reading?.chapters.get(Number(within.closest<HTMLElement>('.chap')?.id.slice(1)));
  if (!chapter) return;
  app.look = chapter;
  setPanel(app, panel);
  reveal(app, true);
}

/**
 * Room for the panel beside a page being read, without setting the page again: beside the
 * text where the window is wide enough for both, else a sheet over the foot of the page,
 * and the page raised so that what was opened is not under it.
 */
function makeRoom(app: App): void {
  const { root } = app;
  const pager = isReading(app) ? pagerOf(app) : null;
  if (!pager) {
    root.classList.remove('sheeted', 'spread', 'over', 'panel-left');
    root.style.removeProperty('--lift');
    fitPanel(app);
    return;
  }
  const { size } = app.settings;
  const sheet = root.clientWidth < 30 * size + 52 + Math.min(app.settings.panelWidth, PANEL_DEFAULT);
  root.classList.toggle('sheeted', sheet);
  // Two pages side by side where each has room for a full line or near it.
  const spread = app.settings.spread && root.clientWidth >= 52 * size + PAGE_GAP + 52;
  root.classList.toggle('spread', spread);
  // Too narrow for both pages and the panel: the panel lies over the page not being looked at, and neither is set again.
  const over = spread && root.clientWidth < 60 * size + PAGE_GAP + 52 + Math.min(app.settings.panelWidth, PANEL_DEFAULT);
  root.classList.toggle('over', over);
  fitPanel(app);
  if (over && app.panel) {
    const at = app.el.page.querySelector<HTMLElement>('.w.sel, .vsel');
    const rect = at ? firstRect(at) : undefined;
    const box = pager.getBoundingClientRect();
    if (rect) root.classList.toggle('panel-left', rect.left + rect.width / 2 > box.left + box.width / 2);
  }
  let lift = 0;
  if (sheet && app.panel) {
    const was = parseFloat(root.style.getPropertyValue('--lift')) || 0;
    const at = app.el.page.querySelector<HTMLElement>('.w.sel, .vsel');
    const rect = at?.getClientRects()[0];
    // The sheet takes at most so much of the window (56vh in the stylesheet).
    const foot = window.innerHeight * 0.44;
    // Already in sight above the sheet: the page stays where it is.
    if (rect) lift = was && rect.bottom + 18 <= foot && rect.top >= 56 ? was : Math.max(0, Math.round(rect.bottom + was + 18 - foot));
  }
  root.style.setProperty('--lift', lift + 'px');
}

/** A change of the whole page made as one picture fading into the next, where the browser can. */
function gently(change: () => void): void {
  if (typeof document.startViewTransition !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  document.startViewTransition(change);
}

function setMode(app: App, mode: Settings['mode']): void {
  if (app.settings.mode === mode) return;
  gently(() => changeMode(app, mode));
}

function changeMode(app: App, mode: Settings['mode']): void {
  if (app.settings.mode === mode) return;
  // What stood open beside the page being read stays open over the same verse.
  const keep = mode === 'study' && app.look && app.route.kind === 'read' ? app.panel : null;
  // Study is entered at a point: the word or verse open beside the page, else the verse heading the
  // page. Where that stood in the window is where it will stand, and the rest is set around it.
  const point = mode === 'study' && isReading(app) ? (keep ? app.el.page.querySelector<HTMLElement>('.w.sel, .vsel') : document.getElementById(app.pageAt)) : null;
  const stood = point ? firstRect(point)?.top : undefined;
  // The page left for study, its first verse and its last: gone back to, while any of it is still in sight.
  if (mode === 'study' && app.route.kind === 'read') {
    app.left = formatVerseId(app.route.ref);
    app.leftEnd = app.pageEnd;
  }
  if (keep && app.look) {
    app.chapter = app.look;
    app.route = { kind: 'read', ref: { book: app.look.book, chapter: app.look.chapter, verse: keep.verse } };
  }
  app.look = null;
  // Reading keeps its place as it goes. Studying, the place is the verse at the top of what is in view.
  let verse = app.route.kind === 'read' ? app.route.ref.verse : 0;
  if (mode === 'read' && app.route.kind === 'read') {
    const top = app.el.page.getBoundingClientRect().top;
    const at = pagerOf(app) ? app.pageAt : ([...app.el.page.querySelectorAll<HTMLElement>('.verse')].find((v) => v.getBoundingClientRect().bottom > top + 4)?.id ?? '');
    verse = Number(at.slice(1)) || 0;
    // Back from a look at the page just read: to the very page, while a verse of it is still in sight.
    const left = parseVerseId(app.left);
    const end = parseVerseId(app.leftEnd);
    if (left && left.book === app.route.ref.book && left.chapter === app.route.ref.chapter) {
      const box = app.el.page.getBoundingClientRect();
      const last = end && end.chapter === left.chapter ? end.verse : Infinity;
      const seen = [...app.el.page.querySelectorAll<HTMLElement>('.verse[id], .flow [id^="v"]')].some((v) => {
        const n = Number(v.id.slice(1));
        const rect = v.getClientRects()[0];
        return n >= left.verse && n <= last && !!rect && rect.bottom > box.top && rect.top < box.bottom;
      });
      if (seen) verse = left.verse;
    }
  }
  app.settings.mode = mode;
  saveSettings(app.host, app.settings);
  app.reading = null;
  if (app.route.kind !== 'read') return syncMode(app);
  app.route = { kind: 'read', ref: { ...app.route.ref, verse } };
  app.el.place.textContent = formatReference({ ...app.route.ref, verse: 0 }, app.books);
  history.replaceState(null, '', '#/' + formatVerseId(app.route.ref).replace(/\./g, '/'));
  app.panel = keep;
  renderPanel(app);
  renderChapter(app);
  makeRoom(app);
  land(app, verse, mode === 'study', true);
  if (stood !== undefined && !pagerOf(app)) {
    const { page } = app.el;
    const at = keep?.kind === 'word' ? page.querySelector<HTMLElement>('.w.sel') : document.getElementById('v' + verse);
    const now = at ? firstRect(at) : undefined;
    if (now) page.scrollTo({ top: page.scrollTop + now.top - Math.max(stood, page.getBoundingClientRect().top + 10), behavior: 'instant' });
  }
  if (mode === 'read') reveal(app, true, 2500);
}

/**
 * Sets a verse gone to at the head of a page, as it was when the page was left: the page
 * before ends where the verse begins, as it would at a chapter's end.
 */
function topOfPage(pager: HTMLElement, target: HTMLElement): void {
  pager.querySelectorAll('.colbreak').forEach((mark) => mark.remove());
  const rect = firstRect(target);
  if (!rect || target.closest('.chap')?.querySelector('.verse') === target) return;
  const line = parseFloat(getComputedStyle(target).lineHeight) || 30;
  if (rect.top - pager.getBoundingClientRect().top < line * 0.7) return;
  target.before(h('span', { class: 'colbreak' }));
}

/**
 * The text was set again under the page (a font arrived): the page is put back at the verse
 * it was opened at, or at the verse it showed.
 */
function settle(app: App): void {
  const pager = pagerOf(app);
  if (!pager) return;
  const target = app.reading && app.aim ? document.getElementById(app.aim) : null;
  if (target) topOfPage(pager, target);
  showPage(app, pager, pageOf(pager, target?.id ?? app.pageAt));
}

/** Brings a verse of the chapter just drawn into view, or the chapter's beginning. */
function land(app: App, verse: number, flash: boolean, fresh: boolean): void {
  const chapter = app.chapter;
  if (!chapter) return;
  const idOf = (n: number): string => (app.reading ? `v${chapter.chapter}-${n}` : `v${n}`);
  const target = verse > 0 ? document.getElementById(idOf(verse)) : null;
  const pager = pagerOf(app);
  if (pager) {
    const last = app.landLast && !target;
    app.landLast = false;
    app.pageAt = '';
    app.aim = app.reading && target ? target.id : '';
    if (app.reading && target) topOfPage(pager, target);
    // Turning back into a chapter lands where its last verse begins, not on what comes after it.
    showPage(app, pager, target ? pageOf(pager, target.id) : last ? pageOf(pager, idOf(chapter.verses.at(-1)?.n ?? 0)) : 0);
    if (flash) target?.classList.add('flash');
  } else if (target) {
    // At once: the verse is where the reader already is, not somewhere to be travelled to.
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    if (flash) target.classList.add('flash');
  } else if (fresh) app.el.page.scrollTop = 0;
}

function applyAppearance(app: App): void {
  const dark = app.settings.theme === 'dark' || (app.settings.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  app.root.dataset['theme'] = dark ? 'dark' : 'light';
  app.root.classList.toggle('no-punct', !app.settings.punctuation);
  app.root.style.setProperty('--reading-size', app.settings.size + 'px');
  fitPanel(app);
}

function toast(app: App, message: string): void {
  const { toast: el } = app.el;
  el.textContent = message;
  el.hidden = false;
  window.clearTimeout(Number(el.dataset['timer'] ?? 0));
  el.dataset['timer'] = String(window.setTimeout(() => (el.hidden = true), 2200));
}

// ---------------------------------------------------------------- routes

function parseHash(app: App, hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (parts[0] === 'word' && (parts[1] === 'grc' || parts[1] === 'hbo') && parts[2]) {
    return { kind: 'word', lang: parts[1], key: parts.slice(2).join('/') };
  }
  if (parts[0] === 'issue' && parts[1]) return { kind: 'issue', file: parts[1] };
  if (parts[0] === 'sources') return { kind: 'sources' };
  if (parts[0] === 'guide') return { kind: 'guide' };
  if (parts[0] === 'letters') return { kind: 'letters', lang: parts[1] === 'grc' || parts[1] === 'hbo' ? parts[1] : null };
  if (parts[0] === 'mine') return { kind: 'mine' };
  if (parts[0] === 'list') return { kind: 'list', name: parts.slice(1).join('/') };
  const ref = parseVerseId(parts.slice(0, 3).join('.'));
  const book = ref && app.books.find((b) => b.code === ref.book);
  if (ref && book && ref.chapter <= book.chapters.length) return { kind: 'read', ref };
  return { kind: 'read', ref: parseVerseId(app.settings.last) ?? { book: 'jhn', chapter: 1, verse: 0 } };
}

/** Names the place in the window's title, which is what a bookmark, a history and a shared link show. */
function setTitle(app: App, place: string): void {
  document.title = place ? `${place} · ${app.title}` : app.title;
}

function wordHash(lang: Language, key: string): string {
  return `#/word/${lang}/${encodeURIComponent(key)}`;
}

async function showRoute(app: App, route: Route): Promise<void> {
  const generation = ++app.generation;
  const carry = app.carry;
  const going = app.going;
  app.carry = false;
  app.going = '';
  app.route = route;
  app.relist = null;
  app.panel = null;
  app.look = null;
  renderPanel(app);
  syncMode(app);
  if (route.kind !== 'read') app.el.page.classList.remove('paged');
  if (route.kind === 'read') {
    const book = app.books.find((b) => b.code === route.ref.book);
    if (!book) return;
    app.el.place.textContent = formatReference({ ...route.ref, verse: 0 }, app.books);
    setTitle(app, formatReference(route.ref, app.books));
    app.settings.last = formatVerseId({ ...route.ref, verse: 0 });
    saveSettings(app.host, app.settings);
    const sameChapter = app.chapter && app.chapter.book === book.code && app.chapter.chapter === route.ref.chapter;
    if (!sameChapter) {
      app.el.page.classList.add('loading');
      app.failure = '';
      const chapter = await loadChapter(app.library, book, route.ref.chapter).catch((error: unknown) => {
        app.failure = describeLoadError(error);
        return null;
      });
      if (generation !== app.generation) return;
      app.el.page.classList.remove('loading');
      app.chapter = chapter;
    }
    // A place asked for begins its own text: the chapter named is the first drawn.
    app.reading = null;
    // The place being read from stays so when gone to, or read on into the next book, or
    // opened where it was left. Any other way of coming here leaves it where it was.
    if (going) app.settings.place = going;
    else if (!carry && placeNow(app)?.at !== formatVerseId(route.ref)) {
      app.lastPlace = app.settings.place || app.lastPlace;
      app.settings.place = '';
    }
    renderChapter(app);
    const linked = app.linked;
    // The lexicon, when it comes, may have the chapter drawn again: the verse a link named is marked on that page too.
    void needLexicon(app, book.lang).then(() => {
      if (linked && generation === app.generation) document.getElementById(`v${route.ref.verse}`)?.classList.add('flash');
    });
    // The chapter after this one is fetched ahead, so turning to it does not wait (and, where
    // what is fetched is kept, so it can be read with no connection).
    const ahead = stepChapter(route.ref, 1, app.books);
    const aheadBook = ahead && app.books.find((b) => b.code === ahead.book);
    if (ahead && aheadBook) void loadChapter(app.library, aheadBook, ahead.chapter).catch(() => undefined);
    // Opening where one left off needs no mark; a place gone to is marked.
    land(app, route.ref.verse, generation > 1 || app.linked, !sameChapter);
    app.linked = false;
  } else if (route.kind === 'word') {
    app.chapter = null;
    await renderWordPage(app, route.lang, route.key, generation);
  } else if (route.kind === 'mine') {
    app.chapter = null;
    renderMinePage(app);
  } else if (route.kind === 'list') {
    app.chapter = null;
    renderListPage(app, route.name);
  } else if (route.kind === 'letters') {
    app.chapter = null;
    await renderLettersPage(app, generation, route.lang);
  } else {
    app.chapter = null;
    const text = await (route.kind === 'sources' ? loadSourcesText(app.library) : route.kind === 'guide' ? loadGuideText(app.library) : loadIssueText(app.library, route.file)).catch(() => null);
    if (generation !== app.generation) return;
    clear(app.el.page);
    app.el.place.textContent = route.kind === 'sources' ? 'Sources' : route.kind === 'guide' ? 'Guide' : 'Notes';
    setTitle(app, app.el.place.textContent);
    const article = h('article', { class: 'issue' });
    article.innerHTML = text === null ? '<p>This page could not be loaded.</p>' : renderMarkdown(text);
    app.el.page.append(h('p', { class: 'crumb' }, h('a', { href: '#/' + app.settings.last.replace(/\./g, '/') }, '← Back to reading')), article);
    app.el.page.scrollTop = 0;
  }
}

async function stepBy(app: App, step: -1 | 1): Promise<void> {
  const from = app.route.kind === 'read' ? app.route.ref : parseVerseId(app.settings.last);
  const next = from && stepChapter(from, step, app.books);
  if (next) location.hash = '#/' + formatVerseId(next).replace(/\./g, '/');
}

/** Show or hide the glosses of the interlinear view, keeping the verse at the top of the page in place. */
function setGlosses(app: App, glosses: Settings['glosses']): void {
  app.settings.glosses = glosses;
  saveSettings(app.host, app.settings);
  if (app.route.kind !== 'read') return;
  const top = app.el.page.getBoundingClientRect().top;
  const at = [...app.el.page.querySelectorAll<HTMLElement>('div.verse')].find((v) => v.getBoundingClientRect().bottom > top);
  renderChapter(app);
  if (at && app.el.page.scrollTop > 0) document.getElementById(at.id)?.scrollIntoView({ block: 'start' });
}

/** Whether the interlinear sets Hebrew right to left: always when it stands alone, by the setting under glosses. */
function hebrewRunsRight(app: App): boolean {
  return app.settings.glosses !== 'all' || app.settings.hebrewOrder === 'rtl';
}

function setView(app: App, view: ViewName): void {
  app.settings.view = view;
  saveSettings(app.host, app.settings);
  syncViews(app);
  if (app.route.kind === 'read') renderChapter(app);
  else if (app.route.kind === 'word') void renderWordPage(app, app.route.lang, app.route.key, app.generation);
}

/** Loads a language's lexicon once; the chapter is drawn again if it was waiting on it. */
async function needLexicon(app: App, lang: Language): Promise<ReadonlyMap<string, LexiconEntry> | null> {
  const have = app.lexicon[lang];
  if (have) return have;
  const index = await loadLexiconIndex(app.library, lang).catch(() => null);
  if (!index) return null;
  const first = !app.lexicon[lang];
  app.lexicon[lang] = index;
  // The chapter was drawn before the lexicon came: draw it again if what it shows depends on it.
  const helped = app.settings.view === 'interlinear' && app.settings.glosses === 'rare';
  if (first && (keptOriginals(app.settings, lang).length || helped) && app.chapter?.lang === lang && app.route.kind === 'read') {
    renderChapter(app);
  }
  return index;
}

// ---------------------------------------------------------------- the text

const GLOSS_ORDER = ['all', 'rare', 'none'] as const;
/**
 * How much of the interlinear is on: English under all the words, under the rare ones, or
 * off, which leaves the original alone. The view's own name says what is being set.
 */
function glossLabel(_app: App, glosses: Settings['glosses']): string {
  return glosses === 'all' ? 'All' : glosses === 'rare' ? 'Rare' : 'Off';
}
const GLOSS_HINTS: Readonly<Record<Settings['glosses'], string>> = {
  all: 'The plain gloss under every word',
  rare: 'The gloss under the rarer words only, and none under a word you have marked as known',
  none: 'The original alone',
};
const RARE_STEPS = [10, 20, 50, 100, 200, 500] as const;

/** Whether the rarer-word helps gloss a word: it is used fewer times than the reader set, and is not one they know. */
function needsHelp(app: App, lang: Language, key: string): boolean {
  const entry = app.lexicon[lang]?.get(key);
  return !!entry && entry.count < app.settings.rareBelow && !isKnown(app.personal, lang, key);
}

/** Hebrew as written carries the chanting accents; a single word reads better without them. */
function tidyOriginal(text: string): string {
  return text.replace(/[\u0591-\u05af\u05bd]/g, '');
}

/** One view's words as nodes. A word shown in the original keeps its place and its link. */
/** Marks an editor put between the words: stops, commas, question marks, and the Hebrew verse end and bar. */
const PUNCTUATION = /[,.;·?׃׀]+/;

/** What follows a word, with any punctuation in it set apart so that it can be hidden. */
function afterNodes(after: string): (Node | string)[] {
  const found = PUNCTUATION.exec(after);
  if (!found) return after ? [after] : [];
  return [after.slice(0, found.index), h('span', { class: 'punct' }, found[0]), after.slice(found.index + found[0].length)].filter((part) => part !== '');
}

/** Whether a sentence ends with what follows a word of the English line. */
function endsSentence(after: string): boolean {
  return /[.?]/.test(after);
}

/**
 * Whether a verse's first word begins a sentence: it does at the head of a chapter, and after
 * a verse whose last mark is a stop. Only Greek is punctuated so; a book's title is not a sentence.
 */
function beginsSentence(chapter: Readonly<Chapter>, verse: Readonly<Verse>, kind: 'plain' | 'reading'): boolean {
  if (chapter.lang !== 'grc' || verse.n === 0) return false;
  const before = chapter.verses[chapter.verses.indexOf(verse) - 1];
  const last = before?.[kind][before[kind].length - 1];
  return !last || endsSentence(last[2]);
}

function viewNodes(app: App, chapter: Readonly<Chapter>, verse: Readonly<Verse>, kind: 'plain' | 'reading', ref: string | null, mark: string | null): (Node | string)[] {
  const lang = chapter.lang;
  const nodes: (Node | string)[] = [];
  // A capital belongs to the punctuation: it only repeats what the stop before it says, and goes when the stop does.
  let capital = app.settings.punctuation && beginsSentence(chapter, verse, kind);
  for (const [gloss, token, after] of verse[kind]) {
    const tok = token >= 0 ? verse.tokens[token] : undefined;
    if (!tok) {
      // In verse the pause ends a line; elsewhere it is printed.
      if (gloss === '/' && verse.lines) nodes.push(h('br', null));
      else nodes.push(h('span', { class: 'mark' + (gloss === '/' ? ' punct' : '') }, gloss), after);
      continue;
    }
    const key = tok[1];
    const original = isOriginal(app.settings, lang, key);
    let text = gloss;
    if (capital && !original && /\p{L}/u.test(text)) text = text.replace(/\p{L}/u, (letter) => letter.toUpperCase());
    if (capital && (original || /\p{L}/u.test(text))) capital = false;
    if (app.settings.punctuation && endsSentence(after)) capital = true;
    // What the build put before the word's own gloss ("of-", "they-") is grammar, not the
    // word, and stays in English before the original.
    let before = '';
    if (original) {
      const entry = app.lexicon[lang]?.get(key);
      const at = entry?.gloss ? gloss.lastIndexOf(entry.gloss) : -1;
      if (at > 0 && gloss[at - 1] === '-') before = gloss.slice(0, at);
      text = app.settings.script === 'translit' ? entry?.translit || entry?.lemma || tidyOriginal(tok[0]) : tidyOriginal(tok[0]);
    }
    const span = h(
      'span',
      { class: 'w' + (original ? ' orig' : '') + (mark === key ? ' hit' : '') + (tok[5] ? ' added' : '') + (verse.wj?.includes(token) ? ' wj' : ''), dataset: { v: String(verse.n), t: String(token), k: key, ...(ref ? { ref } : {}) }, title: original ? gloss : null, lang: original && app.settings.script === 'original' ? (lang === 'grc' ? 'grc' : 'he') : null },
      ...(original ? [...(before ? [h('span', { class: 'pre' }, ...glossNodes(before))] : []), lang === 'hbo' && app.settings.script === 'original' ? h('bdi', null, text) : text] : glossNodes(text)),
    );
    nodes.push(span, ...afterNodes(after));
  }
  return nodes;
}

/** The translation in use: the one chosen, or the first the data offers. */
function translationName(app: App): string {
  if (app.settings.translation === MINE) return MINE;
  return app.settings.translation in app.translations ? app.settings.translation : (Object.keys(app.translations)[0] ?? '');
}

function translationNodes(app: App, verse: Readonly<Verse>, id: string, name = translationName(app)): (Node | string)[] {
  if (name === MINE) return [app.personal.translation[id] ?? h('span', { class: 'dim' }, 'Not yet translated')];
  const lines = (verse.tr[name] ?? []).filter((line) => line[1]);
  if (!lines.length) return [h('span', { class: 'dim' }, 'Not in this translation')];
  const nodes: (Node | string)[] = [];
  for (const [eng, text, words, speech] of lines) {
    const said = (from: number): string => (speech?.some(([a, b]) => a <= from && from < b) ? ' wj' : '');
    const plain = (from: number, to: number): (Node | string)[] => {
      const out = pieces(text.slice(from, to));
      return said(from) && out.length ? [h('span', { class: 'wj' }, ...out)] : out;
    };
    // Where English numbering differs, say which English verse this is.
    if (eng !== id) nodes.push(h('span', { class: 'eng-ref' }, eng.split('.').slice(1).join(':')), ' ');
    const supplied = app.translations[name]?.supplied === true;
    // Text between brackets is slanted (the King James italics: words its translators
    // supplied); a bracket may open before a tagged word and close after it.
    let slanted = false;
    const pieces = (whole: string): (Node | string)[] => {
      // The King James marks its paragraphs with a pilcrow; the verses here are set in the text's own.
      const part = whole.replace(/¶\s*/g, '');
      if (!supplied) return [part];
      const out: (Node | string)[] = [];
      for (const piece of part.split(/([[\]])/)) {
        if (piece === '[') slanted = true;
        else if (piece === ']') slanted = false;
        else if (piece) out.push(slanted ? h('i', null, piece) : piece);
      }
      return out;
    };
    let at = 0;
    for (const [start, end, strong, token] of words ?? []) {
      nodes.push(...plain(at, start));
      const tok = token >= 0 ? verse.tokens[token] : undefined;
      // A tagged word points at the word of this verse with its number, and opens it like any other.
      if (tok) nodes.push(h('span', { class: 'w' + said(start), dataset: { v: String(verse.n), t: String(token), k: tok[1] } }, ...pieces(text.slice(start, end))));
      else nodes.push(h('span', { class: 'far' + said(start), dataset: { strong }, title: `${strong}: not a word of this verse in our text` }, ...pieces(text.slice(start, end))));
      at = end;
    }
    nodes.push(...plain(at, text.length), ' ');
  }
  return nodes;
}

/** The translation shown, on a button that opens the list of them. */
function translationSwitch(app: App): HTMLElement {
  const now = translationName(app);
  return h('button', { class: 'pick', type: 'button', dataset: { action: 'translations' }, title: 'Choose a translation' }, (now === MINE ? 'Mine' : (app.translations[now]?.short ?? now)) + ' ▾');
}

/** The translations and the reader's own, each with its name in full; one is chosen by pressing it. */
function translationList(app: App, chosen: () => void): HTMLElement {
  const now = translationName(app);
  const row = (name: string, short: string, full: string, note: string): HTMLElement =>
    h(
      'li',
      null,
      h('button', { type: 'button', class: name === now ? 'on' : '', 'aria-pressed': String(name === now), onclick: () => (chooseTranslation(app, name), chosen()) }, h('span', { class: 'short' }, short), h('span', { class: 'full' }, full, note ? h('span', { class: 'dim small' }, note) : null)),
    );
  return h(
    'ul',
    { class: 'translations' },
    ...Object.entries(app.translations).map(([name, source]) => row(name, source.short ?? name, source.name, source.credit.replace(source.name, '').replace(/^[\s,.]+/, '').split('. ').slice(0, 2).join('. '))),
    row(MINE, 'Mine', 'Your own translation', 'As far as you have written it'),
  );
}

function openTranslations(app: App): void {
  const { dialog } = app.el;
  clear(dialog);
  dialog.append(h('div', { class: 'sheet-head' }, h('h2', null, 'Translation'), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, '×')), translationList(app, () => dialog.close()));
  dialog.showModal();
}

function verseBody(app: App, chapter: Readonly<Chapter>, verse: Readonly<Verse>, view: LineKind, ref: string | null, mark: string | null): (Node | string)[] {
  const nodes = verseWords(app, chapter, verse, view, ref, mark);
  // Verse set as verse: in the original, a new line after each word a line ends with.
  if (verse.lines && (view === 'interlinear' || view === 'original')) {
    const line = nodes[0];
    if (line instanceof HTMLElement) {
      for (const end of verse.lines) {
        const next = line.querySelector(`.w[data-t="${end + 1}"]`);
        const whole = next?.closest('.unit, .helped') ?? next;
        // Among the interlinear's units a line is ended by an item as wide as the page.
        if (line.classList.contains('inter')) whole?.before(h('span', { class: 'lb' }), h('span', { class: 'tab' }));
        else whole?.before(h('br', null));
      }
    }
  }
  return nodes;
}

function verseWords(app: App, chapter: Readonly<Chapter>, verse: Readonly<Verse>, view: LineKind, ref: string | null, mark: string | null): (Node | string)[] {
  const id = `${chapter.book}.${chapter.chapter}.${verse.n}`;
  if (view === 'translation') return translationNodes(app, verse, id);
  // Without its glosses the original is set as text, spaced and joined as it is written.
  if (view === 'original') return [originalLine(chapter.lang, verse, ref, mark, null)];
  if (view === 'interlinear' && app.settings.glosses !== 'all') return [originalLine(chapter.lang, verse, ref, mark, app.settings.glosses === 'rare' ? app : null)];
  if (view === 'interlinear') return [interlinearLine(chapter.lang, verse, ref, mark, chapter.lang === 'hbo' && hebrewRunsRight(app))];
  return viewNodes(app, chapter, verse, view === 'plain' ? 'plain' : 'reading', ref, mark);
}

function renderChapter(app: App): void {
  const { page } = app.el;
  const chapter = app.chapter;
  // Drawn again in place (a setting, a view), a paged chapter stays at the verse it showed.
  const kept = page.querySelector('.pager') ? app.pageAt : '';
  app.pageWatch?.disconnect();
  app.pageWatch = null;
  clear(page);
  syncMode(app);
  page.classList.toggle('paged', (app.settings.paging || isReading(app)) && !!chapter && app.route.kind === 'read');
  if (!chapter || app.route.kind !== 'read') {
    page.append(
      h(
        'div',
        { class: 'notice' },
        h('p', null, 'This chapter could not be loaded. ', app.failure),
        h('p', null, h('button', { type: 'button', class: 'toggle', onclick: () => void showRoute(app, app.route) }, 'Try again')),
      ),
    );
    return;
  }
  const view = app.settings.view;
  const book = app.books.find((b) => b.code === chapter.book);
  if (book && isReading(app)) {
    renderRead(app, chapter, book, kept);
    return markSelection(app);
  }
  const rtl = view === 'interlinear' && chapter.lang === 'hbo' && hebrewRunsRight(app);
  const article = h('article', { class: chapterClass(app, chapter, view) });
  const heading = h('h1', null, h('span', { class: 'book' }, book?.name ?? chapter.book), ' ', h('span', { class: 'num' }, String(chapter.chapter)));
  // Writing one's own translation is done a verse to a line, whatever the layout chosen.
  const writing = view === 'translation' && translationName(app) === MINE;
  // A second text beside the first is set verse against verse, so each verse is a line.
  const beside = writing ? null : besideNow(app);
  const tool = view === 'interlinear' ? glossSwitch(app) : view === 'translation' ? translationSwitch(app) : null;
  article.append(h('div', { class: 'head' }, heading, h('span', { class: 'tools' }, ...(tool ? [tool] : []), ...(writing ? [] : [besideSwitch(app)]))));
  if (beside) article.classList.add('two');
  // Over a book's first chapter, the title its edition gives it.
  if (chapter.title && view !== 'translation' && !writing) article.append(h('p', { class: 'line booktitle' }, ...verseBody(app, chapter, chapter.title, view, null, null)));
  const verses = writing || beside ? 'lines' : app.settings.verses[view];
  if (verses === 'lines') {
    for (const verse of chapter.verses) {
      const row = h('div', { class: 'verse' + (verse.par ? ' par-' + verse.par : '') + (verse.lines ? ' poem' : ''), id: 'v' + verse.n });
      row.append(h('button', { class: 'vn' + marked(app, chapter, verse), type: 'button', dataset: { v: String(verse.n) }, title: 'Every view of this verse' }, String(verse.n)));
      const text = h('div', { class: 'vt' }, writing ? translationEditor(app, chapter, verse) : h('p', { class: 'line' }, ...verseBody(app, chapter, verse, view, null, null)));
      if (beside === MINE) text.append(writeRow(app, chapter, verse));
      else if (beside === 'interlinear' || beside === 'reading') text.append(h('p', { class: 'line beside beside-' + beside }, ...verseBody(app, chapter, verse, beside, null, null)));
      else if (beside) text.append(h('p', { class: 'line beside beside-translation' }, ...translationNodes(app, verse, `${chapter.book}.${chapter.chapter}.${verse.n}`, beside)));
      row.append(text);
      article.append(row);
    }
  } else article.append(...flowOf(app, chapter, view, verses, rtl));
  const prev = stepChapter(app.route.ref, -1, app.books);
  const next = stepChapter(app.route.ref, 1, app.books);
  article.append(
    h(
      'nav',
      { class: 'turn' },
      prev ? h('a', { href: '#/' + formatVerseId(prev).replace(/\./g, '/') }, '← ' + formatReference(prev, app.books)) : h('span', null),
      next ? h('a', { href: '#/' + formatVerseId(next).replace(/\./g, '/') }, formatReference(next, app.books) + ' →') : h('span', null),
    ),
    credits(app, chapter),
  );
  if (app.settings.paging) {
    const pager = h('div', { class: 'pager' }, article);
    const button = (turn: string, label: string, text: string): HTMLElement => h('button', { type: 'button', class: 'icon', dataset: { turn }, 'aria-label': label }, text);
    page.append(pager, h('div', { class: 'pagebar' }, button('-1', 'Previous page', '‹'), h('span', { class: 'count' }), button('1', 'Next page', '›')));
    setPages(app, pager, kept);
  } else page.append(article);
  markSelection(app);
}

function chapterClass(app: App, chapter: Readonly<Chapter>, view: ViewName): string {
  const rtl = view === 'interlinear' && chapter.lang === 'hbo' && hebrewRunsRight(app);
  return `chapter view-${view} lang-${chapter.lang}` + (app.settings.glosses === 'all' ? '' : ' no-glosses') + (app.settings.glosses === 'rare' ? ' helps' : '') + (rtl ? ' rtl' : '') + (app.settings.redLetters ? ' red-letters' : '');
}

/** How much the interlinear glosses: every word, the rarer words, or none. */
function glossSwitch(app: App): HTMLElement {
  return h(
    'div',
    { class: 'views switch', role: 'group', 'aria-label': 'How much of the interlinear is shown' },
    ...GLOSS_ORDER.map((glosses) => h('button', { type: 'button', dataset: { glosses }, 'aria-selected': String(glosses === app.settings.glosses), title: GLOSS_HINTS[glosses] }, glossLabel(app, glosses))),
  );
}

/**
 * A chapter as running text, the way the original is written: the verses follow one another
 * in the text's paragraphs. Their numbers are small in the line, absent, or (for a page being
 * read) afloat over each verse's first word, taking no room and unseen until asked for.
 */
function flowOf(app: App, chapter: Readonly<Chapter>, view: ViewName, numbers: 'inline' | 'none' | 'float', rtl: boolean): HTMLElement[] {
  const flows: HTMLElement[] = [];
  const mine = numbers === 'float' && view === 'translation' && translationName(app) === MINE;
  // A paragraph of the source begins a new one here; a closed break is a smaller gap.
  let flow = h('p', { class: 'flow', dir: rtl ? 'rtl' : null });
  for (const verse of chapter.verses) {
    // Read back, one's own translation is what has been written and no more.
    if (mine && !app.personal.translation[`${chapter.book}.${chapter.chapter}.${verse.n}`]) continue;
    if (verse.par && flow.childNodes.length) {
      flows.push(flow);
      flow = h('p', { class: 'flow par-' + verse.par, dir: rtl ? 'rtl' : null });
    }
    const span = h('span', { class: 'verse' + (verse.lines ? ' poem' : ''), id: numbers === 'float' ? `v${chapter.chapter}-${verse.n}` : 'v' + verse.n });
    const number = (): HTMLElement => h('button', { class: 'vn' + marked(app, chapter, verse), type: 'button', dataset: { v: String(verse.n) }, title: 'Every view of this verse' }, String(verse.n));
    if (numbers === 'inline') span.append(number(), '\u00a0');
    span.append(...verseBody(app, chapter, verse, view, null, null), ' ');
    if (numbers === 'float') {
      // The number rides on the verse's first word, so it is never parted from it by the end of a line.
      let first = span.querySelector<HTMLElement>('.w');
      if (!first) {
        // A translation's verse is text and not words: its first word is taken into the number's span.
        first = span.insertBefore(h('span', null), span.firstChild);
        const text = first.nextSibling;
        if (text instanceof Text) {
          const end = text.data.search(/\s/);
          first.append(end > 0 ? text.splitText(end).previousSibling! : text);
        }
      }
      // The number and the word it rides on are not parted by the end of a line (see `.first`).
      first.classList.add('first');
      first.prepend(number());
    }
    flow.append(span);
    // A paragraph that begins inside the verse: a break before the word it begins at.
    if (view !== 'translation') {
      for (const index of verse.breaks ?? []) {
        span.querySelector(`.w[data-t="${index}"]`)?.before(h('span', { class: 'parbreak' }));
      }
    }
  }
  flows.push(flow);
  return flows;
}

/** Whose work a chapter's text is. */
function credits(app: App, chapter: Readonly<Chapter>): HTMLElement {
  return h('p', { class: 'credits' }, `Greek and Hebrew from the MACULA datasets (CC BY 4.0); translation: ${app.translations[translationName(app)]?.credit ?? ''} `,
    ...(chapter.verses.some((verse) => verse.tokens.some((token) => token[5]))
      ? ['Words in ⟦ ⟧ are only in the Textus Receptus, not in the SBL text; they are taken from the STEPBible amalgamated Greek New Testament (CC BY 4.0). ']
      : []),
    ...(chapter.lang === 'grc' ? ['The Greek paragraphs are those of the SBL edition (CC BY 4.0), an editor\u2019s and not the manuscripts\u2019. '] : []),
    h('a', { href: '#/guide' }, 'How to read this'), ' · ', h('a', { href: '#/sources' }, 'Sources and licenses'));
}

/** Marks the selected word, and every other place in the chapter the same word stands. */
/** A verse of a chapter by its number; 0 is the title over the book, where the chapter has one. */
function verseIn(chapter: Readonly<Chapter>, n: number): Verse | undefined {
  return n === 0 ? chapter.title : chapter.verses.find((v) => v.n === n);
}

/**
 * What heads a book's first page: the title its edition sets over it, in the view shown
 * (the original over its glosses, or the glosses), each word opening as any other does. A
 * translation, and a book whose edition has no title, is headed by the book's name.
 */
function bookTitle(app: App, book: Readonly<Book>, chapter: Readonly<Chapter>, view: ViewName): (Node | string)[] {
  if (view === 'translation') return [app.translations[translationName(app)]?.titles?.[book.code] ?? book.name];
  if (!chapter.title) return [book.written ?? book.name];
  return verseBody(app, chapter, chapter.title, view, null, null);
}

function markSelection(app: App): void {
  const { page } = app.el;
  page.querySelectorAll('.sel, .same, .vsel').forEach((el) => el.classList.remove('sel', 'same', 'vsel'));
  const panel = app.panel;
  const chapter = app.look ?? app.chapter;
  if (!panel || !chapter) return;
  // Read as one text, a book's chapters each number their verses from one.
  const within: ParentNode = app.reading ? (page.querySelector(`#c${chapter.chapter}`) ?? page) : page;
  if (panel.kind === 'verse') {
    page.querySelector(app.reading ? `#v${chapter.chapter}-${panel.verse}` : `#v${panel.verse}`)?.classList.add('vsel');
    return;
  }
  const verse = verseIn(chapter, panel.verse);
  const key = verse?.tokens[panel.token]?.[1];
  if (!key) return;
  within.querySelectorAll<HTMLElement>('.w').forEach((el) => {
    if (el.dataset['k'] !== key) return;
    el.classList.add(el.dataset['v'] === String(panel.verse) && el.dataset['t'] === String(panel.token) ? 'sel' : 'same');
  });
}

// ---------------------------------------------------------------- the side panel

function setPanel(app: App, panel: Panel): void {
  app.panel = panel;
  if (!panel) app.look = null;
  renderPanel(app);
  markSelection(app);
  makeRoom(app);
}

function renderPanel(app: App): void {
  const { panel: el } = app.el;
  const panel = app.panel;
  const chapter = app.look ?? app.chapter;
  el.hidden = !panel || !chapter;
  app.root.classList.toggle('with-panel', !el.hidden);
  // Closed beside a page being read, it goes as it came, with what it held.
  if (!el.hidden || !isReading(app)) clear(el);
  if (!panel || !chapter) return;
  const verse = verseIn(chapter, panel.verse);
  if (!verse) return;
  const ref: Reference = { book: chapter.book, chapter: chapter.chapter, verse: verse.n };
  const shut = h('button', { class: 'icon close', type: 'button', dataset: { action: 'close-panel' }, 'aria-label': 'Close' }, '×');
  // Beside a page being read, the way on into study is here too: a sheet covers the foot of the page.
  const close = isReading(app) ? h('span', { class: 'panel-tools' }, h('button', { class: 'study', type: 'button', dataset: { mode: 'study' }, title: 'This page with every verse numbered, and this kept open' }, 'Study'), shut) : shut;
  if (panel.kind === 'verse') {
    el.append(h('div', { class: 'panel-head' }, h('h2', null, formatReference(ref, app.books)), close), versePanel(app, chapter, verse, ref));
  } else {
    // The reference opens the whole verse, which is also the way to it when verse numbers are hidden.
    el.append(h('div', { class: 'panel-head' }, verse.n === 0
        ? h('span', { class: 'eyebrow' }, `${app.books.find((b) => b.code === chapter.book)?.name ?? chapter.book} · title`)
        : h('button', { class: 'eyebrow', type: 'button', title: 'Every view of this verse', onclick: () => setPanel(app, { kind: 'verse', verse: verse.n }) }, formatReference(ref, app.books)), close), wordPanel(app, chapter, verse, panel.token));
  }
}

function original(lang: Language, text: string, cls: string): HTMLElement {
  return h('span', { class: cls, lang: lang === 'grc' ? 'grc' : 'he', dir: lang === 'hbo' ? 'rtl' : null }, text);
}

function wordPanel(app: App, chapter: Readonly<Chapter>, verse: Readonly<Verse>, at: number): HTMLElement {
  const box = h('div', { class: 'panel-body' });
  const token = verse.tokens[at];
  if (!token) return box;
  const [text, key, morph, full] = token;
  const lang = chapter.lang;
  const here = [...verse.reading, ...verse.plain].find((w) => w[1] === at)?.[0] ?? full;
  box.append(h('h2', { class: 'gloss' }, here), h('p', { class: 'as-written' }, original(lang, tidyOriginal(text), 'orig-big')));
  // The word spelled out is one more row of what is said of it, under the same labels as the rest.
  const lettersLabel = h('dt', { hidden: true }, h('a', { href: '#/letters/' + lang, title: lang === 'grc' ? 'The Greek letters' : 'The Hebrew letters' }, 'Letters'));
  const sounded = h('dd', { class: 'sounded', hidden: true });
  void needLetters(app).then((letters) => {
    if (!letters) return;
    soundedInto(sounded, lang, tidyOriginal(text), key, letters[lang]);
    lettersLabel.hidden = sounded.hidden;
  });
  const detail = h('div', { class: 'entry' }, h('p', { class: 'dim' }, 'Loading the lexicon…'));
  box.append(detail);
  void Promise.all([needLexicon(app, lang), app.morphology ?? loadMorphology(app.library).catch(() => null)]).then(([lexicon, morphology]) => {
    if (morphology) app.morphology = morphology;
    if (!detail.isConnected) return;
    clear(detail);
    const entry = lexicon?.get(key);
    const rows = h('dl', null);
    const row = (label: string, ...value: (Node | string)[]): void => rows.append(h('dt', null, label), h('dd', null, ...value));
    rows.append(lettersLabel, sounded);
    if (entry) {
      row('Word', original(lang, entry.lemma, 'orig-inline'), entry.translit ? ` · ${entry.translit}` : '', ` · ${entry.strong}`);
      row('Gloss', h('strong', null, entry.gloss || '—'), entry.render === 'keep' ? ' (kept in the original)' : '');
    }
    const meaning = morphology?.[lang]?.[morph];
    row('Form', meaning || '—', h('span', { class: 'code' }, ' ' + morph));
    row('With its form', h('span', { class: 'code' }, full));
    if (token[5]) row('Edition', EDITION_NAMES[token[5]] ?? token[5]);
    detail.append(rows);
    // A numeral after a title is no word of the lexicon: there is nothing more to say of it.
    if (!key) return;
    const on = isOriginal(app.settings, lang, key);
    detail.append(
      h(
        'div',
        { class: 'actions' },
        h(
          'button',
          {
            type: 'button',
            class: 'primary',
            onclick: () => {
              const now = toggleOriginal(app.settings, lang, key);
              saveSettings(app.host, app.settings);
              renderChapter(app);
              renderPanel(app);
              toast(app, now ? `Showing ${entry?.lemma ?? text} in ${LANGUAGE_NAMES[lang]} everywhere` : `Showing “${entry?.gloss ?? here}” in English again`);
            },
          },
          on ? 'Show in English' : `Show in ${LANGUAGE_NAMES[lang]} everywhere`,
        ),
        h(
          'button',
          {
            type: 'button',
            title: 'A word you know gets no gloss among the rarer-word helps',
            onclick: () => {
              const now = toggleKnown(app.personal, lang, key);
              saveKnown(app.host, app.personal);
              renderChapter(app);
              renderPanel(app);
              toast(app, now ? `${entry?.lemma ?? text} marked as known` : `${entry?.lemma ?? text} no longer marked as known`);
            },
          },
          isKnown(app.personal, lang, key) ? 'I do not know this word' : 'I know this word',
        ),
        h('a', { class: 'button', href: wordHash(lang, key) }, entry ? `All ${entry.count.toLocaleString()} places →` : 'Every place it stands →'),
      ),
    );
    if (entry?.forms.length) {
      detail.append(h('h3', null, 'Glosses that depend on the form'), h('ul', { class: 'forms' }, ...entry.forms.map(([form, gloss, note]) => h('li', null, h('span', { class: 'code' }, form), ' → ', h('strong', null, gloss), note ? h('span', { class: 'dim' }, ' — ' + note) : null))));
    }
    if (entry?.issues.length) {
      detail.append(h('h3', null, 'Notes on this word'), issueList(app, entry.issues));
    }
    detail.append(dictionarySection(app, lang, key));
  });
  return box;
}

/**
 * What the public dictionaries say of the word, each under its own name. All are open; a
 * long one can be closed by its name to reach the next.
 */
/** The dictionaries' entries for a word: open beside a word being looked at, and closed where they stand over the list of its places. */
function dictionarySection(app: App, lang: Language, key: string, open = true): HTMLElement {
  const box = h('div', { class: 'dictionaries' });
  void Promise.all([loadDictionary(app.library, lang, key), loadDictionarySources(app.library)])
    .then(([entries, sources]) => {
      if (!entries.length) return;
      box.append(h('h3', null, 'Dictionaries'));
      entries.forEach((entry) => {
        const source = sources[entry.source];
        const body = h('div', { class: 'dict-body' });
        for (const [label, text] of entry.parts) {
          if (label) body.append(h('h4', null, label));
          for (const line of text.split('\n')) body.append(h('p', null, ...markedNodes(line)));
        }
        if (source) body.append(h('p', { class: 'dim small' }, source.credit));
        const lemma = entry.lemma ? [' ', h('span', { lang: lang === 'grc' ? 'grc' : 'he' }, h('bdi', null, entry.lemma))] : [];
        box.append(h('details', open ? { open: '' } : {}, h('summary', null, h('strong', null, source?.name ?? entry.source), h('span', { class: 'dim' }, ' · ' + entry.id, ...lemma)), body));
      });
    })
    .catch(() => undefined);
  return box;
}

/** Dictionary text as nodes: **bold** and *italic* are the only marks it carries. */
function markedNodes(text: string): (Node | string)[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((piece) => {
    if (piece.length > 4 && piece.startsWith('**') && piece.endsWith('**')) return h('strong', null, piece.slice(2, -2));
    if (piece.length > 2 && piece.startsWith('*') && piece.endsWith('*')) return h('em', null, piece.slice(1, -1));
    return piece;
  });
}

/**
 * A gloss as nodes. Where the form leaves the reader a choice of pronoun, "(he/she/it)-",
 * the choice is set small and dimmed without its brackets, a dot between its pronouns, so
 * the word itself stands out. It is upright: the verb's ending marks the person, so the
 * pronoun is not a supplied word as King James italics are. The data keeps the brackets
 * and slashes; only the drawing changes.
 */
function glossNodes(gloss: string): (Node | string)[] {
  return gloss.split(/(-?\((?:he|she|it|his|her|its|him|they|them|their)(?:\/[a-z]+)+\)-?)/i)
    .flatMap((piece, index) =>
      // A word joiner beside the hyphen: a line never ends between a supplied pronoun and the word it belongs to.
      index % 2 ? [...(piece.startsWith('-') ? ['\u2060'] : []), h('span', { class: 'supplied' }, piece.replace(/[()]/g, '').replace(/\//g, '·')), ...(piece.endsWith('-') ? ['\u2060'] : [])] : [piece],
    )
    .filter((piece) => piece !== '');
}

function issueList(app: App, files: readonly string[]): HTMLElement {
  return h('ul', { class: 'notes' }, ...files.map((file) => h('li', null, h('a', { href: '#/issue/' + file }, app.issues.find((i) => i.file === file)?.title ?? file))));
}

function versePanel(app: App, chapter: Readonly<Chapter>, verse: Readonly<Verse>, ref: Readonly<Reference>): HTMLElement {
  const box = h('div', { class: 'panel-body' });
  const lang = chapter.lang;
  box.append(ownSection(app, formatVerseId(ref)));
  for (const view of ['reading', 'plain', 'original'] as const) {
    box.append(h('h3', null, LINE_LABELS[view]), h('p', { class: 'line small' }, ...verseBody(app, chapter, verse, view, null, null)));
  }
  // Every translation, the one in use first, so they can be read against each other.
  const inUse = translationName(app);
  for (const name of [inUse, ...Object.keys(app.translations).filter((n) => n !== inUse)]) {
    box.append(h('h3', null, app.translations[name]?.name ?? LINE_LABELS.translation), h('p', { class: 'line small' }, ...translationNodes(app, verse, formatVerseId(ref), name)));
  }
  const table = h('table', { class: 'interlinear' });
  verse.tokens.forEach(([text, , , full], index) => {
    table.append(h('tr', { class: 'w', dataset: { v: String(verse.n), t: String(index) } }, h('td', null, original(lang, tidyOriginal(text), 'orig-inline')), h('td', { class: 'code' }, full)));
  });
  box.append(h('h3', null, 'Word by word'), table);
  const plainText = (words: readonly ViewWord[]): string => words.map(([g, , after]) => g + after).join('').trim();
  const title = formatReference(ref, app.books);
  const text = `${title}\n${app.settings.view === 'translation' ? (verse.tr[translationName(app)] ?? []).map((b) => b[1]).join(' ') : app.settings.view === 'interlinear' ? sourceText(verse) + '\n' + plainText(verse.plain) : plainText(verse.reading)}`;
  const actions = h('div', { class: 'actions' });
  const clipboard = app.host.clipboardText;
  if (clipboard) {
    actions.append(h('button', { type: 'button', onclick: () => void writeClipboardText(clipboard, text).then((ok) => toast(app, ok ? 'Copied' : 'Could not copy')) }, 'Copy'));
  }
  const share = app.host.shareContent;
  if (share && canShareContent(share, { title, text })) {
    actions.append(h('button', { type: 'button', onclick: () => void shareContent(share, { title, text }) }, 'Share'));
  }
  if (actions.childElementCount) box.append(actions);
  return box;
}

/** The verse as written, its joined parts put back together. */
function sourceText(verse: Readonly<Verse>): string {
  return verse.tokens.map((t) => tidyOriginal(t[0]) + (t[4] ?? ' ')).join('').trim();
}

/**
 * The verse word by word: each word of the original with its plain gloss under it. A Hebrew
 * word is several tokens (a prefix, the word, an attached pronoun); they stand together above
 * and their glosses together below, joined by hyphens as in the plain view. A token the plain
 * view leaves out (the object marker) shows its tag, dimmed.
 */
function interlinearLine(lang: Language, verse: Readonly<Verse>, ref: string | null, mark: string | null, rtl: boolean): HTMLElement {
  const line = h('span', { class: 'inter', dir: rtl ? 'rtl' : null });
  const glosses = new Map(verse.plain.map((w) => [w[1], w[0]] as const));
  let top: HTMLElement | null = null;
  let bottom: HTMLElement | null = null;
  verse.tokens.forEach(([text, key, , full, after], index) => {
    if (!top || !bottom) {
      top = h('span', { class: 'i-top', lang: lang === 'grc' ? 'grc' : 'he' });
      bottom = h('span', { class: 'i-gloss', dir: 'ltr' });
      line.append(h('span', { class: 'unit' + (verse.tokens[index]?.[5] ? ' added' : '') }, top, bottom));
    }
    const data = { v: String(verse.n), t: String(index), k: key, ...(ref ? { ref } : {}) };
    const cls = 'w' + (mark === key ? ' hit' : '') + (verse.tokens[index]?.[5] ? ' added' : '') + (verse.wj?.includes(index) ? ' wj' : '');
    const gloss = glosses.get(index);
    if (!top.childNodes.length && lang === 'hbo') top.dir = 'rtl';
    top.append(h('span', { class: cls, dataset: data }, tidyOriginal(text)), ...afterNodes((after ?? ' ').trim()));
    if (bottom.childElementCount) bottom.append('-');
    bottom.append(h('span', { class: cls + (gloss === undefined ? ' unsaid' : ''), dataset: data }, ...glossNodes(gloss ?? full.replace(/^\*/, ''))));
    // Anything but an empty "after" ends the word: a space, punctuation, or the maqqef.
    if (after !== '') top = bottom = null;
  });
  return line;
}

/** The verse in its own language, each token a word that can be selected. Hebrew runs right to left. */
function originalLine(lang: Language, verse: Readonly<Verse>, ref: string | null, mark: string | null, helps: App | null): HTMLElement {
  const line = h('span', { class: 'source', lang: lang === 'grc' ? 'grc' : 'he', dir: lang === 'hbo' ? 'rtl' : null });
  const glosses = helps ? new Map(verse.plain.map((w) => [w[1], w[0]] as const)) : null;
  // The tokens of one written word (a Hebrew word and what is joined to it), and the helps for them.
  let word: HTMLElement[] = [];
  let help: (Node | string)[] = [];
  verse.tokens.forEach(([text, key, , , after], index) => {
    word.push(h('span', { class: 'w' + (mark === key ? ' hit' : '') + (verse.tokens[index]?.[5] ? ' added' : '') + (verse.wj?.includes(index) ? ' wj' : ''), dataset: { v: String(verse.n), t: String(index), k: key, ...(ref ? { ref } : {}) } }, tidyOriginal(text)));
    // A reader's help: the plain gloss of a word rare enough to need one and not marked as known.
    const gloss = helps && needsHelp(helps, lang, key) ? glosses?.get(index) : undefined;
    if (gloss !== undefined) help.push(...(help.length ? [' '] : []), ...glossNodes(gloss));
    // `after` is absent from a chapter file exported before the field was added.
    if (after === '') return;
    // The help hangs under the whole word, so that a wide one never parts the word's letters.
    if (help.length) line.append(h('span', { class: 'helped' }, h('span', { class: 'hw' }, ...word), h('span', { class: 'help', lang: 'en', dir: 'ltr' }, ...help)), ...afterNodes(after ?? ' '));
    else line.append(...word, ...afterNodes(after ?? ' '));
    word = [];
    help = [];
  });
  line.append(...word);
  return line;
}

// ---------------------------------------------------------------- what the reader adds

/** The name the reader's own translation goes by among the translations. */
const MINE = 'mine';

/** Marks a verse number whose verse is kept or has a note. */
function marked(app: App, chapter: Readonly<Chapter>, verse: Readonly<Verse>): string {
  const id = `${chapter.book}.${chapter.chapter}.${verse.n}`;
  return (app.personal.kept.some((k) => k.id === id) ? ' kept' : '') + (app.personal.notes[id] ? ' noted' : '');
}

/** A text box that grows with what is written in it. */
function writingBox(value: string, placeholder: string, label: string, save: (text: string) => void): HTMLTextAreaElement {
  const box = h('textarea', { rows: '1', placeholder, 'aria-label': label, spellcheck: 'true' });
  box.value = value;
  const fit = (): void => {
    box.style.height = 'auto';
    box.style.height = box.scrollHeight + 2 + 'px';
  };
  box.addEventListener('input', () => {
    fit();
    save(box.value.trim());
  });
  // Its height can be measured only once it is on the page.
  requestAnimationFrame(fit);
  return box;
}

function setTranslation(app: App, id: string, text: string): void {
  if (text) app.personal.translation[id] = text;
  else delete app.personal.translation[id];
  saveTranslation(app.host, app.personal, id.split('.')[0] ?? '');
}

/** One verse of the reader's own translation, to be written: the box, and a way to begin from the literal line. */
function writeRow(app: App, chapter: Readonly<Chapter>, verse: Readonly<Verse>): HTMLElement {
  const id = `${chapter.book}.${chapter.chapter}.${verse.n}`;
  const box = writingBox(app.personal.translation[id] ?? '', 'Your translation of this verse', `Your translation of verse ${verse.n}`, (text) => setTranslation(app, id, text));
  // Starting from the literal line's own words is the first step from a rendering to a translation.
  const start = h(
    'button',
    {
      type: 'button',
      class: 'start',
      title: 'Begin from the literal line',
      onclick: () => {
        if (box.value.trim()) return;
        box.value = (h('p', null, ...verseBody(app, chapter, verse, 'reading', null, null)).textContent ?? '').replace(/\s+/g, ' ').trim();
        box.dispatchEvent(new Event('input'));
        box.focus();
      },
    },
    '↓',
  );
  return h('div', { class: 'mine-row' }, box, start);
}

/** One verse of the reader's own translation: the literal line to work from, and the verse as they write it. */
function translationEditor(app: App, chapter: Readonly<Chapter>, verse: Readonly<Verse>): HTMLElement {
  return h('div', { class: 'mine-verse' }, h('p', { class: 'line from' }, ...verseBody(app, chapter, verse, 'reading', null, null)), writeRow(app, chapter, verse));
}

/** The second text set beside the one being studied, if one is chosen that is not the first itself. */
function besideNow(app: App): string | null {
  const { beside, view } = app.settings;
  if (beside === 'interlinear' || beside === 'reading') return beside === view ? null : beside;
  if (beside !== MINE && !(beside in app.translations)) return null;
  return view === 'translation' && translationName(app) === beside ? null : beside;
}

function besideLabel(app: App, name: string): string {
  return name === MINE ? 'Mine' : name === 'interlinear' || name === 'reading' ? VIEW_LABELS[name] : (app.translations[name]?.short ?? name);
}

function besideSwitch(app: App): HTMLElement {
  const now = besideNow(app);
  return h('button', { class: 'pick', type: 'button', dataset: { action: 'beside' }, title: 'Set a second text beside this one, or write your own there' }, now ? `Beside: ${besideLabel(app, now)} ▾` : '+ Beside');
}

/** Every text that can stand beside the one being studied, and the reader's own to be written there. */
function openBeside(app: App): void {
  const { dialog } = app.el;
  const now = besideNow(app);
  const { view } = app.settings;
  const row = (name: string, short: string, full: string, note: string): HTMLElement =>
    h(
      'li',
      null,
      h(
        'button',
        {
          type: 'button',
          class: (name === 'none' ? !now : name === now) ? 'on' : '',
          onclick: () => {
            app.settings.beside = name;
            saveSettings(app.host, app.settings);
            dialog.close();
            if (app.route.kind === 'read') renderChapter(app);
          },
        },
        h('span', { class: 'short' }, short),
        h('span', { class: 'full' }, full, note ? h('span', { class: 'dim small' }, note) : ''),
      ),
    );
  clear(dialog);
  dialog.append(
    h('div', { class: 'sheet-head' }, h('h2', null, 'Beside it'), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, '×')),
    h(
      'ul',
      { class: 'translations' },
      row('none', '—', 'Nothing', ''),
      row(MINE, 'Mine', 'Your own translation', 'Written here, verse by verse'),
      ...(['interlinear', 'reading'] as const).filter((v) => v !== view).map((v) => row(v, v === 'interlinear' ? 'αא' : 'Lit', VIEW_LABELS[v], VIEW_HINTS[v])),
      ...Object.entries(app.translations)
        .filter(([name]) => !(view === 'translation' && translationName(app) === name))
        .map(([name, source]) => row(name, source.short ?? name, source.name, '')),
    ),
  );
  dialog.showModal();
}

/** In a verse's panel: keeping it, a note on it, and the reader's own translation of it. */
function ownSection(app: App, id: string): HTMLElement {
  const box = h('div', { class: 'own' });
  const lists = h('div', { class: 'chips' });
  const today = new Date().toISOString().slice(0, 10);
  const redraw = (): void => {
    saveKept(app.host, app.personal);
    if (app.route.kind === 'read') {
      const number = app.el.page.querySelector<HTMLElement>(`#v${id.split('.')[2]} .vn, .vn[data-v="${id.split('.')[2]}"]`);
      number?.classList.toggle('kept', app.personal.kept.some((k) => k.id === id));
    }
    draw();
  };
  const toggle = (list: string): void => {
    const at = app.personal.kept.findIndex((k) => k.id === id && k.list === list);
    if (at >= 0) app.personal.kept.splice(at, 1);
    else app.personal.kept.push({ id, list, added: today });
    redraw();
  };
  const draw = (): void => {
    clear(lists);
    const names = ['', ...new Set(app.personal.kept.map((k) => k.list).filter(Boolean))].sort();
    for (const name of names) {
      const on = app.personal.kept.some((k) => k.id === id && k.list === name);
      lists.append(h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => toggle(name) }, name || (on ? '★ Kept' : '☆ Keep')));
    }
    const fresh = h('input', { type: 'text', placeholder: 'New list…', 'aria-label': 'Keep in a new list', size: '10' });
    fresh.addEventListener('keydown', (event) => {
      const name = fresh.value.trim();
      if (event.key !== 'Enter' || !name) return;
      if (!app.personal.kept.some((k) => k.id === id && k.list === name)) app.personal.kept.push({ id, list: name, added: today });
      redraw();
    });
    lists.append(fresh);
  };
  draw();
  const note = writingBox(app.personal.notes[id] ?? '', 'A note on this verse', 'Note', (text) => {
    if (text) app.personal.notes[id] = text;
    else delete app.personal.notes[id];
    saveNotes(app.host, app.personal);
  });
  const own = writingBox(app.personal.translation[id] ?? '', 'Your translation of this verse', 'Your translation', (text) => setTranslation(app, id, text));
  box.append(lists, note, own);
  return box;
}

function download(name: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }));
  const link = h('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function listHash(name: string): string {
  return '#/list' + (name ? '/' + encodeURIComponent(name) : '');
}

/** One list of kept verses, read together: each verse in full, in the view chosen here, in the order of the books. */
function renderListPage(app: App, name: string): void {
  const { page } = app.el;
  const { personal } = app;
  const label = name || 'Bookmarks';
  app.el.place.textContent = label;
  setTitle(app, label);
  clear(page);
  const article = h('article', { class: 'wordpage listpage' });
  article.append(h('p', { class: 'crumb' }, h('a', { href: '#/mine' }, '← Yours')), h('h1', null, label));
  const order = verseOrder(app.books);
  const ids = (): string[] => [...new Set(personal.kept.filter((k) => k.list === name).map((k) => k.id))].sort(order);
  const count = h('h2', null);
  const list = h('div', { class: 'refs' });
  const tools = placesTools(app, () => list.querySelectorAll<HTMLElement>('.ref[data-filled]').forEach((row) => void fillReference(app, row, null)));
  const empty = h('p', { class: 'dim' }, 'Nothing is kept here. Select a verse number while reading, and keep it in this list.');
  const draw = (): void => {
    const kept = ids();
    count.textContent = `${kept.length.toLocaleString()} ${kept.length === 1 ? 'verse' : 'verses'}`;
    empty.hidden = kept.length > 0;
    clear(list);
    for (const id of kept) {
      const ref = parseVerseId(id);
      if (!ref) continue;
      const drop = h('button', { type: 'button', class: 'icon', title: 'Take out of this list', 'aria-label': 'Take out of this list' }, '×');
      drop.addEventListener('click', () => {
        personal.kept = personal.kept.filter((k) => !(k.id === id && k.list === name));
        saveKept(app.host, personal);
        draw();
      });
      const row = h(
        'div',
        { class: 'ref', dataset: { id } },
        h('div', { class: 'ref-head' }, h('a', { class: 'ref-name', href: '#/' + id.replace(/\./g, '/') }, formatReference(ref, app.books)), drop),
        h('p', { class: 'line' }, h('span', { class: 'dim' }, '…')),
      );
      if (personal.notes[id]) row.append(h('p', { class: 'note dim' }, personal.notes[id]));
      list.append(row);
      void fillReference(app, row, null);
    }
  };
  article.append(h('div', { class: 'places-head' }, count, tools), empty, list);
  page.append(article);
  page.scrollTop = 0;
  draw();
  // The rarer-word helps of the interlinear need each language's lexicon.
  const missing = [...new Set(ids().map((id) => app.books.find((b) => b.code === id.split('.')[0])?.lang))].filter((lang): lang is Language => !!lang && !app.lexicon[lang]);
  if (missing.length) void Promise.all(missing.map((lang) => needLexicon(app, lang))).then(() => app.route.kind === 'list' && app.route.name === name && app.relist?.());
}

function needLetters(app: App): Promise<Readonly<Record<Language, LetterTable>> | null> {
  if (app.letters) return Promise.resolve(app.letters);
  return loadLetters(app.library).then(
    (letters) => (app.letters = letters),
    () => null,
  );
}

/**
 * A mark shown by itself needs a letter to sit on. A Hebrew point is shown under alef, which
 * has no sound of its own, and the dot of the dagesh in bet; a Greek mark on alpha.
 */
function showMark(char: string): string {
  if (char === '\u05bc') return 'ב' + char;
  if (/^[\u05b0-\u05bd\u05bf\u05c1\u05c2\u05c7]$/.test(char)) return 'א' + char;
  if (/^[\u0300-\u036f]$/.test(char)) return ('α' + char).normalize('NFC');
  return char;
}

/**
 * A word spelled out under itself: each letter as it is written there, how it is said, and
 * what it is called, so that the letters come to be read and not their Latin stand-ins.
 */
function soundedInto(box: HTMLElement, lang: Language, word: string, key: string, table: Readonly<LetterTable>): void {
  const unsaid = table.unsaid?.[key];
  const steps = soundOut(lang, word, table.letters, !!unsaid);
  if (!steps.length) return;
  clear(box);
  const row = h('div', { class: 'steps', dir: lang === 'hbo' ? 'rtl' : null });
  // The letters stand over their sounds and nothing more; a letter pressed is named under the row.
  const named = h('p', { class: 'named dim small', hidden: true });
  const sentence = (text: string): string => text[0]!.toUpperCase() + text.slice(1).replace(/\.$/, '') + '.';
  for (const step of steps) {
    const chip = h(
      'button',
      { class: 'step' + (step.stressed ? ' stressed' : ''), type: 'button', title: step.names.join(' · '), 'aria-label': step.names.join(', ') },
      h('span', { class: 'glyph', lang: lang === 'grc' ? 'grc' : 'he' }, step.text),
      h('span', { class: 'said', dir: 'ltr' }, step.sound || (unsaid ? '' : '–')),
    );
    chip.addEventListener('click', (event) => {
      event.stopPropagation();
      row.querySelectorAll('.step.on').forEach((each) => each.classList.remove('on'));
      chip.classList.add('on');
      clear(named);
      named.hidden = false;
      named.append(h('strong', null, step.names.join(' · ')), step.stressed ? ', the stressed syllable' : '', step.note ? '. ' + sentence(step.note) : '');
    });
    row.append(chip);
  }
  box.append(row, named);
  if (unsaid) box.append(h('p', { class: 'dim small' }, unsaid));
  box.hidden = false;
}

/**
 * The letters of one language at a time, and one kind of them at a time: what each is called
 * and how it is said. Shown whole it is more than anyone reads; in parts each is a short list.
 */
async function renderLettersPage(app: App, generation: number, asked: Language | null): Promise<void> {
  const letters = await needLetters(app);
  if (generation !== app.generation) return;
  const { page } = app.el;
  app.el.place.textContent = 'Letters';
  setTitle(app, 'Letters');
  clear(page);
  const article = h('article', { class: 'wordpage letters' });
  article.append(h('p', { class: 'crumb' }, h('a', { href: '#/' + app.settings.last.replace(/\./g, '/') }, '← Back to reading')), h('h1', null, 'Letters'));
  page.append(article);
  page.scrollTop = 0;
  if (!letters) {
    article.append(h('p', null, 'This page could not be loaded.'));
    return;
  }
  const GROUPS: Readonly<Record<Language, readonly (readonly [string, readonly Letter['kind'][], string])[]>> = {
    grc: [
      ['Letters', ['letter', 'final'], ''],
      ['Vowel pairs', ['diphthong'], 'Two vowels said as one.'],
      ['Marks', ['mark'], 'Written on a letter; shown here on alpha.'],
    ],
    hbo: [
      ['Letters', ['letter', 'final'], ''],
      ['Vowels', ['vowel'], 'Points written under or over a letter; shown here under alef, which is silent.'],
      ['Marks', ['mark'], ''],
    ],
  };
  // Opened from a word, its language; otherwise that of the book being read.
  let lang: Language = asked ?? app.books.find((b) => b.code === parseVerseId(app.settings.last)?.book)?.lang ?? 'grc';
  let group = 0;
  let older = false;
  const body = h('div', null);
  article.append(body);
  const tabs = <Value extends string | number>(label: string, now: Value, options: readonly (readonly [Value, string])[], set: (value: Value) => void): HTMLElement =>
    h('div', { class: 'views', role: 'tablist', 'aria-label': label }, ...options.map(([value, text]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(value === now), onclick: () => (set(value), draw()) }, text)));
  const draw = (): void => {
    const table = letters[lang];
    const groups = GROUPS[lang];
    const [, kinds, about] = groups[group] ?? groups[0]!;
    const then = older && table.older ? table.older : null;
    clear(body);
    body.append(
      h(
        'div',
        { class: 'lettertabs' },
        tabs('Language', lang, [['grc', 'Greek'], ['hbo', 'Hebrew']], (value) => ((lang = value), (group = 0))),
        tabs('Kind', group, groups.map(([name], index) => [index, name] as const), (value) => (group = value)),
        ...(table.older ? [tabs('Sounds', older ? 'older' : 'now', [['now', 'Classroom'], ['older', table.older.label]], (value) => (older = value === 'older'))] : []),
      ),
      h('p', { class: 'dim small' }, then ? then.about : table.convention),
      ...(about ? [h('p', { class: 'dim small' }, about)] : []),
    );
    const rows = h('tbody', null);
    for (const letter of table.letters.filter((each) => kinds.includes(each.kind))) {
      const capital = lang === 'grc' && letter.kind === 'letter' ? letter.char.toUpperCase() + ' ' : '';
      const shown = letter.char.startsWith('U+') ? '' : capital + showMark(letter.char);
      // Of the earlier sounds, those that differ stand out and the rest are as they were.
      const changed = !!then && !!letter.older;
      const sound = changed ? letter.older! : [letter.sound, letter.hard ? `${letter.hard} with a dot in it` : ''].filter(Boolean).join(', ') || '–';
      rows.append(
        h(
          'tr',
          null,
          h('td', { class: 'glyph', lang: lang === 'grc' ? 'grc' : 'he' }, shown),
          h('td', null, letter.name),
          h('td', { class: 'said' + (changed ? ' changed' : then ? ' same' : '') }, sound),
          h('td', { class: 'dim' }, changed ? `classroom ${letter.sound}` : (letter.note ?? '')),
        ),
      );
    }
    body.append(h('table', { class: 'lettertable' }, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Name'), h('th', null, 'Sound'), h('th', null, ''))), rows));
  };
  draw();
}

/** Everything the reader has added, in one place, with the way to write it out and read it in. */
function renderMinePage(app: App): void {
  const { page } = app.el;
  const { personal } = app;
  app.el.place.textContent = 'Yours';
  clear(page);
  const article = h('article', { class: 'wordpage mine' });
  const link = (id: string): HTMLElement => {
    const ref = parseVerseId(id);
    return h('a', { class: 'ref-name', href: '#/' + id.replace(/\./g, '/') }, ref ? formatReference(ref, app.books) : id);
  };
  const again = (): void => renderMinePage(app);
  article.append(h('p', { class: 'crumb' }, h('a', { href: '#/' + app.settings.last.replace(/\./g, '/') }, '← Back to reading')), h('h1', null, 'Yours'));
  article.append(h('p', { class: 'dim' }, 'What you add is kept on this device, apart from the text. Save it as files to keep a copy, move it to another device, or put it under version control: the files are in the same formats as the rest of the project.'));

  const input = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    void file
      .arrayBuffer()
      .then((buffer) => unzipFiles(new Uint8Array(buffer)))
      .then((files) => {
        mergePersonal(personal, readPersonalFiles(files));
        savePersonal(app.host, personal);
        toast(app, 'Read in and added to what was here');
        again();
      })
      .catch(() => toast(app, 'That file could not be read'));
  });
  article.append(
    h(
      'div',
      { class: 'actions' },
      h('button', { type: 'button', class: 'primary', onclick: () => download(`bible-personal-${new Date().toISOString().slice(0, 10)}.zip`, zipFiles(personalFiles(personal, app.books))) }, 'Save as files'),
      h('button', { type: 'button', onclick: () => input.click() }, 'Read in files'),
      input,
    ),
  );

  const lists = [...new Set(personal.kept.map((k) => k.list))].sort();
  article.append(h('h2', null, 'Kept verses'));
  if (!lists.length) article.append(h('p', { class: 'dim' }, 'None yet. Select a verse number while reading, then “Keep”.'));
  for (const name of lists) {
    const rows = h('ul', { class: 'kept-list' });
    for (const kept of personal.kept.filter((k) => k.list === name)) {
      rows.append(
        h('li', null, link(kept.id), personal.translation[kept.id] ? h('span', { class: 'dim' }, ' ' + personal.translation[kept.id]) : '', h('button', { type: 'button', class: 'icon', 'aria-label': 'Stop keeping', onclick: () => (personal.kept.splice(personal.kept.indexOf(kept), 1), saveKept(app.host, personal), again()) }, '×')),
      );
    }
    article.append(h('h3', { class: 'kept-head' }, name || 'Bookmarks', h('a', { href: listHash(name) }, 'Read together →')), rows);
  }

  const noted = Object.keys(personal.notes);
  article.append(h('h2', null, 'Notes'));
  if (!noted.length) article.append(h('p', { class: 'dim' }, 'None yet. A verse’s panel has a place for one.'));
  else article.append(h('ul', { class: 'kept-list' }, ...noted.map((id) => h('li', null, link(id), h('span', { class: 'note' }, ' ' + personal.notes[id])))));

  const translated = Object.keys(personal.translation);
  article.append(h('h2', null, 'Your translation'));
  if (!translated.length) article.append(h('p', { class: 'dim' }, 'Not begun. On the Translation view choose “Mine”, and write each verse under its reading line.'));
  else {
    const byBook = new Map<string, string[]>();
    for (const id of translated) byBook.set(id.split('.')[0] ?? '', [...(byBook.get(id.split('.')[0] ?? '') ?? []), id]);
    const rows = h('ul', { class: 'kept-list' });
    for (const book of app.books) {
      const ids = byBook.get(book.code);
      if (!ids) continue;
      const total = book.chapters.reduce((n, verses) => n + verses, 0);
      rows.append(h('li', null, link(ids[0] ?? ''), h('span', { class: 'dim' }, ` ${book.name}: ${ids.length} of ${total.toLocaleString()} verses`)));
    }
    article.append(rows);
  }

  article.append(h('h2', null, 'Words you know'));
  const known = (['grc', 'hbo'] as const).flatMap((lang) => personal.known[lang].map((key) => ({ lang, key })));
  if (!known.length) article.append(h('p', { class: 'dim' }, 'None yet. A word’s panel has “I know this word”; the helps of the interlinear then leave it without a gloss.'));
  else {
    const chips = h('div', { class: 'chips' });
    for (const { lang, key } of known) {
      const entry = app.lexicon[lang]?.get(key);
      chips.append(h('button', { type: 'button', title: 'No longer known', onclick: () => (toggleKnown(personal, lang, key), saveKnown(app.host, personal), again()) }, original(lang, entry?.lemma ?? key, 'orig-inline'), entry ? ` ${entry.gloss}` : '', ' ×'));
    }
    article.append(chips);
    const missing = (['grc', 'hbo'] as const).filter((lang) => personal.known[lang].length && !app.lexicon[lang]);
    if (missing.length) void Promise.all(missing.map((lang) => needLexicon(app, lang))).then(() => app.route.kind === 'mine' && again());
  }
  page.append(article);
}

// ---------------------------------------------------------------- every place a word stands

async function renderWordPage(app: App, lang: Language, key: string, generation: number): Promise<void> {
  const { page } = app.el;
  app.el.place.textContent = 'Word';
  page.classList.add('loading');
  const [lexicon, verses] = await Promise.all([needLexicon(app, lang), loadConcordance(app.library, lang, key).catch(() => [] as readonly string[])]);
  if (generation !== app.generation) return;
  page.classList.remove('loading');
  clear(page);
  const entry = lexicon?.get(key);
  setTitle(app, entry ? `${entry.gloss || key} (${entry.lemma})` : key);
  const article = h('article', { class: 'wordpage' });
  article.append(h('p', { class: 'crumb' }, h('a', { href: '#/' + app.settings.last.replace(/\./g, '/') }, '← Back to reading')));
  article.append(
    h('h1', null, entry?.gloss || key),
    h('p', { class: 'as-written' }, original(lang, entry?.lemma ?? key, 'orig-big'), h('span', { class: 'dim' }, entry ? `  ${entry.translit}  ·  ${entry.strong}  ·  ${LANGUAGE_NAMES[lang]}` : '')),
  );
  const on = isOriginal(app.settings, lang, key);
  article.append(
    h(
      'div',
      { class: 'actions' },
      h(
        'button',
        {
          type: 'button',
          class: 'primary',
          onclick: () => {
            toggleOriginal(app.settings, lang, key);
            saveSettings(app.host, app.settings);
            void renderWordPage(app, lang, key, app.generation);
          },
        },
        on ? 'Show in English' : `Show in ${LANGUAGE_NAMES[lang]} everywhere`,
      ),
    ),
  );
  if (entry?.forms.length) {
    article.append(h('h3', null, 'Glosses that depend on the form'), h('ul', { class: 'forms' }, ...entry.forms.map(([form, gloss, note]) => h('li', null, h('span', { class: 'code' }, form), ' → ', h('strong', null, gloss), note ? h('span', { class: 'dim' }, ' — ' + note) : null))));
  }
  if (entry?.issues.length) article.append(h('h3', null, 'Notes on this word'), issueList(app, entry.issues));
  if (entry?.lxx?.length) {
    // The other testament's words, with our gloss of each once its lexicon is here.
    const other: Language = lang === 'hbo' ? 'grc' : 'hbo';
    const list = h('ul', { class: 'forms' });
    const fill = (): void => {
      clear(list);
      for (const [otherKey, lemma, places] of entry.lxx ?? []) {
        const gloss = otherKey ? app.lexicon[other]?.get(otherKey)?.gloss : '';
        const word = original(other, lemma, 'orig-inline');
        list.append(h('li', null, otherKey ? h('a', { href: wordHash(other, otherKey) }, word) : word, gloss ? ' ' : '', gloss ? h('strong', null, gloss) : '', h('span', { class: 'dim' }, ` · ${places} ${places === 1 ? 'place' : 'places'}`)));
      }
    };
    fill();
    if (!app.lexicon[other]) void needLexicon(app, other).then(() => generation === app.generation && fill());
    article.append(h('h3', null, lang === 'hbo' ? 'What the Septuagint puts for it' : 'Hebrew words the Septuagint puts it for'), list);
  }
  article.append(dictionarySection(app, lang, key, false));

  // Verses by book, so a reader can see where the word gathers and jump there.
  const byBook = new Map<string, string[]>();
  for (const id of verses) {
    const code = id.slice(0, id.indexOf('.'));
    let list = byBook.get(code);
    if (!list) byBook.set(code, (list = []));
    list.push(id);
  }
  const count = h('h2', null);
  const chips = h('div', { class: 'chips' });
  const narrow = h('div', { class: 'narrow' });
  const list = h('div', { class: 'refs' });
  const tools = placesTools(app, () => list.querySelectorAll<HTMLElement>('.ref[data-filled]').forEach((row) => void fillReference(app, row, key)));
  article.append(h('div', { class: 'places-head' }, count, tools), chips, narrow, list);
  let shown = 0;
  let filter: string | null = null;
  // Two more ways to narrow the places: to one grammatical form, and to verses another word stands in too.
  let inForm: ReadonlySet<string> | null = null;
  let together: { readonly label: string; readonly verses: ReadonlySet<string> } | null = null;
  const current = (): readonly string[] => (filter ? (byBook.get(filter) ?? []) : verses).filter((id) => (!inForm || inForm.has(id)) && (!together || together.verses.has(id)));
  const observer = new IntersectionObserver(
    (entries) => {
      for (const seen of entries) {
        if (!seen.isIntersecting) continue;
        observer.unobserve(seen.target);
        void fillReference(app, seen.target as HTMLElement, key);
      }
    },
    { root: page, rootMargin: '400px' },
  );
  const more = h('button', { type: 'button', class: 'more' }, 'Show more');
  const draw = (): void => {
    const ids = current();
    const all = filter ? (byBook.get(filter) ?? []).length : verses.length;
    count.textContent = (ids.length === all ? '' : `${ids.length.toLocaleString()} of `) + `${all.toLocaleString()} ${all === 1 ? 'verse' : 'verses'}`;
    for (const id of ids.slice(shown, shown + PAGE_SIZE)) {
      const ref = parseVerseId(id);
      if (!ref) continue;
      const row = h('div', { class: 'ref', dataset: { id } }, h('a', { class: 'ref-name', href: '#/' + id.replace(/\./g, '/') }, formatReference(ref, app.books)), h('p', { class: 'line small' }, h('span', { class: 'dim' }, '…')));
      list.append(row);
      observer.observe(row);
    }
    shown = Math.min(shown + PAGE_SIZE, ids.length);
    more.hidden = shown >= ids.length;
    more.textContent = `Show more (${(ids.length - shown).toLocaleString()} left)`;
  };
  const pick = (code: string | null): void => {
    filter = code;
    shown = 0;
    clear(list);
    chips.querySelectorAll<HTMLElement>('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset['book'] ?? '') === (code ?? ''))));
    draw();
  };
  chips.append(h('button', { type: 'button', dataset: { book: '' }, onclick: () => pick(null) }, `All ${verses.length.toLocaleString()}`));
  for (const book of app.books) {
    const ids = byBook.get(book.code);
    if (ids) chips.append(h('button', { type: 'button', dataset: { book: book.code }, onclick: () => pick(book.code) }, `${book.name} ${ids.length}`));
  }
  more.addEventListener('click', draw);
  article.append(more);
  page.append(article);
  page.scrollTop = 0;
  pick(null);
  const again = (): void => pick(filter);

  // By form: the forms the word takes, commonest first, each said in words.
  const select = h('select', { 'aria-label': 'Grammatical form' }, h('option', { value: '' }, 'Any form'));
  narrow.append(h('label', null, 'Form ', select));
  void Promise.all([loadWordForms(app.library, lang, key).catch(() => ({}) as Readonly<Record<string, readonly number[]>>), app.morphology ?? loadMorphology(app.library).catch(() => null)]).then(([forms, morphology]) => {
    if (morphology) app.morphology = morphology;
    for (const [morph, places] of Object.entries(forms).sort((a, b) => b[1].length - a[1].length)) {
      select.append(h('option', { value: morph }, `${morphology?.[lang]?.[morph] || morph} (${places.length})`));
    }
    select.addEventListener('change', () => {
      const places = forms[select.value];
      inForm = places ? new Set(places.map((n) => verses[n] ?? '')) : null;
      again();
    });
  });

  // Together with: another word of the same language, to keep the verses both stand in.
  const input = h('input', { type: 'search', placeholder: 'another word', 'aria-label': 'Together with another word', autocomplete: 'off', spellcheck: 'false' });
  const found = h('div', { class: 'chips' });
  const chosen = h('span', { class: 'chips picked' });
  narrow.append(h('label', null, 'Together with ', input), chosen, found);
  const choose = async (other: Readonly<LexiconEntry>): Promise<void> => {
    const theirs = await loadConcordance(app.library, lang, other.key).catch(() => [] as readonly string[]);
    together = { label: other.gloss || other.lemma, verses: new Set(theirs) };
    input.value = '';
    clear(found);
    clear(chosen);
    chosen.append(
      h('button', { type: 'button', 'aria-pressed': 'true', title: 'Stop narrowing by this word', onclick: () => ((together = null), clear(chosen), again()) }, original(lang, other.lemma, 'orig-inline'), ` ${other.gloss} ×`),
    );
    again();
  };
  input.addEventListener('input', () => {
    clear(found);
    const entries = lexicon ? [...lexicon.values()] : [];
    for (const { entry: match } of searchLexicon(entries, input.value, 8)) {
      if (match.key === key) continue;
      found.append(h('button', { type: 'button', onclick: () => void choose(match) }, original(lang, match.lemma, 'orig-inline'), ` ${match.gloss}`));
    }
  });
}

/**
 * The choice of view for verses listed apart from the text, and of translation when that is the view.
 * It is not the view being read: listed verses are most often wanted a line each, whatever the page was in.
 */
function placesTools(app: App, refill: () => void): HTMLElement {
  const listed = h('div', { class: 'views listed', role: 'tablist', 'aria-label': 'View of the verses' });
  const which = h('span', { class: 'which' });
  app.relist = (): void => {
    clear(listed);
    for (const view of ['interlinear', 'reading', 'translation'] as const) {
      listed.append(
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(view === app.settings.placesView),
            onclick: () => {
              app.settings.placesView = view;
              saveSettings(app.host, app.settings);
              app.relist?.();
            },
          },
          VIEW_LABELS[view],
        ),
      );
    }
    clear(which);
    // Always there, and only shown for a translation: the switch beside it and the list under it do not move when it comes and goes.
    which.append(translationSwitch(app));
    which.style.visibility = app.settings.placesView === 'translation' ? '' : 'hidden';
    refill();
  };
  app.relist();
  return h('span', { class: 'places-tools' }, which, listed);
}

async function fillReference(app: App, row: HTMLElement, key: string | null): Promise<void> {
  const ref = parseVerseId(row.dataset['id'] ?? '');
  const book = ref && app.books.find((b) => b.code === ref.book);
  if (!ref || !book) return;
  const chapter = await loadChapter(app.library, book, ref.chapter).catch(() => null);
  const verse = chapter?.verses.find((v) => v.n === ref.verse);
  const line = row.querySelector('.line');
  if (!chapter || !verse || !line || !row.isConnected) return;
  clear(line);
  row.dataset['filled'] = '1';
  line.append(...verseBody(app, chapter, verse, app.settings.placesView, row.dataset['id'] ?? null, key));
}

// ---------------------------------------------------------------- search

async function showResults(app: App, search: HTMLInputElement, results: HTMLElement): Promise<void> {
  const query = search.value.trim();
  clear(results);
  if (!query) {
    results.hidden = true;
    return;
  }
  const add = (label: string, detail: string, hash: string, original?: Node): void => {
    results.append(h('li', { dataset: { hash }, class: results.childElementCount ? '' : 'on' }, h('span', { class: 'r-main' }, label, original ? ' ' : '', original ?? ''), h('span', { class: 'r-sub' }, detail)));
  };
  const ref = parseReference(query, app.books);
  if (ref) add(formatReference(ref, app.books), 'Go to', '#/' + formatVerseId(ref).replace(/\./g, '/'));
  const lexicons = await Promise.all((['grc', 'hbo'] as const).map((lang) => loadLexicon(app.library, lang).catch(() => [] as readonly LexiconEntry[])));
  if (search.value.trim() !== query) return;
  const matches = (['grc', 'hbo'] as const).flatMap((lang, i) => searchLexicon(lexicons[i] ?? [], query, 12).map((m) => ({ ...m, lang })));
  matches.sort((a, b) => a.rank - b.rank || b.entry.count - a.entry.count);
  for (const { entry, lang } of matches.slice(0, 16)) {
    add(entry.gloss || entry.lemma, `${entry.translit || entry.strong} · ${entry.count.toLocaleString()} · ${LANGUAGE_NAMES[lang]}`, wordHash(lang, entry.key), original(lang, entry.lemma, 'orig-inline'));
  }
  if (!results.childElementCount) results.append(h('li', { class: 'none' }, 'No reference or word matches'));
  results.hidden = false;
}

// ---------------------------------------------------------------- dialogs

/** The text shown, chosen from a sheet where the bar has no room for the switch. */
function openViews(app: App): void {
  const { dialog } = app.el;
  const pick = <Value extends string>(label: string, now: Value, options: readonly (readonly [Value, string, string])[], set: (value: Value) => void): HTMLElement =>
    h('div', { class: 'views wide', role: 'group', 'aria-label': label }, ...options.map(([value, text, hint]) => h('button', { type: 'button', 'aria-selected': String(value === now), title: hint, onclick: () => (set(value), draw()) }, text)));
  const draw = (): void => {
    const view = app.settings.view;
    clear(dialog);
    dialog.append(
      h('div', { class: 'sheet-head' }, h('h2', null, 'Text'), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, '×')),
      pick('View', view, (['interlinear', 'reading', 'translation'] as const).map((v) => [v, VIEW_LABELS[v], VIEW_HINTS[v]] as const), (v) => setView(app, v)),
      h('p', { class: 'dim small' }, view === 'translation' ? (app.translations[translationName(app)]?.name ?? 'Your own translation, as far as it is written') : VIEW_HINTS[view]),
    );
    if (view === 'interlinear') dialog.append(pick('Interlinear', app.settings.glosses, GLOSS_ORDER.map((g) => [g, glossLabel(app, g), GLOSS_HINTS[g]] as const), (g) => setGlosses(app, g)), h('p', { class: 'dim small' }, GLOSS_HINTS[app.settings.glosses]));
    if (view === 'translation') {
      dialog.append(translationList(app, draw));
    }
  };
  draw();
  dialog.showModal();
}

function openPicker(app: App, typing: boolean): void {
  const { dialog } = app.el;
  const current = app.route.kind === 'read' ? app.route.ref : parseVerseId(app.settings.last);
  const show = (book: Readonly<Book> | null): void => {
    clear(dialog);
    const head = h('div', { class: 'sheet-head' }, h('h2', null, book ? book.name : 'Books'), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, '×'));
    // A reference or a word typed goes straight there; the books below are for browsing.
    const search = h('input', { class: 'search-input', type: 'search', placeholder: 'Reference or word', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Go to a reference or find a word' });
    const results = h('ul', { class: 'results', hidden: true });
    wireSearch(app, search, results);
    dialog.append(head, h('div', { class: 'search' }, search, results));
    if (typing) window.setTimeout(() => search.focus(), 0);
    const places = readingPlaces(app);
    if (places.length) {
      dialog.append(
        h('h3', null, 'Your places'),
        h(
          'ul',
          { class: 'places' },
          ...places.map((place, index) =>
            h(
              'li',
              null,
              h('button', { type: 'button', class: place.now ? 'on' : '', onclick: () => (dialog.close(), goToPlace(app, place.id)) }, h('span', null, place.label), h('span', { class: 'dim' }, `${place.percent}%`)),
              ...([-1, 1] as const).map((by) =>
                h('button', { class: 'icon', type: 'button', disabled: index + by < 0 || index + by >= places.length, 'aria-label': `Move ${place.label} ${by < 0 ? 'earlier' : 'later'} in the list`, title: by < 0 ? 'Earlier in the list' : 'Later in the list', onclick: () => (reorderPlace(app, place.id, by), show(book)) }, by < 0 ? '‹' : '›'),
              ),
              h('button', { class: 'icon', type: 'button', 'aria-label': `Forget the place at ${place.label}`, title: 'Forget this place', onclick: () => ((app.settings.places = app.settings.places.filter((p) => p.id !== place.id)), saveSettings(app.host, app.settings), drawPlaces(app), show(book)) }, '×'),
            ),
          ),
        ),
      );
    }
    if (!book) {
      for (const [title, lang] of [['Hebrew scriptures', 'hbo'], ['Greek scriptures', 'grc']] as const) {
        dialog.append(h('h3', null, title), h('div', { class: 'grid books' }, ...app.books.filter((b) => b.lang === lang).map((b) => h('button', { type: 'button', class: b.code === current?.book ? 'on' : '', onclick: () => (b.chapters.length === 1 ? go(b, 1) : show(b)) }, b.name, ...(b.written ? [' ', h('span', { class: 'written' }, b.written)] : [])))));
      }
    } else {
      head.prepend(h('button', { class: 'icon', type: 'button', 'aria-label': 'All books', onclick: () => show(null) }, '‹'));
      dialog.append(h('div', { class: 'grid chapters' }, ...book.chapters.map((_, i) => h('button', { type: 'button', class: book.code === current?.book && i + 1 === current.chapter ? 'on' : '', onclick: () => go(book, i + 1) }, String(i + 1)))));
    }
  };
  const go = (book: Readonly<Book>, chapter: number): void => {
    dialog.close();
    location.hash = `#/${book.code}/${chapter}`;
  };
  show(app.books.find((b) => b.code === current?.book && b.chapters.length > 1) ?? null);
  dialog.showModal();
}

function openSettings(app: App): void {
  const { dialog } = app.el;
  const { settings } = app;
  const changed = (): void => {
    saveSettings(app.host, settings);
    applyAppearance(app);
    if (app.route.kind === 'read') renderChapter(app);
  };
  // One setting: what it is, a line under that where it needs saying, and the choices.
  const choice = <Value extends string>(label: string, value: Value, options: readonly (readonly [Value, string])[], set: (value: Value) => void, note = ''): HTMLElement =>
    h(
      'div',
      { class: 'setting' },
      h('span', { class: 'label' }, label, note ? h('span', { class: 'dim small' }, note) : ''),
      h(
        'div',
        { class: 'views' },
        ...options.map(([option, text]) =>
          h('button', { type: 'button', 'aria-selected': String(option === value), onclick: () => (set(option), changed(), draw()) }, text),
        ),
      ),
    );
  const draw = (): void => {
    clear(dialog);
    dialog.append(
      h('div', { class: 'sheet-head' }, h('h2', null, 'Settings'), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, '×')),
      choice('Appearance', settings.theme, [['auto', 'System'], ['light', 'Light'], ['dark', 'Dark']], (v) => (settings.theme = v)),
      h(
        'div',
        { class: 'setting' },
        h('span', null, 'Text size'),
        h('div', { class: 'views' }, h('button', { type: 'button', 'aria-label': 'Smaller', onclick: () => ((settings.size = Math.max(14, settings.size - 1)), changed(), draw()) }, 'A−'), h('span', { class: 'size' }, String(settings.size)), h('button', { type: 'button', 'aria-label': 'Larger', onclick: () => ((settings.size = Math.min(32, settings.size + 1)), changed(), draw()) }, 'A+')),
      ),
      choice('Side by side', settings.spread ? 'two' : 'one', [['one', 'One page'], ['two', 'Two pages']], (v) => (settings.spread = v === 'two'), 'While reading, on a wide window'),

      h('h3', null, 'Interlinear'),
      choice('Helps', settings.glosses, [['all', glossLabel(app, 'all')], ['rare', glossLabel(app, 'rare')], ['none', glossLabel(app, 'none')]], (v) => (settings.glosses = v), 'The English under each word'),
      ...(settings.glosses === 'rare'
        ? [choice('Rare', String(settings.rareBelow), RARE_STEPS.map((n) => [String(n), `${n}`] as const), (v) => (settings.rareBelow = Number(v)), 'A word used fewer times than this')]
        : []),
      choice('Hebrew', settings.hebrewOrder, [['rtl', 'Right to left'], ['ltr', 'Left to right']], (v) => (settings.hebrewOrder = v), 'The order of the words over their helps'),

      h('h3', null, 'Added by editors'),
      choice(
        'Punctuation',
        settings.punctuation ? 'on' : 'off',
        [['on', 'Shown'], ['off', 'Hidden']],
        (v) => (settings.punctuation = v === 'on'),
        'Greek: scribes from about the 9th century, here the SBL edition of 2010. Hebrew: the Masoretes’ accents, 7th to 10th century.',
      ),
      choice('Words of Jesus in red', settings.redLetters ? 'on' : 'off', [['off', 'Off'], ['on', 'On']], (v) => (settings.redLetters = v === 'on'), Object.values(app.translations).find((t) => t.speech)?.speech ?? ''),

      h('h3', null, 'Study'),
      choice('Page', settings.paging ? 'pages' : 'scroll', [['scroll', 'Scrolls'], ['pages', 'Turns']], (v) => (settings.paging = v === 'pages')),
      choice('Verses', settings.verses[settings.view], [['lines', 'A line each'], ['inline', 'Running'], ['none', 'Unnumbered']], (v) => (settings.verses[settings.view] = v), `In the ${VIEW_LABELS[settings.view].toLowerCase()} view; each view keeps its own`),
    );
    if (app.library.source.keep) {
      dialog.append(h('h3', null, 'This device'));
      const here = app.books.find((b) => b.code === parseVerseId(settings.last)?.book);
      const keep = (paths: readonly string[], what: string): void => {
        dialog.close();
        toast(app, `Keeping ${what}…`);
        void keepPaths(app.library, paths, (done, all) => done % 20 === 0 && toast(app, `Keeping ${what}: ${done.toLocaleString()} of ${all.toLocaleString()} files`)).then((failed) =>
          toast(app, failed ? `${failed.toLocaleString()} files of ${what} could not be fetched` : `${what[0]?.toUpperCase()}${what.slice(1)} can now be read with no connection`),
        );
      };
      dialog.append(
        h(
          'div',
          { class: 'setting' },
          h('span', { class: 'label' }, 'Offline', h('span', { class: 'dim small' }, 'Keep on this device, to read with no connection')),
          h(
            'div',
            { class: 'views' },
            ...(here ? [h('button', { type: 'button', onclick: () => keep(chapterPaths(here), here.name) }, here.name)] : []),
            h('button', { type: 'button', onclick: () => keep(allPaths(app.books), 'the whole text') }, 'The whole text'),
          ),
        ),
      );
    }
    dialog.append(h('p', { class: 'setting' }, h('a', { href: '#/mine', onclick: () => dialog.close() }, 'Your verses, notes and words'), ' · ', h('a', { href: '#/guide', onclick: () => dialog.close() }, 'How to read this'), ' · ', h('a', { href: '#/letters', onclick: () => dialog.close() }, 'Letters and sounds'), ' · ', h('a', { href: '#/sources', onclick: () => dialog.close() }, 'Sources and licenses')));
    const kept = (['grc', 'hbo'] as const).flatMap((lang) => keptOriginals(settings, lang).map((key) => ({ lang, key })));
    dialog.append(
      h('h3', null, 'Words kept in Greek or Hebrew'),
      choice('Written', settings.script, [['original', 'In their letters'], ['translit', 'Transliterated']], (v) => {
        settings.script = v;
        if (app.chapter) void needLexicon(app, app.chapter.lang).then(() => app.route.kind === 'read' && renderChapter(app));
      }),
    );
    if (!kept.length) {
      dialog.append(h('p', { class: 'dim' }, 'None yet. Select a word while reading and choose “Show in Greek everywhere” or “Show in Hebrew everywhere”.'));
    } else {
      dialog.append(
        h(
          'ul',
          { class: 'kept' },
          ...kept.map(({ lang, key }) => {
            const entry = app.lexicon[lang]?.get(key);
            return h('li', null, h('a', { href: wordHash(lang, key), onclick: () => dialog.close() }, original(lang, entry?.lemma ?? key, 'orig-inline'), entry ? ` ${entry.gloss}` : ''), h('button', { type: 'button', class: 'icon', 'aria-label': 'Show in English', onclick: () => (toggleOriginal(settings, lang, key), changed(), draw()) }, '×'));
          }),
        ),
      );
    }
  };
  void Promise.all((['grc', 'hbo'] as const).filter((lang) => keptOriginals(settings, lang).length).map((lang) => needLexicon(app, lang))).then(() => dialog.open && draw());
  draw();
  dialog.showModal();
}
