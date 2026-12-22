// Five historical settings. Positions in metres (north = -z), courses in degrees, speeds in knots.
// move: {anchor} | {course, speed} | {patrol:[[x,z],...], speed} | {station:[ahead, right], leader, speed}
export const BOATS = {
  type7: { model: 'type7', len: 67, beam: 6.2, surf: 17.5, sub: 7.6, crush: 230, bow: 4, stern: 1, reserve: 7, reload: 38, turn: 3.2, gunAmmo: 90, gunReload: 3.2, gunV: 700, gunDmg: 0.07 },
  gato: { model: 'gato', len: 95, beam: 8.3, surf: 20.5, sub: 9, crush: 150, bow: 6, stern: 4, reserve: 12, reload: 42, turn: 2.9, gunAmmo: 80, gunReload: 3.6, gunV: 760, gunDmg: 0.08 },
};
const G7E = { name: 'G7e', speed: 30, range: 5000, steam: false, dud: 0.04 };
const G7A = { name: 'G7a', speed: 40, range: 6000, steam: true, dud: 0.04 };
const MK14 = { name: 'Mark 14', speed: 46, range: 4100, steam: true, dud: 0.1 };

export const SCENARIOS = [
  {
    id: 'scapa', difficulty: 3, theme: { a: '#5fd6a2', b: '#0b1c26' }, boatType: 'type7', torpedo: G7E, coast: 'scapa', layer: 999,
    title: { tr: 'Kurdun Girdiği Liman', en: 'The Wolf in the Harbour' }, place: { tr: 'Scapa Flow, Orkney Adaları', en: 'Scapa Flow, Orkney' },
    date: { tr: '14 Ekim 1939, 00.55', en: '14 October 1939, 00:55' }, boat: { tr: 'U-47 · Tip VIIB', en: 'U-47 · Type VIIB' },
    briefing: { tr: 'Batık gemilerle kapatılmış Kirk Boğazı\'ndan su üstünde süzülüp Kraliyet Donanması\'nın ana üssüne girdin. Gökte kuzey ışıkları var ve su sığ, yani dalmak seni pek saklamaz. Kuzeybatıda demirli zırhlıyı bul, batır ve geldiğin boğazdan çık.',
      en: 'You have slipped on the surface through Kirk Sound, past the blockships, into the Royal Navy\'s main anchorage. The northern lights are burning and the water is shallow, so diving will not hide you for long. Find the battleship anchored to the north-west, sink her and leave the way you came.' },
    history: { tr: 'Günther Prien komutasındaki U-47, HMS Royal Oak\'u demirliyken torpilledi. Gemi 13 dakika içinde battı ve 835 denizci hayatını kaybetti. Batık bugün bir savaş mezarıdır. Doğu geçitleri sonradan Churchill Bariyerleri ile kapatıldı.',
      en: 'U-47 under Günther Prien torpedoed HMS Royal Oak at anchor. She sank within 13 minutes and 835 men died. The wreck is a protected war grave today, and the eastern channels were later closed by the Churchill Barriers.' },
    player: { x: 1900, z: 600, course: 300 }, vis: 1050, sonar: 0.55, /* shallow harbour full of echoes, crews not expecting anyone */ ships: [
      { id: 'oak', type: 'battleship_royaloak', name: 'HMS Royal Oak', x: -700, z: -1200, course: 20, move: { anchor: true }, objective: true },
      { id: 'peg', type: 'troopship', name: 'HMS Pegasus', x: -500, z: -2000, course: 35, move: { anchor: true } },
      { id: 'dd1', type: 'destroyer_rn', name: 'HMS Wessex', x: -1900, z: 500, course: 330, move: { anchor: true }, wake: 70 },
      { id: 'tr1', type: 'trawler_patrol', name: 'Drifter Daisy', x: 300, z: 500, course: 270, move: { patrol: [[300, 500], [-1500, -200], [-1600, 1100], [200, 1400]], speed: 6 } },
      { id: 'tr2', type: 'trawler_patrol', name: 'Trawler Northern Sky', x: 1300, z: -900, course: 180, move: { patrol: [[1300, -900], [1700, 100], [600, -200], [300, -1300]], speed: 6 } },
    ],
    objectives: [{ kind: 'sink', ids: ['oak'], count: 1, text: { tr: 'HMS Royal Oak\'u batır', en: 'Sink HMS Royal Oak' } }, { kind: 'exit', x: 4200, z: 800, r: 420, via: [2500, 800], text: { tr: 'Doğudaki Kirk Boğazı\'ndan kaç', en: 'Escape east through Kirk Sound' } }],
  },
  {
    id: 'convoy', difficulty: 4, theme: { a: '#9fb4bd', b: '#11191e' }, boatType: 'type7', torpedo: G7A, coast: null, layer: 85,
    title: { tr: 'Kurt Sürüsü', en: 'Wolfpack' }, place: { tr: 'Kuzey Atlantik, Rockall açıkları', en: 'North Atlantic, off Rockall' },
    date: { tr: '18 Ekim 1940, akşam', en: '18 October 1940, evening' }, boat: { tr: 'U-99 · Tip VIIB', en: 'U-99 · Type VIIB' },
    briefing: { tr: 'SC 7 konvoyu yedi deniz miliyle doğuya, Britanya\'ya gidiyor. Fırtına ve sis bankları seni gizler ama hedefini de gizler. Refakat gemileri az ve dağınık. Kolonların arasına sız, en az 15.000 ton batır ve iz bırakmadan uzaklaş.',
      en: 'Convoy SC 7 is crawling east towards Britain at seven knots. Gale and fog banks hide you, and your targets as well. The escorts are few and scattered. Slip between the columns, sink at least 15,000 tons and vanish.' },
    history: { tr: 'SC 7, Atlantik Savaşı\'nın en ağır kayıplı konvoylarından biri oldu: 35 gemiden 20\'si battı. Otto Kretschmer\'in U-99\'u su üstünden konvoyun içine girerek saldırdı. Bu kayıplar, refakat gruplarının birlikte eğitilmesini hızlandırdı.',
      en: 'SC 7 was one of the hardest-hit convoys of the Battle of the Atlantic: 20 of its 35 ships were lost. Otto Kretschmer\'s U-99 attacked on the surface from inside the convoy. The losses hastened the creation of permanently trained escort groups.' },
    player: { x: 2500, z: 1900, course: 320 }, vis: 1900, ships: [
      { id: 'm1', type: 'freighter_large', name: 'SS Empire Brigade', x: 600, z: -700, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 1 },
      { id: 'm2', type: 'tanker', name: 'MV Languedoc', x: 600, z: 0, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 1 },
      { id: 'm3', type: 'freighter_tramp', name: 'SS Beatus', x: 600, z: 700, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 2 },
      { id: 'm4', type: 'freighter_tramp', name: 'SS Fiscus', x: -100, z: -760, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 3 },
      { id: 'm5', type: 'ore_carrier', name: 'SS Creekirk', x: -100, z: -60, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 1 },
      { id: 'm6', type: 'freighter_large', name: 'SS Assyrian', x: -100, z: 640, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 4 },
      { id: 'm7', type: 'freighter_tramp', name: 'SS Niritos', x: -800, z: -820, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 5 },
      { id: 'm8', type: 'freighter_large', name: 'SS Sedgepool', x: -800, z: -120, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 6 },
      { id: 'm9', type: 'freighter_tramp', name: 'SS Snefjeld', x: -800, z: 580, course: 95, move: { course: 95, speed: 7 }, objective: true, variant: 7 },
      { id: 'e1', type: 'corvette_flower', name: 'HMS Bluebell', x: 1700, z: 100, course: 95, move: { station: [1700, 0], leader: 'm5', weave: 500 } },
      { id: 'e2', type: 'corvette_flower', name: 'HMS Heartsease', x: 0, z: 1700, course: 95, move: { station: [100, 1650], leader: 'm5', weave: 600 } },
      { id: 'e3', type: 'destroyer_rn', name: 'HMS Leith', x: -300, z: -1900, course: 95, move: { station: [-200, -1800], leader: 'm5', weave: 600 } },
    ],
    objectives: [{ kind: 'tonnage', tons: 15000, text: { tr: 'En az 15.000 ton batır', en: 'Sink at least 15,000 tons' } }, { kind: 'evade', text: { tr: 'Refakatçileri atlat', en: 'Shake off the escorts' } }],
  },
  {
    id: 'drumbeat', difficulty: 2, theme: { a: '#f0b45e', b: '#141019' }, boatType: 'type7', torpedo: G7E, coast: 'newyork', layer: 999,
    title: { tr: 'Davul Vuruşu', en: 'Drumbeat' }, place: { tr: 'New York limanı açıkları', en: 'The approaches to New York' },
    date: { tr: '15 Ocak 1942, 03.10', en: '15 January 1942, 03:10' }, boat: { tr: 'U-123 · Tip IX (oyunda Tip VII)', en: 'U-123 · Type IX (Type VII in game)' },
    briefing: { tr: 'Amerika savaşa gireli beş hafta oldu ama kıyıda karartma yok. Şehrin ışıkları, önünden geçen gemileri siluet gibi gösteriyor. İki tankeri batır. Su sığ, devriyeler seni bulursa saklanacak derinlik yok.',
      en: 'America has been at war for five weeks, yet the coast is not blacked out. The glow of the city turns every passing ship into a silhouette. Sink two tankers. The water is shallow: if the patrols find you, there is no deep to hide in.' },
    history: { tr: 'Reinhard Hardegen\'in U-123\'ü, Norness ve Coimbra tankerlerini Long Island açıklarında batırdı. ABD kıyılarında karartma ve konvoy düzeni aylar sonra kuruldu. Bu gecikme yüzlerce gemiye ve binlerce cana mal oldu.',
      en: 'Reinhard Hardegen\'s U-123 sank the tankers Norness and Coimbra off Long Island. Coastal blackouts and convoys took months to arrive, a delay that cost hundreds of ships and thousands of lives.' },
    player: { x: 500, z: 1500, course: 335 }, vis: 1000, ships: [
      { id: 't1', type: 'tanker', name: 'MV Norness', x: -2300, z: -500, course: 84, move: { course: 84, speed: 9 }, objective: true, lit: true, variant: 2 },
      { id: 't2', type: 'tanker', name: 'SS Coimbra', x: 3600, z: -900, course: 268, move: { course: 268, speed: 8 }, objective: true, lit: true, variant: 3 },
      { id: 't3', type: 'tanker', name: 'SS Rio Bravo', x: -5000, z: -200, course: 86, move: { course: 86, speed: 10 }, objective: true, lit: true, variant: 4 },
      { id: 'f1', type: 'freighter_large', name: 'SS San José', x: 1300, z: -1700, course: 265, move: { course: 265, speed: 7 }, lit: true, variant: 2 },
      { id: 'ls', type: 'lightship', name: 'Ambrose Lightship', x: 1900, z: 300, course: 40, move: { anchor: true }, lit: true, neutral: true },
      { id: 'dd', type: 'destroyer_us', name: 'USS Dickerson', x: -1500, z: -2200, course: 90, move: { patrol: [[-1500, -2200], [2500, -2100], [3200, -300], [-1000, -1500]], speed: 13 } },
      { id: 'pc', type: 'trawler_patrol', name: 'USCGC Larch', x: 2600, z: 1300, course: 270, move: { patrol: [[2600, 1300], [-500, 200], [-1800, 1200], [900, 2300]], speed: 9 } },
    ],
    objectives: [{ kind: 'sink', ids: ['t1', 't2', 't3'], count: 2, text: { tr: 'İki tanker batır', en: 'Sink two tankers' } }, { kind: 'evade', text: { tr: 'Devriyeleri atlat', en: 'Shake off the patrols' } }],
  },
  {
    id: 'wewak', difficulty: 4, theme: { a: '#ffb469', b: '#1d1a17' }, boatType: 'gato', torpedo: MK14, coast: 'wewak', layer: 999,
    title: { tr: 'Haritada Olmayan Liman', en: 'The Harbour Not on the Chart' }, place: { tr: 'Wewak demir yeri, Yeni Gine', en: 'Wewak anchorage, New Guinea' },
    date: { tr: '24 Ocak 1943, şafak', en: '24 January 1943, dawn' }, boat: { tr: 'USS Wahoo · Gato sınıfı', en: 'USS Wahoo · Gato class' },
    briefing: { tr: 'Emrin yalnızca "keşif yap" diyor. Kuzey kanalından içeri gir. Demirli muhribi ve bir nakliye gemisini batır, sonra kuzeyden açık denize dön. Muhrip üstüne gelirse, tam pruvadan atış yapmak tek şansın olabilir.',
      en: 'Your orders say only "reconnoitre". Enter by the north channel, sink the anchored destroyer and one transport, then return to open sea by the north. If the destroyer charges, a shot straight down the throat may be your only chance.' },
    history: { tr: 'Binbaşı Dudley "Mush" Morton, Wahoo\'yu okul atlasından büyütülmüş bir haritayla Wewak\'a soktu. Üstüne gelen Harusame muhribini pruvadan torpilledi. Muhrip ağır hasarla karaya oturtuldu ve sonradan onarıldı. Bu bölümdeki nakliye gemileri kurgudur.',
      en: 'Lt Cdr Dudley "Mush" Morton took Wahoo into Wewak with a chart enlarged from a school atlas and hit the charging destroyer Harusame with a bow shot. She was beached badly damaged and later repaired. The transports in this mission are fictional.' },
    player: { x: 60, z: -2700, course: 178 }, vis: 2600, ships: [
      { id: 'har', type: 'destroyer_ijn', name: 'Harusame', x: 600, z: 1200, course: 60, move: { anchor: true }, objective: true, wake: 45 },
      { id: 'tk1', type: 'freighter_large', model: 'freighter_maru', name: 'Toyo Maru', x: -900, z: 1300, course: 100, move: { anchor: true }, objective: true, variant: 8, wake: 60 },
      { id: 'tk2', type: 'troopship', name: 'Fukuei Maru', x: 1700, z: 500, course: 330, move: { anchor: true }, objective: true, variant: 1, wake: 60 },
      { id: 'ch1', type: 'trawler_patrol', name: 'Ch-17', x: -900, z: -300, course: 90, move: { patrol: [[-900, -300], [900, -500], [1300, 400], [-1200, 600]], speed: 8 } },
      { id: 'ch2', type: 'trawler_patrol', name: 'Ch-21', x: 1500, z: 1000, course: 270, move: { patrol: [[1500, 1000], [0, 500], [-1700, 700], [-300, 1500]], speed: 7 } },
    ],
    objectives: [{ kind: 'sink', ids: ['har'], count: 1, text: { tr: 'Harusame muhribini batır', en: 'Sink the destroyer Harusame' } }, { kind: 'sink', ids: ['tk1', 'tk2'], count: 1, text: { tr: 'Bir nakliye gemisi batır', en: 'Sink one transport' } }, { kind: 'exit', x: 0, z: -4300, r: 650, text: { tr: 'Kuzey kanalından açık denize çık', en: 'Reach open sea by the north channel' } }],
  },
  {
    id: 'philippine', difficulty: 5, theme: { a: '#7ec8ee', b: '#0c2233' }, boatType: 'gato', torpedo: MK14, coast: null, layer: 95,
    title: { tr: 'Büyük Anka', en: 'Great Phoenix' }, place: { tr: 'Filipin Denizi', en: 'Philippine Sea' },
    date: { tr: '19 Haziran 1944, 08.05', en: '19 June 1944, 08:05' }, boat: { tr: 'USS Albacore · Gato sınıfı', en: 'USS Albacore · Gato class' },
    briefing: { tr: 'Japon filosunun yeni sancak gemisi Taihō kuzeyden sana doğru geliyor. Yolunun yakınındasın. Deniz pırıl pırıl, gözcüler dikkatli ve torpidonun izi görünür. Periskopu kısa kaldır, muhrip perdesinin altından geç. Büyük olasılıkla tek salvo şansın olacak.',
      en: 'Taihō, the new flagship of the Japanese fleet, is coming down from the north and you lie close to her track. The sea is brilliant, the lookouts are sharp and your torpedoes leave a wake. Keep the periscope looks short and get under the destroyer screen. You will probably get one salvo.' },
    history: { tr: 'Albacore\'un attığı altı torpidodan biri Taihō\'yu vurdu. Teğmen Sakio Komatsu, başka bir torpidoyu durdurmak için uçağıyla üstüne daldı ve öldü. Saatler sonra gemide biriken yakıt buharı patladı. Taihō, mürettebatının çoğuyla birlikte battı.',
      en: 'One of Albacore\'s six torpedoes hit Taihō. Warrant Officer Sakio Komatsu dived his aircraft onto another to stop it and was killed. Hours later, fuel vapour that had spread through the ship exploded and Taihō sank with most of her crew.' },
    player: { x: -300, z: 900, course: 345 }, vis: 4200, sonar: 0.6, ships: [
      { id: 'cv', type: 'carrier_taiho', name: 'Taihō', x: 0, z: -4000, course: 200, move: { course: 200, speed: 17 }, objective: true },
      { id: 'ca', type: 'cruiser_ijn', name: 'Haguro', x: 0, z: -5000, course: 200, move: { station: [-1100, 250], leader: 'cv', weave: 0 } },
      { id: 'd1', type: 'destroyer_ijn', name: 'Isokaze', x: 0, z: -2500, course: 200, move: { station: [1400, -600], leader: 'cv', weave: 260 } },
      { id: 'd2', type: 'destroyer_ijn', name: 'Urakaze', x: -900, z: -2700, course: 200, move: { station: [1300, 750], leader: 'cv', weave: 260 } },
      { id: 'd3', type: 'destroyer_ijn', name: 'Tanikaze', x: 1300, z: -4400, course: 200, move: { station: [-100, -1200], leader: 'cv', weave: 300 } },
    ],
    objectives: [{ kind: 'sink', ids: ['cv'], count: 1, text: { tr: 'Taihō uçak gemisini batır', en: 'Sink the carrier Taihō' } }, { kind: 'evade', text: { tr: 'Muhripleri atlat', en: 'Shake off the destroyers' } }],
  },
];

