/*
  BAEBLADE ACADEMY — STARTING DATA

  This is only used the very first time the site opens (or after
  "Restore default questions" in Admin → Questions).
  After that, edit everything in the Admin panel — no code needed.

  Each answer's "fx" says how many points it adds to each stat:
    atk = Attack   def = Defense   sta = Stamina   bal = Balance
*/
window.BAEBLADE_DEFAULTS = {
  eventName: "Baeblade Academy",
  tagline: "Blader Assessment Day",
  contentVersion: 6,

  roster: [
    { name: "Mig",    exp: "Expert" },
    { name: "Cuthy",  exp: "Beginner" },
    { name: "Josh",   exp: "Beginner" },
    { name: "Lerena", exp: "Beginner" },
    { name: "Barney", exp: "Beginner" },
    { name: "Katie",  exp: "Beginner" },
    { name: "Mitch",  exp: "Beginner" },
    { name: "Tony",   exp: "Expert" },
    { name: "Jeff",   exp: "Expert" },
    { name: "Paul",   exp: "Expert" },
    { name: "Storm",  exp: "Expert" },
    { name: "Jonny",  exp: "Expert" },
    { name: "Nkone",  exp: "Intermediate" }
  ],

  /* PROFILE QUIZ — about the Blader themselves.
     fx   = stat points (atk Attack, def Defense, sta Stamina, bal Balance)
     arch = archetype the answer leans towards (see archetypes below)
     look = phrase added to their character-art description */
  questions: [
    { text: "Your everyday style is…", role: "style", options: [
      { text: "Streetwear: sneakers, hoodies, caps", fx: { atk: 2, bal: 1 }, arch: "rebel", look: "streetwear: oversized hoodie or bomber jacket, baggy cargos, chunky sneakers and a cap" },
      { text: "Sharp and put-together", fx: { def: 2, bal: 1 }, arch: "strategist", look: "sharp smart-casual: a fitted tailored jacket, crisp collar, slim trousers and clean lines" },
      { text: "Sporty, always ready to move", fx: { sta: 2, atk: 1 }, arch: "hero", look: "sporty athleisure: zip-up track jacket, joggers, running shoes and a sweatband" },
      { text: "Vintage and thrifted, one of a kind", fx: { bal: 3 }, arch: "free", look: "vintage thrift: patched denim jacket over a faded band tee, covered in pins and badges" },
      { text: "All black everything", fx: { def: 2, sta: 1 }, arch: "wolf", look: "all-black minimalist: layered black pieces, black boots, one small accent colour" },
      { text: "Loud colours and prints", fx: { atk: 2, bal: 1 }, arch: "star", look: "loud maximalist: bold clashing prints, bright colours and statement jewellery" },
      { text: "Preppy: collars, knits, loafers", fx: { def: 2, bal: 1 }, arch: "hero", look: "preppy: varsity jacket or cable-knit sweater over a collared shirt, chinos and loafers" } ] },

    { text: "Pick the walk-out music for your first battle.", options: [
      { text: "Heavy rock or metal", fx: { atk: 3 }, arch: "rebel", look: "rock-and-roll edge with studs and a torn sleeve" },
      { text: "Amapiano or hip-hop", fx: { bal: 2, atk: 1 }, arch: "star", look: "chains and swagger, hip-hop energy" },
      { text: "Pounding techno or EDM", fx: { sta: 2, atk: 1 }, arch: "free", look: "neon rave light trails" },
      { text: "Epic movie score", fx: { def: 2, bal: 1 }, arch: "hero", look: "heroic cinematic lighting" },
      { text: "Something nobody else has heard of", fx: { sta: 2, def: 1 }, arch: "wolf", look: "mysterious indie-kid details" },
      { text: "80s synthwave", fx: { bal: 2, sta: 1 }, arch: "strategist", look: "retro 80s synthwave glow" } ] },

    { text: "Your perfect free day?", options: [
      { text: "Something with an adrenaline rush", fx: { atk: 3 }, arch: "hero", look: "windswept, mid-action energy" },
      { text: "A long gaming session", fx: { def: 2, sta: 1 }, arch: "strategist", look: "gamer touches: a headset mic and controller-button motifs" },
      { text: "Outside: hike, surf or ride", fx: { sta: 3 }, arch: "free", look: "outdoor adventurer touches, rugged and sun-kissed" },
      { text: "Making something: art, music, food", fx: { bal: 3 }, arch: "free", look: "creative maker details, paint flecks on the sleeves" },
      { text: "Out with a big crowd", fx: { atk: 1, bal: 2 }, arch: "star", look: "crowd-pleaser charisma, a fan-favourite look" },
      { text: "Completely off the grid", fx: { def: 3 }, arch: "wolf", look: "lone-traveller look with a weathered hooded layer" } ] },

    { text: "Which world would you rather live in?", options: [
      { text: "Neon cyberpunk city", fx: { atk: 2, bal: 1 }, arch: "rebel", look: "neon cyberpunk city skyline in the background" },
      { text: "Ancient mountain temple", fx: { def: 2, sta: 1 }, arch: "strategist", look: "misty ancient mountain temple in the background" },
      { text: "Deep-space station", fx: { sta: 2, bal: 1 }, arch: "wolf", look: "starfield and space station in the background" },
      { text: "Wild jungle", fx: { atk: 1, sta: 2 }, arch: "free", look: "wild glowing jungle in the background" },
      { text: "Stadium under floodlights", fx: { atk: 2, bal: 1 }, arch: "star", look: "packed floodlit stadium in the background" },
      { text: "Floating sky kingdom", fx: { bal: 2, def: 1 }, arch: "hero", look: "floating sky islands in the background" } ] },

    { text: "Your friends would call you…", options: [
      { text: "Intense", fx: { atk: 3 }, arch: "rebel", look: "an intense, fiery stare" },
      { text: "The reliable one", fx: { def: 3 }, arch: "hero", look: "a calm, steady expression" },
      { text: "Unstoppable", fx: { sta: 2, atk: 1 }, arch: "hero", look: "a determined grin" },
      { text: "The funny one", fx: { bal: 3 }, arch: "star", look: "a cheeky, playful smile" },
      { text: "The mastermind", fx: { def: 1, bal: 2 }, arch: "strategist", look: "a knowing half-smile" },
      { text: "Mysterious", fx: { sta: 2, def: 1 }, arch: "wolf", look: "a cool, unreadable expression" } ] },

    { text: "Pick a superpower.", options: [
      { text: "Super speed", fx: { atk: 2, sta: 1 }, arch: "hero", look: "speed lines streaking around them" },
      { text: "Force field", fx: { def: 3 }, arch: "strategist", look: "a faint hexagonal energy shield" },
      { text: "Never get tired", fx: { sta: 3 }, arch: "wolf", look: "a steady, endless glow in their eyes" },
      { text: "Shapeshifting", fx: { bal: 3 }, arch: "free", look: "subtle shifting patterns across their clothes" },
      { text: "Control lightning", fx: { atk: 3 }, arch: "rebel", look: "sparks dancing on their fingertips" },
      { text: "Make everyone love you", fx: { bal: 2, atk: 1 }, arch: "star", look: "a spotlight glow" } ] },

    { text: "A rival trash-talks you before a match. You…", options: [
      { text: "Launch first and launch hard", fx: { atk: 3 }, arch: "rebel", look: "an aggressive forward lean" },
      { text: "Smile and let them wear themselves out", fx: { def: 3, sta: 1 }, arch: "strategist", look: "relaxed, unbothered body language" },
      { text: "Say nothing. Still spinning when they stop", fx: { sta: 3 }, arch: "wolf", look: "silent, focused body language" },
      { text: "Trash-talk back, louder", fx: { atk: 2, bal: 1 }, arch: "star", look: "a showboating, crowd-facing stance" } ] },

    { text: "Your animal energy?", options: [
      { text: "Shark", fx: { atk: 3 }, arch: "rebel", look: "shark-tooth motif on their gear" },
      { text: "Tortoise", fx: { def: 3 }, arch: "strategist", look: "hexagonal shell-plate motif on their gear" },
      { text: "Eagle", fx: { sta: 2, atk: 1 }, arch: "hero", look: "wing motif on their gear" },
      { text: "Fox", fx: { bal: 3 }, arch: "free", look: "fox-tail tassel on their gear" },
      { text: "Wolf", fx: { sta: 2, def: 1 }, arch: "wolf", look: "wolf-fang motif on their gear" },
      { text: "Peacock", fx: { bal: 2, atk: 1 }, arch: "star", look: "iridescent feather-pattern trim" } ] },

    { text: "Pre-battle fuel?", options: [
      { text: "Something extra spicy", fx: { atk: 3 }, arch: "rebel" },
      { text: "Biltong", fx: { def: 2, sta: 1 }, arch: "hero" },
      { text: "Energy drink", fx: { sta: 2, atk: 1 }, arch: "star" },
      { text: "A sweet treat", fx: { bal: 3 }, arch: "free" },
      { text: "Nothing. Focus", fx: { sta: 2, def: 1 }, arch: "wolf" } ] },

    { text: "In a group, you're the one who…", options: [
      { text: "Pitches the big, bold idea", fx: { atk: 3 }, arch: "rebel" },
      { text: "Spots the problems early", fx: { def: 3 }, arch: "strategist" },
      { text: "Keeps going after everyone quits", fx: { sta: 3 }, arch: "hero" },
      { text: "Keeps everyone laughing", fx: { bal: 3 }, arch: "star" },
      { text: "Quietly does it their own way", fx: { sta: 2, bal: 1 }, arch: "wolf" } ] },

    { text: "Last 30 seconds of a close match.", options: [
      { text: "All in. Big finish", fx: { atk: 3 }, arch: "hero" },
      { text: "Hold the line. Give them nothing", fx: { def: 3 }, arch: "strategist" },
      { text: "Stay calm. They'll tire first", fx: { sta: 3 }, arch: "wolf" },
      { text: "Read the moment, then improvise", fx: { bal: 3 }, arch: "free" } ] },

    { text: "What's your launch style?", options: [
      { text: "Full power, every time", fx: { atk: 3 }, arch: "rebel" },
      { text: "Steady and dead centre", fx: { def: 2, bal: 1 }, arch: "strategist" },
      { text: "Smooth and controlled", fx: { sta: 3 }, arch: "wolf" },
      { text: "With a flourish. It's a show", fx: { bal: 2, atk: 1 }, arch: "star" } ] }
  ],

  /* ARCHETYPES — the profile quiz tallies "arch" picks; the top one is shown on the Blader card
     and its look is added to the art description. */
  archetypes: {
    rebel:      { name: "The Rebel",      blurb: "Breaks the rules and the opponent's Bey.", perk: { name: "Reckless", text: "Call it before you launch. Win that battle and your points are doubled. Lose it and your opponent's points are doubled." }, look: "rebel attitude, a little scuffed and defiant" },
    strategist: { name: "The Strategist", blurb: "Three moves ahead before the launch.", perk: { name: "Read the Field", text: "Call it before you launch. Your opponent shows you their full combo, then you may swap one part on your own Bey." }, look: "composed strategist, sharp eyes, precise posture" },
    hero:       { name: "The Hero",       blurb: "Never quits. Always shows up for the team.", perk: { name: "Last Stand", text: "Call it when your team could lose the match on this battle. If you lose it, the result doesn't count and the battle is relaunched." }, look: "classic shonen hero energy, heroic and bright" },
    star:       { name: "The Showstopper", blurb: "Plays to the crowd and wins it.", perk: { name: "Crowd Pleaser", text: "Call it before you launch. Win that battle with a Burst, Over or Extreme finish and score 1 extra point." }, look: "showstopper flair and celebrity confidence" },
    wolf:       { name: "The Lone Wolf",  blurb: "Quiet, focused and impossible to read.", perk: { name: "Ghost Build", text: "Call it between two battles of a match. Rebuild your Bey out of sight; nobody sees the new combo until it launches." }, look: "lone-wolf cool, partly in shadow" },
    free:       { name: "The Free Spirit", blurb: "Unpredictable, creative, never the same twice.", perk: { name: "Coin Toss", text: "Call it before you launch and flip a coin. Heads: win that battle and score 2 extra points. Tails: nothing happens." }, look: "free-spirited, playful and unpredictable vibe" }
  },

  /* LIVE TEAM QUIZ — played at the party on the TV.
     "correct" is the number of the right answer: 0 = first, 1 = second, 2 = third, 3 = fourth.
     Edit or add your own in Admin → Team quiz. */
  teamQuiz: [
    { text: "What is a group of crows called?", options: ["A funeral", "A murder", "A coven", "A haunting"], correct: 1, seconds: 20 },
    { text: "Wombat poop comes out in which shape?", options: ["Spirals", "Perfect spheres", "Cubes", "Flat discs"], correct: 2, seconds: 20 },
    { text: "How many hearts does an octopus have?", options: ["One", "Two", "Three", "Eight"], correct: 2, seconds: 15 },
    { text: "Archaeologists found it in ancient Egyptian tombs, thousands of years old, and it was still edible. What was it?", options: ["Bread", "Honey", "Dates", "Cheese"], correct: 1, seconds: 20 },
    { text: "Which animal has fingerprints so close to ours they could confuse a crime scene?", options: ["Koala", "Chimpanzee", "Raccoon", "Sloth"], correct: 0, seconds: 20 },
    { text: "What does the tongue-eating louse do?", options: ["Eats a fish's tongue, then lives in its mouth as the tongue", "Licks the salt off sleeping sailors", "Lays eggs in human tongues", "Steals tongues from dead birds"], correct: 0, seconds: 25 },
    { text: "Which fish makes its home inside a sea cucumber's bottom?", options: ["Clownfish", "Pearlfish", "Pufferfish", "Catfish"], correct: 1, seconds: 20 },
    { text: "On Venus, which is longer?", options: ["A year is longer than a day", "A day is longer than a year", "They're exactly the same", "Venus has no days"], correct: 1, seconds: 20 },
    { text: "Cleopatra lived closer in time to which event than to the building of the Great Pyramid?", options: ["The Moon landing", "The fall of Rome", "The first Olympic Games", "The invention of writing"], correct: 0, seconds: 25 },
    { text: "Victorian families sometimes posed for photographs with…", options: ["Their pet snakes", "Their dead relatives", "Stuffed lions", "Their servants' ghosts"], correct: 1, seconds: 20 },
    { text: "On Mount Everest, a body nicknamed 'Green Boots' has been used as what?", options: ["A trail marker", "A good-luck charm", "A rescue dummy", "A weather vane"], correct: 0, seconds: 20 },
    { text: "What can the 'immortal jellyfish' do?", options: ["Live without water", "Turn back into a baby when it gets old or hurt", "Regrow from a single cell in your body", "Survive inside a volcano"], correct: 1, seconds: 20 }
  ],

  /* CHALLENGES — optional side minigames, not Beyblade-based. The winning team's members each swap one part from that box. Edit in Admin → Challenges. */
  challenges: [
    { box: "atk", title: "Super Smash Bros.", how: "Each team sends one player. Heats of up to 4 players, free-for-all, 3 stocks, items on low. Heat winners meet in a final; the last fighter standing wins it for their team." },
    { box: "def", title: "Poker Face", how: "The team sits in a row and keeps a straight face for 60 seconds while the other teams (no touching) try to make them laugh. Last team with nobody cracking wins." },
    { box: "sta", title: "Coin Spin", how: "Each member spins a R5 coin on the table. Add up the team's three spin times; the longest total wins. Host times with a phone." },
    { box: "bal", title: "Bizarre Trivia", how: "The live phone quiz on the TV: strange, true and slightly unsettling facts. Highest team average wins. Run it from Admin → Team quiz." }
  ]
};
