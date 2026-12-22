import type {
  BuildingCode,
  DisplayNameProblem,
  ResourceCode,
  RegionArchetype,
  SupportedLanguage,
  Terrain,
} from '@afterworld/shared';

export const TABS = ['world', 'explore', 'create', 'society', 'profile'] as const;
export type Tab = (typeof TABS)[number];

interface Dictionary {
  tabs: Record<Tab, string>;
  connection: Record<'checking' | 'online' | 'degraded' | 'offline', string>;
  comingSoon: string;
  outsideTelegram: string;
  loading: string;
  retry: string;
  errors: {
    network: string;
    loginExpired: string;
    loginFailed: string;
    accountBlocked: string;
    nameTaken: string;
    generic: string;
    insufficient: string;
    tileNotBuildable: string;
    buildingLimit: string;
    dependencyMissing: string;
    depositDepleted: string;
    jobInProgress: string;
    notCancellable: string;
    notAdjacent: string;
  };
  resources: Record<ResourceCode, string>;
  base: {
    title: string;
    guideTitle: string;
    guideGather: string;
    guideBuild: string;
    guideDone: string;
    deposit: string;
    reserve: string;
    gather: string;
    gathering: string;
    emptyTile: string;
    pickTile: string;
    build: string;
    buildTime: string;
    requires: string;
    produces: string;
    consumes: string;
    storage: string;
    perHour: string;
    underConstruction: string;
    active: string;
    cancel: string;
    cancelHint: string;
    level: string;
    storageCap: string;
    efficiency: string;
    terrainBlocked: string;
    built: string;
  };
  buildings: Record<BuildingCode, { name: string; description: string }>;
  nameProblems: Record<DisplayNameProblem, string>;
  onboarding: {
    introTitle: string;
    introBody: string[];
    introNext: string;
    nameTitle: string;
    nameBody: string;
    nameLabel: string;
    nameHint: string;
    nameSubmit: string;
  };
  profile: {
    level: string;
    titles: Record<number, string>;
    creationXp: string;
    reputation: string;
    legacyScore: string;
    language: string;
    rename: string;
    save: string;
    cancel: string;
  };
  world: {
    archetypes: Record<RegionArchetype, string>;
    terrains: Record<Terrain, string>;
    region: string;
    unexplored: string;
    unexploredBody: string;
    discover: string;
    discovering: string;
    discoveredByYou: string;
    alreadyDiscovered: string;
    hazard: string;
    hazardLevels: [string, string, string, string];
    zoomIn: string;
    zoomOut: string;
    recenter: string;
    close: string;
    hint: string;
    mapLabel: string;
  };
}

