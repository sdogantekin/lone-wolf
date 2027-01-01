// Turkish / English strings. t(key), tx({tr,en}), getLang(), setLang(l), onLang(fn) -> off
const S = {
  // [tr, en]
  sonar: ['Harekât kadranı', 'Plot'], km: ['km', 'km'],
  N: ['K', 'N'], E: ['D', 'E'], S: ['G', 'S'], W: ['B', 'W'],
  attitude: ['Geminin duruşu', 'Boat attitude'], heading: ['Pruva', 'Heading'], rudder: ['Dümen', 'Rudder'],
  mid: ['ortada', 'amidships'], stbd: ['sancak', 'starboard'], port: ['iskele', 'port'],
  stbdS: ['sancak', 'stbd'], portS: ['iskele', 'port'],
  trim: ['Meyil', 'Trim'], surface: ['Satıh', 'Surface'], scopeDepth: ['Periskop der.', 'Periscope'], crush: ['Ezilme der.', 'Crush'], seabed: ['Dip', 'Seabed'],
  underKeel: ['omurga altı', 'under keel'],
  target: ['Hedef', 'Target'], noTarget: ['Hedef seçili değil', 'No target selected'], noTargetHint: ['Tab ile ya da kadrandan seç', 'Press Tab or click the plot'],
  aob: ['Pruva açısı', 'Angle on bow'], range: ['Mesafe', 'Range'], speed: ['Sürat', 'Speed'], course: ['Rota', 'Course'], bearing: ['Kerteriz', 'Bearing'],
  approaching: ['Üstümüze geliyor', 'Bows on to us'], opening: ['Bizden uzaklaşıyor', 'Going away'], seesStbd: ['Sancak bordası bize dönük', 'Showing starboard side'], seesPort: ['İskele bordası bize dönük', 'Showing port side'],
  aspectUnknown: ['Duruşu henüz belirsiz', 'Aspect not yet known'],
  escort: ['Refakat gemisi', 'Escort'], merchant: ['Yük gemisi', 'Merchant'], tanker: ['Tanker', 'Tanker'], carrier: ['Uçak gemisi', 'Carrier'], capital: ['Savaş gemisi', 'Capital ship'], unknown: ['Belirsiz temas', 'Unknown contact'],
  depth: ['Derinlik', 'Depth'], metres: ['metre', 'metres'], ordered: ['Emir', 'Ordered'], telegraph: ['Makine telgrafı', 'Engine telegraph'],
  'tg-2': ['TAM|TORNİSTAN', 'FULL|ASTERN'], 'tg-1': ['AĞIR|TORNİSTAN', 'SLOW|ASTERN'], tg0: ['STOP', 'STOP'], tg1: ['PEK|AĞIR', 'DEAD|SLOW'], tg2: ['AĞIR', 'SLOW'], tg3: ['YARIM', 'HALF'], tg4: ['TAM YOL', 'FULL'],
  ahead: ['ileri', 'ahead'], astern: ['tornistan', 'astern'],
  battery: ['Akü', 'Battery'], oxygen: ['Oksijen', 'Oxygen'], hull: ['Tekne', 'Hull'], noise: ['Gürültü', 'Noise'], knots: ['knot', 'knots'],
  silent: ['Sessiz seyir', 'Silent running'], ping: ['Aktif sonar', 'Active ping'],
  tubes: ['Torpido kovanları', 'Torpedo tubes'], bow: ['Baş', 'Bow'], stern: ['Kıç', 'Stern'], reserve: ['Yedek', 'Reserve'],
  deckGun: ['Güverte topu', 'Deck gun'], shells: ['mermi', 'shells'], loaded: ['Dolu', 'Loaded'], reloading: ['Dolduruluyor', 'Loading'],
  detection: ['Tespit edilme', 'Detection'], al0: ['Düşman habersiz', 'Enemy unaware'], al1: ['Şüphelendiler', 'Suspicious'], al2: ['Seni arıyorlar', 'Hunting you'], al3: ['Saldırı altındasın', 'Under attack'],
  objectives: ['Emirler', 'Orders'], patrolTime: ['Harekât süresi', 'Patrol time'], timeScale: ['Zaman', 'Time'],
  vBridge: ['Köprüüstü', 'Bridge'], vScope: ['Periskop', 'Periscope'], vBino: ['Dürbün', 'Binoculars'], vGun: ['Top', 'Gun'], help: ['Yardım', 'Help'], pause: ['Durdur', 'Pause'],
  deepNote: ['Periskop derinliğinin altındayız. Yalnızca dinleme var.', 'Below periscope depth. Listening only.'],
  solNone: ['Çözüm yok', 'No solution'], solWork: ['Çözüm oluşuyor', 'Solution building'], solReady: ['Atışa hazır', 'Ready to fire'], eta: ['Varış', 'Run'], lead: ['Nişan', 'Aim'],
  dialHint: ['Tıkla ya da sürükle: yeni rota. Gemiye tıkla: hedef seç. Tekerlek: ölçek.', 'Click or drag: new heading. Click a ship: select it. Wheel: scale.'], depthHint: ['Tıkla: derinlik emri', 'Click: order depth'], tgHint: ['Tıkla: makine emri', 'Click: engine order'],
  fire: ['Ateş', 'Fire'],
  // menu
  tagline: ['Beş harekât. Tek denizaltı. Duyulmadan yaklaş.', 'Five patrols. One submarine. Get close, unheard.'],
  patrols: ['Harekât emirleri', 'Patrol orders'], hazard: ['Zorluk', 'Hazard'],
  settings: ['Ayarlar', 'Settings'], credits: ['Emeği geçenler', 'Credits'], language: ['Dil', 'Language'], volume: ['Ses', 'Volume'], mute: ['Sesi kapat', 'Mute'], quality: ['Görüntü', 'Graphics'], low: ['Düşük', 'Low'], medium: ['Orta', 'Medium'], high: ['Yüksek', 'High'],
  difficulty: ['Zorluk', 'Difficulty'], easy: ['Kolay', 'Easy'], normal: ['Normal', 'Normal'], hard: ['Zor', 'Hard'],
  easyD: ['Refakatçiler geç fark eder, hasar azdır.', 'Escorts are slow to notice and damage is light.'], normalD: ['Dengeli. Gürültüne ve periskopuna dikkat et.', 'Balanced. Mind your noise and your periscope.'], hardD: ['Refakatçiler keskin, derinlik bombaları isabetli.', 'Sharp escorts and accurate depth charges.'],
  start: ['Denize açıl', 'Put to sea'], back: ['Geri', 'Back'], close: ['Kapat', 'Close'],
  date: ['Tarih', 'Date'], place: ['Mevki', 'Position'], boat: ['Denizaltı', 'Boat'], situation: ['Durum', 'Situation'], orders: ['Emirler', 'Orders'], history: ['Gerçekte ne oldu', 'What really happened'], diary: ['Harp ceridesi', 'War diary'],
  paused: ['Harekât durduruldu', 'Patrol paused'], resume: ['Devam et', 'Resume'], restart: ['Baştan başla', 'Restart patrol'], quit: ['Ana menüye dön', 'Return to title'],
  won: ['Görev tamamlandı', 'Mission accomplished'], lost: ['Görev başarısız', 'Mission failed'], report: ['Harekât raporu', 'Patrol report'], rank: ['Değerlendirme', 'Assessment'],
  rTime: ['Süre', 'Duration'], rTon: ['Batırılan tonaj', 'Tonnage sunk'], rSunk: ['Batırılan gemiler', 'Ships sunk'], rTorp: ['Torpido isabeti', 'Torpedo hits'], rGun: ['Top isabeti', 'Gun hits'], rHull: ['Tekne durumu', 'Hull condition'], rDet: ['Tespit edildi mi', 'Detected'], yes: ['Evet', 'Yes'], no: ['Hayır', 'No'], none: ['Yok', 'None'], grt: ['GRT', 'GRT'],
  again: ['Yeniden dene', 'Try again'],
  helpTitle: ['Kumandalar', 'Controls'], helpHelm: ['Seyir', 'Helm'], helpDepth: ['Derinlik', 'Depth'], helpView: ['Görüş', 'Lookout'], helpArms: ['Silah', 'Weapons'], helpGen: ['Genel', 'General'], legend: ['Kadrandaki gemiler', 'Ships on the plot'],
  hCrash: ['acil dalış', 'crash dive'], hDeeper: ['derine kaç', 'go deep'], hSilent: ['sessiz seyir', 'run silent'], hEvade: ['rotanı değiştir', 'change course'], hAir: ['satha çık', 'surface'], hRise: ['yüksel', 'come up'],
  hTarget: ['hedef seç', 'pick a target'], hFollow: ['hedefi takip et', 'follow the target'], hElev: ['yukarı aşağı: menzil', 'up and down: range'], hFire: ['ateş', 'fire'], hLead: ['nişan işaretine sürükle', 'drag to the aim mark'], hTurn: ['hedefe dön', 'turn to the target'], hFaster: ['hızlan', 'speed up'], hQuiet: ['yavaşla, sessizleş', 'slow down, be quiet'], hDive: ['periskop derinliği', 'periscope depth'], hView: ['görünüm', 'view'], hWatch: ['torpidoyu izle', 'watch the torpedo'], hTime: ['zamanı hızlandır', 'speed up time'],
  training: ['Eğitim', 'Training'], startHere: ['Buradan başla', 'Start here'],
  following: ['takipte', 'following'], helpBasic: ['Bunlar yeter', 'All you need'], helpMore: ['Kısayollar', 'Shortcuts'], sensitivity: ['Fare hızı', 'Mouse speed'], invertY: ['Dikey fare', 'Vertical mouse'], invOff: ['Normal', 'Normal'], invOn: ['Ters', 'Inverted'], hintsSet: ['İpuçları', 'Key hints'], on: ['Açık', 'On'], off: ['Kapalı', 'Off'],
  kWatch: ['Torpidoyu izle / geri dön', 'Watch the torpedo / come back'], camBack: ['Geri dön', 'Go back'], camRun: ['Torpido yolda', 'Torpedo running'], camhit: ['İsabet!', 'Hit!'], camdud: ['Patlamadı', 'Dud'], camland: ['Kıyıya çarptı', 'Ran ashore'], camspent: ['Iskaladı', 'Missed'], vTorp: ['Torpido', 'Torpedo'],
  kRudder: ['Dümen: iskele / sancak', 'Rudder: port / starboard'], kTele: ['Makine telgrafı: artır / azalt', 'Engine telegraph: up / down'], kSteer: ['Pruvayı baktığın yöne çevir', 'Steer toward look bearing'], kDepth: ['Yüksel / dal (önce periskop derinliği)', 'Rise / dive (periscope depth first)'], kSurf: ['Satha çık', 'Surface'], kScope: ['Periskop derinliği', 'Periscope depth'], kCrash: ['Acil dalış', 'Crash dive'],
  kViews: ['Doğrudan: köprüüstü ya da periskop, dürbün, top', 'Direct: bridge or periscope, binoculars, gun'], kV: ['Köprüüstü, dürbün, güverte topu', 'Bridge, binoculars, deck gun'], kLook: ['Sürükle: etrafa bak', 'Drag: look around'], kZoom: ['Yakınlaştır', 'Zoom'], kFire: ['Ateş: torpido ya da top', 'Fire: torpedo or gun'], kTarget: ['Hedefi seç ve takip et. Tekrar: sıradaki', 'Pick and follow a target. Again: the next one'], kPing: ['Aktif sonar (yerini belli eder)', 'Active ping (gives you away)'], kSilent: ['Sessiz seyir', 'Silent running'], kGun: ['Güverte topuna geç', 'Man the deck gun'], kTime: ['Zamanı hızlandır / yavaşlat', 'Faster / slower time'], kHelp: ['Bu sayfa', 'This page'], kPause: ['Duraklat', 'Pause'], kMute: ['Sesi aç / kapat', 'Mute'],
  mouse: ['Fare', 'Mouse'], wheel: ['Tekerlek', 'Wheel'], space: ['Boşluk', 'Space'],
  tip: ['Sol alttaki kadrana tıklayınca gemi o yöne döner. Kadrandaki bir gemiye tıklayınca hedef olur.', 'Click the plot at bottom left to turn the boat that way. Click a ship on it to make it your target.'],
  footer: ['Claude Opus 5.6 ile yapıldı', 'Made with Claude Opus 5.6'], footer2: ['Ticari olmayan bir hobi oyunu', 'A non-commercial hobby game'], fontsNone: ['Harici gölgelendirici kullanılmadı.', 'No external shaders were used.'], shaderCredits: ['Gölgelendirici kaynakları', 'Shader sources'], creditsNote: ['Bütün modeller, dokular ve sesler kodla üretildi.', 'Every model, texture and sound is generated in code.'],
};
const KEY = 'lonewolf.lang', subs = new Set();
let lang = 'en';
try { lang = localStorage.getItem(KEY) || ((navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en'); } catch { lang = (globalThis.navigator?.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en'; }
if (lang !== 'tr') lang = 'en';
export const getLang = () => lang;
export function setLang(l) {
  l = l === 'tr' ? 'tr' : 'en'; if (l === lang) return;
  lang = l; try { localStorage.setItem(KEY, l); } catch { /* private mode */ }
  for (const f of subs) f(l);
}
export const onLang = fn => (subs.add(fn), () => subs.delete(fn));
export const t = k => { const e = S[k]; return e ? e[lang === 'tr' ? 0 : 1] : k; };
export const tx = v => (v == null ? '' : typeof v === 'object' ? (v[lang] ?? v.en ?? v.tr ?? '') : String(v));
export const up = s => String(s).toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US');
export const num = (v, d = 0) => { const s = v.toFixed(d); return lang === 'tr' ? s.replace('.', ',') : s; };
export const thousands = v => Math.round(v).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-GB');
export const pct = v => { const n = Math.round(v * 100); return lang === 'tr' ? '%' + n : n + '%'; };
