// Kuwait area detection from free-text shipping addresses.
// Each area has a governorate and a list of aliases / common misspellings
// used by customers when typing their address.

export type Governorate =
  | 'Capital'
  | 'Hawalli'
  | 'Farwaniya'
  | 'Ahmadi'
  | 'Jahra'
  | 'Mubarak Al-Kabeer';

export interface AreaDef {
  name: string;
  governorate: Governorate;
  aliases: string[];
}

// Aliases must be lowercase, spaces normalised. Include Arabic + misspellings.
export const KUWAIT_AREAS: AreaDef[] = [
  // Capital
  { name: 'Kuwait City', governorate: 'Capital', aliases: ['kuwait city', 'city center', 'مدينة الكويت'] },
  { name: 'Sharq', governorate: 'Capital', aliases: ['sharq', 'shark', 'شرق'] },
  { name: 'Dasma', governorate: 'Capital', aliases: ['dasma', 'dassma', 'الدسمة'] },
  { name: 'Daiya', governorate: 'Capital', aliases: ['daiya', 'daiyah', 'الدعية'] },
  { name: 'Shamiya', governorate: 'Capital', aliases: ['shamiya', 'shamiyah', 'الشامية'] },
  { name: 'Qadsiya', governorate: 'Capital', aliases: ['qadsiya', 'qadesiya', 'qadisiya', 'kadsiya', 'القادسية'] },
  { name: 'Adailiya', governorate: 'Capital', aliases: ['adailiya', 'adeliya', 'adiliya', 'العديلية'] },
  { name: 'Khaldiya', governorate: 'Capital', aliases: ['khaldiya', 'khaldiyah', 'الخالدية'] },
  { name: 'Rawda', governorate: 'Capital', aliases: ['rawda', 'rawdah', 'roda', 'الروضة'] },
  { name: 'Surra', governorate: 'Capital', aliases: ['surra', 'sura', 'al surra', 'السرة'] },
  { name: 'Yarmouk', governorate: 'Capital', aliases: ['yarmouk', 'yarmuk', 'اليرموك'] },
  { name: 'Shuwaikh', governorate: 'Capital', aliases: ['shuwaikh', 'shuwiakh', 'shwaikh', 'الشويخ'] },
  { name: 'Qortuba', governorate: 'Capital', aliases: ['qortuba', 'qortoba', 'qurtuba', 'kortoba', 'قرطبة'] },
  { name: 'Abdullah Al-Salem', governorate: 'Capital', aliases: ['abdullah al salem', 'abdullah alsalem', 'عبدالله السالم'] },
  { name: 'Faiha', governorate: 'Capital', aliases: ['faiha', 'faihaa', 'الفيحاء'] },
  { name: 'Kaifan', governorate: 'Capital', aliases: ['kaifan', 'kifan', 'كيفان'] },
  { name: 'Mansouriya', governorate: 'Capital', aliases: ['mansouriya', 'mansoriya', 'المنصورية'] },
  { name: 'Nuzha', governorate: 'Capital', aliases: ['nuzha', 'nozha', 'النزهة'] },
  { name: 'Bneid Al-Qar', governorate: 'Capital', aliases: ['bneid al qar', 'bneid alqar', 'bnaid al gar', 'بنيد القار'] },
  { name: 'Salmiya (Capital side)', governorate: 'Capital', aliases: [] },
  { name: 'Doha', governorate: 'Capital', aliases: ['doha kuwait', 'al doha', 'الدوحة'] },
  { name: 'Sulaibikhat', governorate: 'Capital', aliases: ['sulaibikhat', 'slaibikhat', 'صليبخات'] },
  { name: 'Jaber Al-Ahmad', governorate: 'Capital', aliases: ['jaber al ahmad', 'jabar al ahmad', 'جابر الأحمد'] },
  { name: 'Granada', governorate: 'Capital', aliases: ['granada', 'gharnata', 'غرناطة'] },
  { name: 'Shuhada', governorate: 'Capital', aliases: ['shuhada', 'shohada', 'الشهداء'] },

  // Hawalli
  { name: 'Salmiya', governorate: 'Hawalli', aliases: ['salmiya', 'salmiyah', 'salmia', 'السالمية'] },
  { name: 'Hawally', governorate: 'Hawalli', aliases: ['hawally', 'hawalli', 'hawaly', 'حولي'] },
  { name: 'Maidan Hawally', governorate: 'Hawalli', aliases: ['maidan hawally', 'midan hawally', 'maidian hawally', 'midan hawalli', 'ميدان حولي'] },
  { name: 'Jabriya', governorate: 'Hawalli', aliases: ['jabriya', 'jabriyah', 'jabria', 'الجابرية'] },
  { name: 'Salwa', governorate: 'Hawalli', aliases: ['salwa', 'سلوى'] },
  { name: 'Rumaithiya', governorate: 'Hawalli', aliases: ['rumaithiya', 'rumathiya', 'romaithiya', 'الرميثية'] },
  { name: 'Bayan', governorate: 'Hawalli', aliases: ['bayan', 'bayaan', 'بيان'] },
  { name: 'Mishref', governorate: 'Hawalli', aliases: ['mishref', 'meshref', 'مشرف'] },
  { name: 'Shaab', governorate: 'Hawalli', aliases: ['shaab', 'shab', 'الشعب'] },
  { name: 'Zahra', governorate: 'Hawalli', aliases: ['zahra', 'zahraa', 'الزهراء'] },
  { name: 'Siddeeq', governorate: 'Hawalli', aliases: ['siddeeq', 'siddiq', 'الصديق'] },
  { name: 'Salam', governorate: 'Hawalli', aliases: ['al salam', 'السلام'] },
  { name: 'Hitteen', governorate: 'Hawalli', aliases: ['hitteen', 'hateen', 'حطين'] },
  { name: 'Shuhada (Hawalli)', governorate: 'Hawalli', aliases: [] },

  // Farwaniya
  { name: 'Farwaniya', governorate: 'Farwaniya', aliases: ['farwaniya', 'farwania', 'farvaniya', 'farwaniyah', 'الفروانية'] },
  { name: 'Khaitan', governorate: 'Farwaniya', aliases: ['khaitan', 'khitan', 'خيطان'] },
  { name: 'Jleeb Al-Shuyoukh', governorate: 'Farwaniya', aliases: ['jleeb', 'jaleeb', 'jleeb al shuyoukh', 'jaleeb al shuyoukh', 'abbasiya', 'جليب الشيوخ'] },
  { name: 'Rigai', governorate: 'Farwaniya', aliases: ['rigai', 'riggai', 'الرقعي'] },
  { name: 'Andalous', governorate: 'Farwaniya', aliases: ['andalous', 'andalus', 'الأندلس'] },
  { name: 'Ardiya', governorate: 'Farwaniya', aliases: ['ardiya', 'ardhiya', 'العارضية'] },
  { name: 'Firdous', governorate: 'Farwaniya', aliases: ['firdous', 'ferdous', 'الفردوس'] },
  { name: 'Omariya', governorate: 'Farwaniya', aliases: ['omariya', 'umariya', 'العمرية'] },
  { name: 'Rabiya', governorate: 'Farwaniya', aliases: ['rabiya', 'rabia', 'الرابية'] },
  { name: 'Ishbiliya', governorate: 'Farwaniya', aliases: ['ishbiliya', 'eshbiliya', 'اشبيلية'] },
  { name: 'Abdullah Al-Mubarak', governorate: 'Farwaniya', aliases: ['abdullah al mubarak', 'عبدالله المبارك'] },
  { name: 'Sabah Al-Nasser', governorate: 'Farwaniya', aliases: ['sabah al nasser', 'sabah alnasser', 'صباح الناصر'] },
  { name: 'Airport Area', governorate: 'Farwaniya', aliases: ['airport', 'المطار'] },

  // Ahmadi
  { name: 'Fahaheel', governorate: 'Ahmadi', aliases: ['fahaheel', 'fahahil', 'الفحيحيل'] },
  { name: 'Mangaf', governorate: 'Ahmadi', aliases: ['mangaf', 'mangf', 'المنقف'] },
  { name: 'Abu Halifa', governorate: 'Ahmadi', aliases: ['abu halifa', 'abuhalifa', 'أبو حليفة'] },
  { name: 'Mahboula', governorate: 'Ahmadi', aliases: ['mahboula', 'mahbula', 'mahabulla', 'المهبولة'] },
  { name: 'Ahmadi', governorate: 'Ahmadi', aliases: ['ahmadi', 'al ahmadi', 'الأحمدي'] },
  { name: 'Riqqa', governorate: 'Ahmadi', aliases: ['riqqa', 'rekka', 'الرقة'] },
  { name: 'Hadiya', governorate: 'Ahmadi', aliases: ['hadiya', 'هدية'] },
  { name: 'Sabahiya', governorate: 'Ahmadi', aliases: ['sabahiya', 'الصباحية'] },
  { name: 'Fintas', governorate: 'Ahmadi', aliases: ['fintas', 'fntas', 'الفنطاس'] },
  { name: 'Dahar', governorate: 'Ahmadi', aliases: ['dahar', 'الظهر'] },
  { name: 'Jaber Al-Ali', governorate: 'Ahmadi', aliases: ['jaber al ali', 'جابر العلي'] },
  { name: 'Ali Sabah Al-Salem', governorate: 'Ahmadi', aliases: ['ali sabah al salem', 'علي صباح السالم'] },
  { name: 'Wafra', governorate: 'Ahmadi', aliases: ['wafra', 'الوفرة'] },
  { name: 'Khairan', governorate: 'Ahmadi', aliases: ['khairan', 'khiran', 'الخيران'] },
  { name: 'Sabah Al-Ahmad City', governorate: 'Ahmadi', aliases: ['sabah al ahmad', 'sea city', 'شاليه', 'صباح الأحمد'] },
  { name: 'Egaila', governorate: 'Ahmadi', aliases: ['egaila', 'eqaila', 'العقيلة'] },
  { name: 'Fahad Al-Ahmad', governorate: 'Ahmadi', aliases: ['fahad al ahmad', 'فهد الأحمد'] },

  // Jahra
  { name: 'Jahra', governorate: 'Jahra', aliases: ['jahra', 'jahraa', 'الجهراء'] },
  { name: 'Saad Al-Abdullah', governorate: 'Jahra', aliases: ['saad al abdullah', 'saad alabdullah', 'سعد العبدالله'] },
  { name: 'Sulaibiya', governorate: 'Jahra', aliases: ['sulaibiya', 'slaibiya', 'الصليبية'] },
  { name: 'Taima', governorate: 'Jahra', aliases: ['taima', 'taimaa', 'تيماء'] },
  { name: 'Naeem', governorate: 'Jahra', aliases: ['naeem', 'naim', 'النعيم'] },
  { name: 'Oyoun', governorate: 'Jahra', aliases: ['oyoun', 'uyoun', 'العيون'] },
  { name: 'Qasr', governorate: 'Jahra', aliases: ['al qasr', 'القصر'] },
  { name: 'Waha', governorate: 'Jahra', aliases: ['waha', 'الواحة'] },
  { name: 'Mutlaa', governorate: 'Jahra', aliases: ['mutlaa', 'mutla', 'المطلاع'] },
  { name: 'Amghara', governorate: 'Jahra', aliases: ['amghara', 'أمغرة'] },

  // Mubarak Al-Kabeer
  { name: 'Sabah Al-Salem', governorate: 'Mubarak Al-Kabeer', aliases: ['sabah al salem', 'sabah el salim', 'subah al salem', 'sabah alsalem', 'صباح السالم'] },
  { name: 'Mubarak Al-Kabeer', governorate: 'Mubarak Al-Kabeer', aliases: ['mubarak al kabeer', 'mubarak alkabeer', 'مبارك الكبير'] },
  { name: 'Qurain', governorate: 'Mubarak Al-Kabeer', aliases: ['qurain', 'alqurain', 'qurian', 'القرين'] },
  { name: 'Adan', governorate: 'Mubarak Al-Kabeer', aliases: ['adan', 'العدان'] },
  { name: 'Messila', governorate: 'Mubarak Al-Kabeer', aliases: ['messila', 'masila', 'المسيلة'] },
  { name: 'Abu Fatira', governorate: 'Mubarak Al-Kabeer', aliases: ['abu fatira', 'abu ftaira', 'أبو فطيرة'] },
  { name: 'Funaitees', governorate: 'Mubarak Al-Kabeer', aliases: ['funaitees', 'fnaitees', 'الفنيطيس'] },
  { name: 'Sabhan', governorate: 'Mubarak Al-Kabeer', aliases: ['sabhan', 'صبحان'] },
  { name: 'Wista', governorate: 'Mubarak Al-Kabeer', aliases: ['wista', 'الوسطى'] },
];