const uz: Dictionary = {
  tabs: {
    world: 'Dunyo',
    explore: 'Kashfiyot',
    create: 'Yaratish',
    society: 'Jamiyat',
    profile: 'Profil',
  },
  connection: {
    checking: 'Ulanmoqda…',
    online: 'Onlayn',
    degraded: 'Cheklangan',
    offline: 'Oflayn',
  },
  comingSoon: 'Bu bo‘lim keyingi bosqichlarda ochiladi.',
  outsideTelegram: 'NOVA’ni Telegram ichida, bot orqali oching.',
  loading: 'Yuklanmoqda…',
  retry: 'Qayta urinish',
  errors: {
    network: 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urining.',
    loginExpired: 'Kirish muddati tugadi. Mini App’ni yopib, bot orqali qayta oching.',
    loginFailed: 'Kirib bo‘lmadi. Mini App’ni yopib, bot orqali qayta oching.',
    accountBlocked: 'Hisobingiz faol emas.',
    nameTaken: 'Bu nom band. Boshqasini tanlang.',
    generic: 'Nimadir xato ketdi. Qayta urining.',
    insufficient: 'Resurs yetarli emas.',
    tileNotBuildable: 'Bu katakka qurib bo‘lmaydi.',
    buildingLimit: 'Bu binodan boshqa qurib bo‘lmaydi.',
    dependencyMissing: 'Avval kerakli binolarni quring.',
    depositDepleted: 'Kon hozircha bo‘sh. Biroz kuting.',
    jobInProgress: 'Yig‘ish allaqachon davom etmoqda.',
    notCancellable: 'Bu binoni endi bekor qilib bo‘lmaydi.',
    notAdjacent: 'Faqat ochilgan yerga qo‘shni hududni kashf etish mumkin.',
  },
  resources: {
    MATTER: 'Materiya',
    ENERGY: 'Energiya',
    CRYSTAL: 'Billur',
    DATA: 'Ma’lumot',
    RELIC: 'Yodgorlik',
  },
  base: {
    title: 'Mening yerim',
    guideTitle: 'Birinchi qadamlar',
    guideGather: '1. O‘rtadagi konni (◆) bosing va MATTER yig‘ing.',
    guideBuild: '2. Bo‘sh katakni tanlab Wayfinder Beacon quring.',
    guideDone: 'Beacon yondi! Uni xaritada ko‘rish mumkin, nomingiz Dunyo Xotirasiga yozildi.',
    deposit: 'MATTER koni',
    reserve: 'Zaxira',
    gather: 'Yig‘ish',
    gathering: 'Yig‘ilmoqda',
    emptyTile: 'Bo‘sh katak',
    pickTile: 'Katakni bosing: kon, bo‘sh joy yoki bino.',
    build: 'Qurish',
    buildTime: 'Vaqt',
    requires: 'Kerak',
    produces: 'Beradi',
    consumes: 'Sarflaydi',
    storage: 'Ombor',
    perHour: 'soat',
    underConstruction: 'Qurilmoqda',
    active: 'Ishlamoqda',
    cancel: 'Bekor qilish',
    cancelHint: 'Narxning yarmi qaytariladi.',
    level: 'Daraja',
    storageCap: 'Ombor sig‘imi',
    efficiency: 'Samaradorlik',
    terrainBlocked: 'Suv yoki tog‘ ustiga qurib bo‘lmaydi.',
    built: 'Qurilish boshlandi.',
  },
  buildings: {
    WAYFINDER_BEACON: {
      name: 'Wayfinder Beacon',
      description: 'Yeringizni xaritada belgilaydi. Har o‘yinchiga bitta.',
    },
    FLUX_GENERATOR: { name: 'Flux Generator', description: 'Energiya ishlab chiqaradi.' },
    DEPOT: { name: 'Depot', description: 'Har bir resurs uchun ombor sig‘imini oshiradi.' },
    MATTER_EXTRACTOR: {
      name: 'Matter Extractor',
      description: 'Energiya sarflab MATTER qazib oladi.',
    },
  },
  nameProblems: {
    TOO_SHORT: 'Kamida 3 ta belgi.',
    TOO_LONG: 'Ko‘pi bilan 32 ta belgi.',
    INVALID_CHARACTERS:
      'Harf va raqamlar; ular orasida bitta probel, nuqta, chiziqcha, pastki chiziq yoki apostrof.',
    RESERVED: 'Bu nomni olib bo‘lmaydi.',
  },
  onboarding: {
    introTitle: 'NOVA’ga xush kelibsiz, Uyg‘ongan',
    introBody: [
      'NOVA — barcha o‘yinchilar uchun bitta umumiy, doimiy dunyo. Unda noma’lum tsivilizatsiya izlari, boy konlar, anomaliyalar va xarobalar yashiringan.',
      'Kashf eting, resurs to‘plang, quring va boshqalar bilan hamkorlik qiling. Siz oflayn bo‘lganingizda ham dunyo yashashda davom etadi.',
      'Muhim ishlaringiz Dunyo Xotirasiga abadiy yoziladi.',
    ],
    introNext: 'Davom etish',
    nameTitle: 'Ismingizni tanlang',
    nameBody:
      'Bu nom boshqa o‘yinchilarga va dunyo tarixida ko‘rinadi. Keyin Profil’da o‘zgartirishingiz mumkin.',
    nameLabel: 'O‘yindagi ism',
    nameHint: '3–32 belgi, noyob bo‘lishi kerak.',
    nameSubmit: 'NOVA’ga kirish',
  },
  profile: {
    level: 'Daraja',
    titles: {
      1: 'Uyg‘ongan',
      2: 'Quruvchi',
      3: 'Me’mor',
      4: 'Asoschi',
      5: 'Yaratuvchi',
      6: 'Kashshof',
      7: 'Afsona',
    },
    creationXp: 'Yaratish tajribasi',
    reputation: 'Obro‘',
    legacyScore: 'Meros',
    language: 'Til',
    rename: 'Ismni o‘zgartirish',
    save: 'Saqlash',
    cancel: 'Bekor qilish',
  },
  world: {
    archetypes: {
      VERDANT_BASIN: 'Yashil vodiy',
      IRON_REACH: 'Temir o‘lka',
      CRYSTAL_EXPANSE: 'Billur kengliklar',
      SILENT_RUINS: 'Sokin xarobalar',
      STORMLANDS: 'Bo‘ronli yerlar',
      FRONTIER_WILDS: 'Chegara yovvoyiligi',
    },
    terrains: {
      WATER: 'Suv',
      PLAINS: 'Tekislik',
      FOREST: 'O‘rmon',
      HILLS: 'Tepaliklar',
      MOUNTAIN: 'Tog‘',
      BARREN: 'Taqir yer',
      CRYSTAL: 'Billur',
      RUINS: 'Xaroba',
      STORM: 'Bo‘ron',
    },
    region: 'Hudud',
    unexplored: 'Kashf etilmagan hudud',
    unexploredBody: 'Bu hudud hali hech kimga ma’lum emas. Uni birinchi bo‘lib kashf eting.',
    discover: 'Kashf etish',
    discovering: 'Kashf etilmoqda…',
    discoveredByYou: 'Siz bu hududni birinchi bo‘lib kashf etdingiz!',
    alreadyDiscovered: 'Bu hududni sizdan oldin boshqa o‘yinchi kashf etgan.',
    hazard: 'Xavf',
    hazardLevels: ['Xavfsiz', 'Past', 'O‘rta', 'Yuqori'],
    zoomIn: 'Yaqinlashtirish',
    zoomOut: 'Uzoqlashtirish',
    recenter: 'Markazga qaytish',
    close: 'Yopish',
    hint: 'Xaritani suring. Tuman bosgan hududni bosib kashf eting.',
    mapLabel: 'Dunyo xaritasi',
  },
};

