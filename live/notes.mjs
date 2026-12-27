// The words behind Hush Live's picture, all in the "How it works" panel: how to read each layout, what
// each part of the music is and where the idea comes from, and a short history of music made by rules.

export const READ = {
  orbit: ['One turn of the circle is one form, a few minutes of music. It starts at the top and goes clockwise.', ['Dots', 'melody notes, bigger when louder and further out when higher'], ['Bands', 'the chords underneath'], ['Wedges', 'sections, reaching further out when the music is tense']],
  loom: ['Time runs from left to right across one form, a few minutes of music. High notes are at the top.', ['Dots', 'melody notes, bigger when louder'], ['Bars', 'the chords, as long as they are held'], ['Background', 'sections, stronger in colour when the music is tense']],
  bloom: ['The twelve notes stand round a clock with the home note at the top. One form, a few minutes of music, runs from the rim to the middle.', ['Shapes', 'chords, each joining its notes. The outlined one is sounding now'], ['Dots', 'melody notes, bigger when louder'], ['Strength of colour', 'how tense the music is']],
  dunes: ['Each ridge is one section of the music, the first furthest away. Time runs from left to right.', ['Dots', 'melody notes, bigger when louder'], ['Ridge height', 'how high the melody climbs, and how tense it is'], ['Line along the ridge', 'the chords']],
};
export const RINGS = ['Open rings', 'tape loops coming round'];
export const COLOUR = ['Colour', 'the home note picks the hue, and the mode how light or dark it is'];

export const TIPS = [
  { title: 'Melody', lesson: 'walls',
    now: 'Short motifs of three to five notes: mostly steps, sometimes a leap. A step past the edge of its range bounces back in.',
    then: 'Iannis Xenakis put “elastic barriers” around his random walks for the same reason. In GENDY3 (1991) they kept every wandering sound wave within reach.' },
  { title: 'Chords', lesson: 'qa',
    now: 'Held for whole phrases. Each voice moves to the nearest note it can in the next chord. The words under the place’s name say how far from home the chord feels.',
    then: 'The three jobs a chord can do (home, leaving, wanting to return) were set out by Hugo Riemann in the 1890s. Hush picks a job first and a chord second.' },
  { title: 'Key', lesson: 'keys',
    now: 'The home note and its scale. To reach the next place’s key, Hush walks there one changed note at a time.',
    then: 'Mykola Diletsky drew the first known circle of fifths in Grammatika (1677). Neighbours on it share all but one note, which is why short steps around it sound smooth.' },
  { title: 'Form and tension', lesson: 'storm',
    now: 'The plan for the next few minutes, section by section. It is the line of bars under the place’s name. Tension decides how far chords stray, how busy the melody is and how bright it sounds.',
    then: 'Xenakis alternated “perturbation” and “equilibrium” to give chance a direction. Tundra and Deep sea follow Stockhausen’s idea from around 1960 instead: still moments that don’t lead anywhere.' },
  { title: 'Drone', lesson: 'harmonics',
    now: 'The low notes that hold everything up. You hear them all the time but they aren’t drawn. They glide to new notes over ten seconds or more.',
    then: 'A held tone under a moving melody is one of the oldest ideas in music, from bagpipes to the tanpura. In the 1960s La Monte Young made pieces of little else.' },
  { title: 'Tape loops', lesson: 'loops',
    now: 'Three single notes repeating every 23.5, 25.9 and 29.9 seconds. No two lengths share a simple ratio, so they almost never line up. Only Dawn, Snowfall and Deep sea use them.',
    then: 'They are the loop lengths behind “2/1” on Brian Eno’s Music for Airports (1978), where each loop held one sung note.' },
  { title: 'Today’s composer', lesson: 'memory',
    now: 'Today’s date is the seed, and the seed sets a temperament that holds until midnight UTC. Tomorrow is a different composer with the same rules.',
    then: 'Computers don’t roll dice; they work out numbers that only look random from a starting value. Start from the same value and you get the same music, which is how everyone here hears the same thing.' },
];

export const NOTES = [
  { year: '1677', text: 'Mykola Diletsky draws the first known circle of fifths, a map of which keys are neighbours. Hush still finds its way by it.', lesson: 'keys' },
  { year: '1757', text: 'Johann Philipp Kirnberger publishes a way to compose minuets and polonaises by throwing dice. The chance is in the throw; the taste is in the table of bars he wrote.', lesson: 'rules' },
  { year: '1843', text: 'Ada Lovelace imagines that Babbage’s engine “might compose elaborate and scientific pieces of music of any degree of complexity or extent”, if harmony could be put into rules.', lesson: 'rules' },
  { year: '1913', text: 'Andrey Markov counts which letters follow which in Pushkin’s Eugene Onegin. His chains now help choose which note follows which in this melody.', lesson: 'markov' },
  { year: '1948', text: 'Claude Shannon gives unpredictability a unit, the bit. Hush measures its own melody in bits, and corrects itself when it gets too orderly or too wild.', lesson: 'markov' },
  { year: '1951', text: 'John Cage writes Music of Changes by tossing coins and consulting the I Ching, to take his own taste out of the music.', lesson: 'rules' },
  { year: '1957', text: 'Lejaren Hiller and Leonard Isaacson have the ILLIAC I computer write a string quartet, the Illiac Suite: random notes, kept only when they pass the rules.', lesson: 'rules' },
  { year: '1959', text: 'Xenakis builds Analogique B from thousands of tiny grains of sound, steered by tables of probability between storm and calm.', lesson: 'storm' },
  { year: 'c. 1960', text: 'Karlheinz Stockhausen describes moment form: sections that are complete in themselves and lead nowhere. Tundra and Deep sea play in it.', lesson: 'moments' },
  { year: '1964', text: 'Terry Riley’s In C gives any number of players 53 short phrases, each to be repeated for as long as they like. The score is one page; no two performances match.', lesson: 'rules' },
  { year: '1965', text: 'Steve Reich plays two copies of one tape loop at slightly different speeds. As they slip apart, It’s Gonna Rain writes itself.', lesson: 'space' },
  { year: '1975', text: 'Brian Eno’s Discreet Music feeds two short melodies through a long tape delay and leaves them to it. He is present mostly as the person who built the system.', lesson: 'space' },
  { year: '1978', text: 'Music for Airports. Loops of about 23.5, 25.9 and 29.9 seconds drift against each other and make chords nobody chose. Dawn, Snowfall and Deep sea turn the same three lengths.', lesson: 'loops' },
  { year: '1991', text: 'In GENDY3 a computer draws every sound wave itself, each one the last with its corners nudged by chance and held inside walls.', lesson: 'walls' },
  { year: '1996', text: 'Eno releases Generative Music 1 on a floppy disk. It holds rules for SSEYO’s Koan software, not recordings, and plays differently every time.', lesson: 'cinema' },
  { year: '2000', text: 'Jem Finer’s Longplayer starts on 1 January and is written to run for a thousand years without repeating, from twenty minutes of singing bowls.', lesson: 'loops' },
];
