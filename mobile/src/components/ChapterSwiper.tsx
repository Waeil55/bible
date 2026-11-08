// Turning chapters with a finger in a browser: only the chapter open and its two neighbours exist, side by side, and the
// finger moves them. So a swipe can reach the next chapter or the one before, and nothing else can happen.
//
// The phone apps have a list of every chapter that scrolls and snaps (ChapterPager in app/(tabs)/bible.tsx). Do not bring
// that to the web. On an iPhone it ran through the Bible by itself at about twenty chapters a second, with the title
// standing still. That is the rate at which the list adds and removes pages, so most likely its snapping and that fed each
// other. WebKit on a computer did not show it, so a test there would not have caught it again.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactElement } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { getBooks } from '@/engine';
import { allChapters, type ChapterPlace } from '@/lib/chapters';
import { noteChapterOpened } from '@/lib/store';

const TURN_MS = 240;
const BACK_MS = 180;
const DIRECTION_AFTER = 8; // how far a finger goes before its direction counts
const FAR_ENOUGH = 0.2; // of the page's width, to turn the page when let go
const FAST_ENOUGH = 0.35; // points a millisecond: a flick turns the page even if short
const STILL_AFTER = 100; // a finger that stopped this long before lifting was not flicking
const PAST_THE_END = 0.25; // how much the page follows where there is no chapter to go to
const MARK = 'data-chapter-swiper';

/** Up and down stays the browser's, to scroll the words. Sideways is left to this page. Every element under the finger has a say, so it goes on all of them. */
function keepSidewaysForUs(box: HTMLElement) {
  box.setAttribute(MARK, '');
  if (document.getElementById(MARK)) return;
  const style = document.createElement('style');
  style.id = MARK;
  style.textContent = `[${MARK}], [${MARK}] * { touch-action: pan-y pinch-zoom !important; }`;
  document.head.appendChild(style);
}

function slide(row: HTMLElement | null, x: number, ms = 0) {
  if (!row) return;
  row.style.transition = ms ? `transform ${Math.round(ms)}ms cubic-bezier(0.22, 0.61, 0.36, 1)` : 'none';
  // (nothing at rest: a transform here would make every page a layer of its own, for no use while reading)
  row.style.transform = x ? `translate3d(${x}px, 0, 0)` : 'none';
}

interface Finger {
  x: number;
  y: number;
  dx: number;
  lastX: number;
  lastT: number;
  speed: number;
}

