// When is the sound breaking up? Browsers count the gaps they had to play as silence. One now and then is
// nothing (a laptop waking, a tab being dragged), and starting up can cause a few, so it takes gaps in
// three different seconds out of any thirty, after the first five of a session.
export function gapWatch({ settle = 5, within = 30, needed = 3 } = {}) {
  let who = null, since = 0, count = 0, bad = [];
  /** Call about once a second with the audio time, the gaps so far and the session playing. True when it's too many. */
  return (time, events, session) => {
    if (session !== who) { who = session; since = time; bad = []; }
    const more = events > count; count = events;
    if (time - since < settle) return false;
    if (more) bad.push(time);
    bad = bad.filter((t) => time - t < within);
    return bad.length >= needed;
  };
}
