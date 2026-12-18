import { shuffle } from './util.ts';

// Our own lists, family friendly. Easy words are one clear shape; hard ones are ideas or need several marks.
const EASY = `apple banana carrot cherry pizza cake cookie egg bread cheese ice-cream lemon grapes strawberry pear
sun moon star cloud rainbow tree flower grass leaf mountain river island volcano beach rain snow
dog cat fish bird horse cow pig duck rabbit mouse frog snake turtle elephant giraffe monkey penguin owl butterfly spider bee whale shark
house door window chair table bed lamp clock key book pencil scissors umbrella hat shoe sock glasses ring crown
car bus bike boat train plane rocket balloon kite ball drum guitar bell cup bottle spoon fork bowl
heart smile hand foot eye nose tooth ladder bridge fence flag candle gift box envelope
broom bucket basket button comb brush towel pillow blanket mirror toaster kettle teapot sink soap
corn tomato potato onion mushroom pumpkin broccoli peach orange coconut donut 
sheep goat bear fox wolf deer lion tiger zebra camel koala panda ant snail worm crab starfish
 boat-sail sled pond bench swing slide wheel tire road sign rope anchor`;

const MEDIUM = `castle pirate dragon robot ghost wizard mermaid unicorn knight astronaut snowman scarecrow vampire dinosaur
lighthouse windmill tent campfire tractor submarine helicopter skateboard roller-coaster ferris-wheel treehouse igloo cactus
pineapple watermelon sandwich popcorn pancake spaghetti hamburger sushi pretzel cupcake lollipop taco
telescope microscope compass lantern trophy backpack suitcase bicycle trumpet piano violin camera headphones
octopus jellyfish crocodile kangaroo flamingo hedgehog peacock squirrel scorpion seahorse dolphin parrot
snowflake waterfall tornado lightning sunrise desert jungle iceberg bonfire fireworks
doctor farmer chef painter fisherman firefighter detective clown magician
bathtub toothbrush hammock fountain scarf mitten staircase chimney sailboat parachute
skyscraper drawbridge beehive honeycomb anthill birdhouse greenhouse barn
marching-band orchestra conductor ballerina acrobat juggler skier surfer diver swimmer
wheelchair-ramp bakery pharmacy airport harbour subway taxi ambulance
backyard-pool picnic barbecue bowling basketball tennis golf archery chess puzzle domino
fossil volcano-eruption meteor comet planet satellite alien spaceship
broken-heart rubber-duck hot-air-balloon baby-carriage wedding-cake`;

const HARD = `time-travel birthday-party library museum traffic-jam thunderstorm eclipse
gravity echo shadow dream whisper secret hiccup tickle sunburn nightmare
photographer lighthouse-keeper marathon treasure-map escape-room magic-trick
recycling bookworm bedtime-story rainy-day sandcastle snowball-fight tug-of-war
hide-and-seek stage-fright first-aid bird-watching road-trip cliffhanger
pot-of-gold goldfish-bowl game-night paper-airplane message-in-a-bottle
spaghetti-western time-capsule sleepwalking cloud-nine home-run`;

const split = (s: string): string[] => s.split(/\s+/).filter(Boolean).map((w) => w.replaceAll('-', ' '));

export const WORDS = { easy: split(EASY), medium: split(MEDIUM), hard: split(HARD) } as const;

export type WordPool = 'all' | 'easy';

// One easy, one medium, one hard choice, so a drawer can pick what they can draw; used words are skipped.
export function choices(pool: WordPool, used: ReadonlySet<string>, rnd: () => number, n = 3): string[] {
  const free = (list: readonly string[]): string[] => shuffle(list.filter((w) => !used.has(w)), rnd);
  const e = free(WORDS.easy);
  const m = pool === 'easy' ? free(WORDS.easy.slice().reverse()) : free(WORDS.medium);
  const h = pool === 'easy' ? free(WORDS.easy) : free(WORDS.hard);
  const out: string[] = [];
  for (const list of [e, m, h]) {
    const w = list.find((x) => !out.includes(x));
    if (w) out.push(w);
  }
  const rest = shuffle([...e, ...m, ...h], rnd);
  for (const w of rest) {
    if (out.length >= n) break;
    if (!out.includes(w)) out.push(w);
  }
  return out.slice(0, n);
}