const en: Dictionary = {
  tabs: {
    world: 'World',
    explore: 'Explore',
    create: 'Create',
    society: 'Society',
    profile: 'Profile',
  },
  connection: {
    checking: 'Connecting…',
    online: 'Online',
    degraded: 'Degraded',
    offline: 'Offline',
  },
  comingSoon: 'This section opens in a later stage.',
  outsideTelegram: 'Open NOVA inside Telegram, from the bot.',
  loading: 'Loading…',
  retry: 'Try again',
  errors: {
    network: 'Cannot reach the server. Check your connection and try again.',
    loginExpired: 'Your login has expired. Close the Mini App and reopen it from the bot.',
    loginFailed: 'Could not log in. Close the Mini App and reopen it from the bot.',
    accountBlocked: 'Your account is not active.',
    nameTaken: 'That name is taken. Choose another.',
    generic: 'Something went wrong. Try again.',
    insufficient: 'Not enough resources.',
    tileNotBuildable: 'You cannot build on this tile.',
    buildingLimit: 'You cannot build more of this.',
    dependencyMissing: 'Build the required buildings first.',
    depositDepleted: 'The deposit is empty for now. Wait a little.',
    jobInProgress: 'You are already gathering.',
    notCancellable: 'This building can no longer be cancelled.',
    notAdjacent: 'Only regions next to discovered land can be discovered.',
  },
  resources: {
    MATTER: 'Matter',
    ENERGY: 'Energy',
    CRYSTAL: 'Crystal',
    DATA: 'Data',
    RELIC: 'Relic',
  },
  base: {
    title: 'My land',
    guideTitle: 'First steps',
    guideGather: '1. Tap the deposit (◆) in the middle and gather MATTER.',
    guideBuild: '2. Pick a free tile and build a Wayfinder Beacon.',
    guideDone: 'Your Beacon is lit! It shows on the map and your name is in World Memory.',
    deposit: 'MATTER deposit',
    reserve: 'Reserve',
    gather: 'Gather',
    gathering: 'Gathering',
    emptyTile: 'Free tile',
    pickTile: 'Tap a tile: the deposit, free land or a building.',
    build: 'Build',
    buildTime: 'Time',
    requires: 'Requires',
    produces: 'Produces',
    consumes: 'Uses',
    storage: 'Storage',
    perHour: 'h',
    underConstruction: 'Under construction',
    active: 'Running',
    cancel: 'Cancel',
    cancelHint: 'Half of the cost comes back.',
    level: 'Level',
    storageCap: 'Storage',
    efficiency: 'Efficiency',
    terrainBlocked: 'Nothing can be built on water or mountains.',
    built: 'Construction started.',
  },
  buildings: {
    WAYFINDER_BEACON: {
      name: 'Wayfinder Beacon',
      description: 'Marks your land on the map. One per player.',
    },
    FLUX_GENERATOR: { name: 'Flux Generator', description: 'Produces energy.' },
    DEPOT: { name: 'Depot', description: 'Raises the storage cap of every resource.' },
    MATTER_EXTRACTOR: { name: 'Matter Extractor', description: 'Mines MATTER using energy.' },
  },
  nameProblems: {
    TOO_SHORT: 'At least 3 characters.',
    TOO_LONG: 'At most 32 characters.',
    INVALID_CHARACTERS:
      'Letters and digits, joined by single spaces, dots, dashes, underscores or apostrophes.',
    RESERVED: 'This name is not available.',
  },
  onboarding: {
    introTitle: 'Welcome to NOVA, Awakened',
    introBody: [
      'NOVA is one shared, persistent world for every player. It hides the remnants of an unknown civilization: rich deposits, anomalies and ruins.',
      'Explore, gather, build and cooperate with others. The world keeps living while you are offline.',
      'Your significant deeds are written into World Memory for good.',
    ],
    introNext: 'Continue',
    nameTitle: 'Choose your name',
    nameBody:
      'Other players and the world’s history will see this name. You can change it later in Profile.',
    nameLabel: 'In-game name',
    nameHint: '3–32 characters, must be unique.',
    nameSubmit: 'Enter NOVA',
  },
  profile: {
    level: 'Level',
    titles: {
      1: 'Awakened',
      2: 'Builder',
      3: 'Architect',
      4: 'Founder',
      5: 'Creator',
      6: 'Pioneer',
      7: 'Legend',
    },
    creationXp: 'Creation XP',
    reputation: 'Reputation',
    legacyScore: 'Legacy',
    language: 'Language',
    rename: 'Change name',
    save: 'Save',
    cancel: 'Cancel',
  },
  world: {
    archetypes: {
      VERDANT_BASIN: 'Verdant Basin',
      IRON_REACH: 'Iron Reach',
      CRYSTAL_EXPANSE: 'Crystal Expanse',
      SILENT_RUINS: 'Silent Ruins',
      STORMLANDS: 'Stormlands',
      FRONTIER_WILDS: 'Frontier Wilds',
    },
    terrains: {
      WATER: 'Water',
      PLAINS: 'Plains',
      FOREST: 'Forest',
      HILLS: 'Hills',
      MOUNTAIN: 'Mountain',
      BARREN: 'Barren',
      CRYSTAL: 'Crystal',
      RUINS: 'Ruins',
      STORM: 'Storm',
    },
    region: 'Region',
    unexplored: 'Unexplored region',
    unexploredBody: 'Nobody knows this region yet. Be the first to discover it.',
    discover: 'Discover',
    discovering: 'Discovering…',
    discoveredByYou: 'You are the first to discover this region!',
    alreadyDiscovered: 'Another player discovered this region before you.',
    hazard: 'Hazard',
    hazardLevels: ['Safe', 'Low', 'Medium', 'High'],
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    recenter: 'Back to center',
    close: 'Close',
    hint: 'Drag the map. Tap a fogged region to discover it.',
    mapLabel: 'World map',
  },
};

const dictionaries: Record<SupportedLanguage, Dictionary> = { uz, en };

export type { Dictionary };

/** Uzbek is the default launch language; English for English-language clients. */
export function pickLanguage(languageCode: string | undefined): SupportedLanguage {
  return languageCode?.toLowerCase().startsWith('en') ? 'en' : 'uz';
}

export function dictionaryFor(language: SupportedLanguage): Dictionary {
  return dictionaries[language];
}
