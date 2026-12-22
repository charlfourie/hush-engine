// Visitor stats for Hush Live, sent to the site's own cookieless Umami. Only the live site reports: a copy
// of this page elsewhere, a preview or a kiosk (?stream) sends nothing. If the stats server is away, the
// page carries on without it.
export const TRACKER = 'https://stats.charl.space/stats.js', WEBSITE = 'fc7e3eb7-1d45-4c58-beb8-ef61f5b236f7', HOST = 'hush.charl.space';

/** Listening times worth an event, in seconds heard since the page opened. */
export const MILESTONES = [[60, 'live-1-min'], [300, 'live-5-min'], [900, 'live-15-min'], [1800, 'live-30-min'], [3600, 'live-1-hour'], [7200, 'live-2-hours'], [14400, 'live-4-hours'], [28800, 'live-8-hours']];

/**
 * What a visitor does, as events. `send(name, data)` delivers one.
 * Time heard is measured on the audio clock, which stops when the sound does.
 */
export function visitStats(send) {
  let before = 0, from = null, heard = 0, reached = 0; const opened = new Set();
  return {
    /** The sound has started: `clock` is the audio time, `place` what is on. */
    play(clock, place) { if (from !== null) return; from = clock; send('live-listen', { place }); },
    /** Call now and then while it plays. */
    tick(clock, place) {
      if (from === null) return;
      heard = before + Math.max(0, clock - from);
      while (reached < MILESTONES.length && heard >= MILESTONES[reached][0]) send(MILESTONES[reached++][1], { place });
    },
    stop(clock, place) {
      if (from === null) return;
      this.tick(clock, place);
      send('live-stop', { place, minutes: Math.round((heard - before) / 6) / 10 });
      before = heard; from = null;
    },
    /** A panel's explanation was opened: once a visit for each. */
    read(title) { if (!opened.has(title)) { opened.add(title); send('live-explain', { title }); } },
    lesson(id) { send('live-lesson', { lesson: id }); },
    /** The sound broke up, and the page changed to the lighter sound. */
    gaps(place) { send('live-gaps', { place }); },
    failed(error) { send('live-no-sound', { error: String(error?.name || error).slice(0, 60) }); },
  };
}

/** Load the tracker, and return a `send` that holds events until it is there. */
export function tracker() {
  let waiting = [];
  const send = (name, data) => { if (waiting) { if (waiting.length < 50) waiting.push([name, data]); } else try { Promise.resolve(window.umami.track(name, data)).catch(() => {}); } catch { /* never the music's problem */ } };
  const s = document.createElement('script');
  s.src = TRACKER; s.async = true; s.dataset.websiteId = WEBSITE; s.dataset.domains = HOST; s.dataset.tag = 'hush-live';
  s.onload = () => { const w = waiting; waiting = null; if (window.umami) for (const e of w) send(...e); };
  document.head.append(s);
  return send;
}