// kind, hp in torpedo hits, tons, max speed kn, guns: number of barrels that can bear on a surfaced boat, asw: depth charges carried
export const SHIP_STATS = {
  carrier_taiho: { kind: 'carrier', len: 260, beam: 28, draft: 9.6, h: 26, hp: 2.6, tons: 29300, max: 28, guns: 4, asw: 0, turn: 1.3 },
  battleship_royaloak: { kind: 'capital', len: 189, beam: 31, draft: 9, h: 24, hp: 2.7, tons: 29150, max: 18, guns: 4, asw: 0, turn: 1.2 },
  cruiser_ijn: { kind: 'capital', len: 204, beam: 20, draft: 6.3, h: 24, hp: 1.9, tons: 13300, max: 30, guns: 4, asw: 0, turn: 1.8 },
  destroyer_ijn: { kind: 'escort', len: 118, beam: 10, draft: 3.6, h: 13, hp: 0.95, tons: 1700, max: 28, guns: 3, asw: 36, turn: 3.4 },
  destroyer_rn: { kind: 'escort', len: 95, beam: 9, draft: 3.4, h: 12, hp: 0.95, tons: 1190, max: 25, guns: 2, asw: 50, turn: 3.4 },
  destroyer_us: { kind: 'escort', len: 115, beam: 12, draft: 3.4, h: 12, hp: 0.95, tons: 1200, max: 26, guns: 2, asw: 40, turn: 3.2 },
  corvette_flower: { kind: 'escort', len: 62, beam: 10, draft: 3.5, h: 11, hp: 0.85, tons: 925, max: 16, guns: 1, asw: 45, turn: 4.2 },
  trawler_patrol: { kind: 'escort', len: 45, beam: 7.5, draft: 3, h: 9, hp: 0.5, tons: 450, max: 12, guns: 1, asw: 14, turn: 4 },
  freighter_tramp: { kind: 'merchant', len: 125, beam: 16, draft: 7, h: 13, hp: 1.1, tons: 4900, max: 10, guns: 0, asw: 0, turn: 1.4 },
  freighter_large: { kind: 'merchant', len: 135, beam: 17.3, draft: 8, h: 14, hp: 1.35, tons: 7100, max: 11, guns: 1, asw: 0, turn: 1.3 },
  tanker: { kind: 'tanker', len: 150, beam: 20, draft: 8.8, h: 13, hp: 1.6, tons: 9600, max: 13, guns: 1, asw: 0, turn: 1.1 },
  troopship: { kind: 'merchant', len: 170, beam: 21, draft: 8, h: 20, hp: 1.7, tons: 14300, max: 16, guns: 1, asw: 0, turn: 1.3 },
  ore_carrier: { kind: 'merchant', len: 120, beam: 16, draft: 7.2, h: 11, hp: 0.95, tons: 3900, max: 9, guns: 0, asw: 0, turn: 1.3 },
  lightship: { kind: 'merchant', len: 41, beam: 9, draft: 3.8, h: 12, hp: 0.6, tons: 680, max: 0, guns: 0, asw: 0, turn: 1 },
};

export const DIFFICULTY = {
  easy: { detect: 0.55, dmg: 0.5, acc: 0.6, dud: 0, autoLead: true, minQuality: 0.6, aim: 26 },
  normal: { detect: 0.85, dmg: 0.8, acc: 0.85, dud: 1, autoLead: true, minQuality: 0.3, aim: 17 },
  hard: { detect: 1.2, dmg: 1.1, acc: 1.1, dud: 2, autoLead: false, minQuality: 0, aim: 11 },
};
