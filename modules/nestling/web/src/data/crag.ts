import { B, dr, eg, end, ex, fd, iff, play, pt, row, sw, when } from './dsl.ts';

export const CRAG = [
  B('peregrine', 'Peregrine', 'Falco peregrinus', 'falconidae', 'M', 'k', 'gfa', 4, 2, 'Its stoop from height is the fastest dive of any animal.', when('welcome', {}, pt(1))),
  B('puffin', 'Puffin', 'Fratercula arctica', 'alcidae', 'S', 'k', 'ff', 3, 2, 'Carries a row of small fish crosswise in its beak.', when('forage', { food: 'fish' }, fd('fish', 1))),
  B('gannet', 'Gannet', 'Morus bassanus', 'sulidae', 'L', 'k', 'ffa', 5, 2, 'Plunges into the sea from great height, folded like an arrow.', when('forage', {}, sw('fish', pt(2)))),
  B('raven', 'Raven', 'Corvus corax', 'corvidae', 'L', 'k', 'gaa', 4, 3, 'Clever enough to use tools and to hold a grudge.', play(dr(2))),
  B('chough', 'Chough', 'Pyrrhocorax pyrrhocorax', 'corvidae', 'M', 'k', 'gg', 3, 3, 'A red beak and legs on a black body, probing turf for ants.', when('welcome', { hab: 'crag' }, fd('grub', 1))),
  B('swift', 'Swift', 'Apus apus', 'apodidae', 'S', 'k', 'g', 2, 2, 'Eats, drinks, and even sleeps while flying.', when('study', {}, fd('grub', 1))),
  B('house-martin', 'House Martin', 'Delichon urbicum', 'hirundinidae', 'S', 'k', 'g', 2, 3, 'Builds a cup of mud pellets under the eaves of houses and cliffs.', when('nest', {}, eg(1, 'self'))),
  B('rock-dove', 'Rock Dove', 'Columba livia', 'columbidae', 'M', 'k', 'ss', 2, 2, 'The wild ancestor of the town pigeon.', when('forage', { food: 'seed' }, sw('seed', fd('any', 2)))),
  B('fulmar', 'Fulmar', 'Fulmarus glacialis', 'procellariidae', 'M', 'k', 'ff', 3, 1, 'Glides on stiff wings and can spit oil at an intruder.', when('forage', {}, fd('fish', 1))),
  B('kittiwake', 'Kittiwake', 'Rissa tridactyla', 'laridae', 'M', 'k', 'fa', 2, 3, 'Glues its nest to a ledge that looks far too small.', when('welcome', { who: 'any', hab: 'crag' }, eg(1, 'self'))),
  B('golden-eagle', 'Golden Eagle', 'Aquila chrysaetos', 'accipitridae', 'L', 'k', 'gfaa', 6, 2, 'Wings up to two metres across, and a territory of many square miles.', undefined, end({ e: 'size', size: 'L', each: 2 })),
  B('lammergeier', 'Lammergeier', 'Gypaetus barbatus', 'accipitridae', 'L', 'k', 'ggaa', 3, 2, 'Drops bones from the sky to break them on rocks.', when('dusk', {}, pt(1), fd('any', 1))),
  B('wallcreeper', 'Wallcreeper', 'Tichodroma muraria', 'tichodromidae', 'S', 'k', 'gg', 3, 2, 'Flicks crimson wings open as it climbs a cliff face.', when('study', {}, pt(1))),
  B('oystercatcher', 'Oystercatcher', 'Haematopus ostralegus', 'haematopodidae', 'M', 'k', 'gf', 3, 3, 'An orange beak that is either a hammer or a blade, depending on the bird.', when('egg', { hab: 'crag' }, fd('fish', 1))),
  B('cormorant', 'Cormorant', 'Phalacrocorax carbo', 'phalacrocoracidae', 'L', 'kr', 'ffa', 5, 3, 'Stands with wings held out to dry after a dive.', when('forage', { food: 'fish' }, eg(1, 'self'))),
  B('guillemot', 'Guillemot', 'Uria aalge', 'alcidae', 'M', 'k', 'fa', 3, 1, 'Lays a pear-shaped egg that spins instead of rolling off the ledge.', when('welcome', { who: 'any', hab: 'crag' }, fd('fish', 1))),
  B('razorbill', 'Razorbill', 'Alca torda', 'alcidae', 'M', 'k', 'ff', 3, 1, 'A thick bill with a white line, and a deep diver.', when('forage', {}, iff(row('crag', 3), fd('fish', 1)))),
  B('black-redstart', 'Black Redstart', 'Phoenicurus ochruros', 'muscicapidae', 'S', 'k', 'g', 1, 3, 'Sings from rooftops and rocky places and quivers its orange tail.', when('forage', { food: 'grub' }, eg(1, 'self'))),
  B('alpine-swift', 'Alpine Swift', 'Tachymarptis melba', 'apodidae', 'M', 'k', 'gga', 4, 2, 'A big white-bellied swift that can stay aloft for months.', when('study', {}, ex)),
  B('eagle-owl', 'Eagle Owl', 'Bubo bubo', 'strigidae', 'L', 'k', 'gfaa', 4, 3, 'Its call is a deep hoot that carries across a quarry.', when('nest', {}, pt(1))),
  B('snow-bunting', 'Snow Bunting', 'Plectrophenax nivalis', 'calcariidae', 'S', 'k', 'sg', 3, 3, 'Nests higher than almost any other songbird here.', when('forage', { food: 'seed' }, fd('grub', 1))),
  B('rock-ptarmigan', 'Rock Ptarmigan', 'Lagopus muta', 'phasianidae', 'M', 'k', 'sb', 3, 3, 'Turns white in winter, and even its feet grow feathers.', when('nest', {}, eg(1, 'any'))),
  B('shag', 'Shag', 'Gulosus aristotelis', 'phalacrocoracidae', 'M', 'k', 'ff', 3, 3, 'A glossy green sheen, and a short upright crest in spring.', when('forage', { food: 'fish' }, dr(1))),
];