export function ChapterSwiper({ book, chapter, rightToLeft, renderPage }: { book: string; chapter: number; rightToLeft: boolean; renderPage: (place: ChapterPlace, active: boolean) => ReactElement }) {
  const { width } = useWindowDimensions();
  const chapters = useMemo(() => allChapters(getBooks()), []);
  const index = useMemo(() => Math.max(0, chapters.findIndex((x) => x.book === book && x.chapter === chapter)), [chapters, book, chapter]);
  // the side the next chapter lies on: the left in Arabic
  const way = rightToLeft ? -1 : 1;
  const box = useRef<View>(null);
  const row = useRef<View>(null);
  const now = useRef({ index, way, width, chapters });
  const drawn = useRef(index);
  const turning = useRef<{ to: ChapterPlace; timer: ReturnType<typeof setTimeout> } | null>(null);
  const swiped = useRef(false);
  // a finger is moving the pages: a verse under it is not being pressed
  const sideways = useRef(false);

  const finishTurn = useCallback(() => {
    const turn = turning.current;
    if (!turn) return;
    clearTimeout(turn.timer);
    turning.current = null;
    swiped.current = true;
    noteChapterOpened(turn.to.book, turn.to.chapter);
  }, []);

  // Before anything is painted: the pages have just been placed around the new chapter, so the row goes back to its place
  // with no flicker. A chapter opened from elsewhere (the arrows, the end of a recording) slides in from its side; a far one just appears.
  useLayoutEffect(() => {
    now.current = { index, way, width, chapters };
    const was = drawn.current;
    drawn.current = index;
    if (was === index) return;
    const el = row.current as unknown as HTMLElement | null;
    if (swiped.current) {
      swiped.current = false;
      slide(el, 0);
      return;
    }
    if (turning.current) {
      clearTimeout(turning.current.timer);
      turning.current = null;
    }
    const step = index - was;
    if (Math.abs(step) !== 1) {
      slide(el, 0);
      return;
    }
    slide(el, step * way * width);
    el?.getBoundingClientRect();
    slide(el, 0, TURN_MS);
  }, [index, way, width, chapters]);

  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (!el) return undefined;
    const pages = () => row.current as unknown as HTMLElement | null;
    keepSidewaysForUs(el);
    let finger: Finger | null = null;
    // A finger's events go to the element it first touched, even once that element has left the page ("loading" replaced by
    // the verses, say), and from there they no longer reach this box. So they are listened for on that element.
    let touched: EventTarget | null = null;
    const letGoOfTouched = () => {
      touched?.removeEventListener('touchmove', onMove as EventListener);
      touched?.removeEventListener('touchend', onEnd as EventListener);
      touched?.removeEventListener('touchcancel', onEnd as EventListener);
      touched = null;
    };

    const backToPlace = () => {
      const f = finger;
      finger = null;
      sideways.current = false;
      if (f && f.dx) slide(pages(), 0, BACK_MS);
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        backToPlace();
        return;
      }
      // a turn under way ends now, and this finger can start the next
      finishTurn();
      letGoOfTouched();
      touched = e.target;
      touched?.addEventListener('touchmove', onMove as EventListener, { passive: false });
      touched?.addEventListener('touchend', onEnd as EventListener, { passive: true });
      touched?.addEventListener('touchcancel', onEnd as EventListener, { passive: true });
      const t = e.touches[0];
      sideways.current = false;
      finger = { x: t.clientX, y: t.clientY, dx: 0, lastX: t.clientX, lastT: e.timeStamp, speed: 0 };
    };

    function onMove(e: TouchEvent) {
      if (!finger || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - finger.x;
      const dy = t.clientY - finger.y;
      if (!sideways.current) {
        if (Math.abs(dx) < DIRECTION_AFTER && Math.abs(dy) < DIRECTION_AFTER) return;
        if (Math.abs(dy) >= Math.abs(dx)) {
          // scrolling the words: this finger turns no page
          finger = null;
          return;
        }
        sideways.current = true;
      }
      if (e.cancelable) e.preventDefault();
      const since = e.timeStamp - finger.lastT;
      if (since > 0) finger.speed = (t.clientX - finger.lastX) / since;
      finger.lastX = t.clientX;
      finger.lastT = e.timeStamp;
      finger.dx = dx;
      const { index: i, way: w, chapters: all } = now.current;
      slide(pages(), all[i - Math.sign(dx) * w] ? dx : dx * PAST_THE_END);
    }

    function onEnd(e: TouchEvent) {
      if (e.touches.length) return;
      letGoOfTouched();
      const f = finger;
      if (!f || !sideways.current) {
        finger = null;
        sideways.current = false;
        return;
      }
      const { index: i, way: w, width: wide, chapters: all } = now.current;
      const to = all[i - Math.sign(f.dx) * w];
      const stillMoving = e.timeStamp - f.lastT < STILL_AFTER;
      const flicked = stillMoving && Math.abs(f.speed) > FAST_ENOUGH && Math.sign(f.speed) === Math.sign(f.dx);
      if (e.type !== 'touchend' || !to || !(flicked || Math.abs(f.dx) > wide * FAR_ENOUGH)) {
        backToPlace();
        return;
      }
      finger = null;
      sideways.current = false;
      const ms = Math.max(120, (TURN_MS * (wide - Math.abs(f.dx))) / wide);
      slide(pages(), Math.sign(f.dx) * wide, ms);
      turning.current = { to, timer: setTimeout(finishTurn, ms + 20) };
    }

    // (a browser moves a hidden box to show what is focused in it; the pages only ever move by the row)
    const stayPut = () => {
      if (el.scrollLeft) el.scrollLeft = 0;
    };

    // (with nothing to do, but it tells an iPhone to ask this page before moving anything, as it decides that when a finger lands)
    const askFirst = () => undefined;
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', askFirst, { passive: false });
    el.addEventListener('scroll', stayPut, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', askFirst);
      el.removeEventListener('scroll', stayPut);
      letGoOfTouched();
      if (turning.current) {
        clearTimeout(turning.current.timer);
        turning.current = null;
      }
    };
  }, [finishTurn]);

  return (
    <View ref={box} style={styles.box} onMoveShouldSetResponderCapture={() => sideways.current}>
      <View ref={row} style={StyleSheet.absoluteFill}>
        {[index - 1, index, index + 1].map((i) => {
          const place = chapters[i];
          if (!place) return null;
          const on = i === index;
          return (
            <View key={`${place.book}.${place.chapter}`} aria-hidden={!on} style={[styles.page, { width, left: (i - index) * way * width }]}>
              {renderPage(place, on)}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, overflow: 'hidden' },
  page: { position: 'absolute', top: 0, bottom: 0 },
});