export function normalizeAddress(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ')
    .replace(/\bal\s+/g, 'al ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Pre-build alias index sorted by length (longest first so "maidan hawally"
// wins over "hawally").
const ALIAS_INDEX: { alias: string; area: AreaDef }[] = KUWAIT_AREAS.flatMap(area =>
  area.aliases.map(alias => ({ alias: normalizeAddress(alias), area }))
).sort((a, b) => b.alias.length - a.alias.length);

export interface AreaMatch {
  area: string;
  governorate: Governorate | 'Unknown';
}

export function detectArea(address: string): AreaMatch {
  const norm = ' ' + normalizeAddress(address) + ' ';
  if (norm.trim().length === 0) return { area: 'Unknown', governorate: 'Unknown' };
  for (const { alias, area } of ALIAS_INDEX) {
    if (!alias) continue;
    if (norm.includes(' ' + alias + ' ')) {
      return { area: area.name, governorate: area.governorate };
    }
  }
  // Loose fallback: substring match without word boundaries (handles typos glued to numbers)
  for (const { alias, area } of ALIAS_INDEX) {
    if (alias.length >= 5 && norm.includes(alias)) {
      return { area: area.name, governorate: area.governorate };
    }
  }
  return { area: 'Unknown', governorate: 'Unknown' };
}
