import type { MusicTheme, SoundKey } from './soundEngine';

export interface AudioFileDescriptor {
  key: string;
  category: 'music' | 'sfx';
  url: string;
  filename: string;
  labelAr: string;
}

export const AUDIO_BASE_FOLDER = '/public/audio/';

export const MUSIC_FILE_MAP: Record<MusicTheme, string> = {
  ambient: '/audio/party-bgm.mp3',
  spy: '/audio/spy-bgm.mp3',
  arcade: '/audio/arcade-bgm.mp3',
};

export const SFX_FILE_MAP: Record<SoundKey, string> = {
  click: '/audio/sfx-click.mp3',
  pop: '/audio/sfx-pop.mp3',
  next: '/audio/sfx-next.mp3',
  whoosh: '/audio/sfx-whoosh.mp3',
  reveal: '/audio/sfx-reveal.mp3',
  vote: '/audio/sfx-vote.mp3',
  tick: '/audio/sfx-tick.mp3',
  tickUrgent: '/audio/sfx-tick-urgent.mp3',
  explosion: '/audio/sfx-explosion.mp3',
  victory: '/audio/sfx-victory.mp3',
  goal: '/audio/sfx-goal.mp3',
  correct: '/audio/sfx-correct.mp3',
  catch: '/audio/sfx-catch.mp3',
  gold: '/audio/sfx-gold.mp3',
  defeat: '/audio/sfx-defeat.mp3',
  wrong: '/audio/sfx-wrong.mp3',
  error: '/audio/sfx-error.mp3',
  hit: '/audio/sfx-hit.mp3',
  slash: '/audio/sfx-slash.mp3',
  bounce: '/audio/sfx-bounce.mp3',
  sting: '/audio/sfx-sting.mp3',
  powerup: '/audio/sfx-powerup.mp3',
  freeze: '/audio/sfx-freeze.mp3',
  shatter: '/audio/sfx-shatter.mp3',
  wallBounce: '/audio/sfx-wall-bounce.mp3',
  heartbeat: '/audio/sfx-heartbeat.mp3',
  laser: '/audio/sfx-laser.mp3',
  clash: '/audio/sfx-clash.mp3',
  splash: '/audio/sfx-splash.mp3',
  cardFlip: '/audio/sfx-card-flip.mp3',
  diceRoll: '/audio/sfx-dice-roll.mp3',
  buzzerLock: '/audio/sfx-buzzer-lock.mp3',
};

export const AUDIO_DESCRIPTORS: AudioFileDescriptor[] = [
  {
    key: 'ambient',
    category: 'music',
    url: MUSIC_FILE_MAP.ambient,
    filename: 'party-bgm.mp3',
    labelAr: 'موسيقى الخلفية الرئيسية (القعدة)',
  },
  {
    key: 'spy',
    category: 'music',
    url: MUSIC_FILE_MAP.spy,
    filename: 'spy-bgm.mp3',
    labelAr: 'موسيقى أجواء الجاسوس والتوتر',
  },
  {
    key: 'arcade',
    category: 'music',
    url: MUSIC_FILE_MAP.arcade,
    filename: 'arcade-bgm.mp3',
    labelAr: 'موسيقى ألعاب التحدي 2D',
  },
  { key: 'click', category: 'sfx', url: SFX_FILE_MAP.click, filename: 'sfx-click.mp3', labelAr: 'ضغطة زر' },
  { key: 'pop', category: 'sfx', url: SFX_FILE_MAP.pop, filename: 'sfx-pop.mp3', labelAr: 'فقاعة / تأكيد خفيف' },
  { key: 'next', category: 'sfx', url: SFX_FILE_MAP.next, filename: 'sfx-next.mp3', labelAr: 'انتقال للخطوة التالية' },
  { key: 'whoosh', category: 'sfx', url: SFX_FILE_MAP.whoosh, filename: 'sfx-whoosh.mp3', labelAr: 'سحبة شاشة' },
  { key: 'reveal', category: 'sfx', url: SFX_FILE_MAP.reveal, filename: 'sfx-reveal.mp3', labelAr: 'كشف مفاجأة / نتيجة' },
  { key: 'vote', category: 'sfx', url: SFX_FILE_MAP.vote, filename: 'sfx-vote.mp3', labelAr: 'تصويت' },
  { key: 'tick', category: 'sfx', url: SFX_FILE_MAP.tick, filename: 'sfx-tick.mp3', labelAr: 'تكة تايمر عادية' },
  { key: 'tickUrgent', category: 'sfx', url: SFX_FILE_MAP.tickUrgent, filename: 'sfx-tick-urgent.mp3', labelAr: 'تكة تايمر سريعة' },
  { key: 'explosion', category: 'sfx', url: SFX_FILE_MAP.explosion, filename: 'sfx-explosion.mp3', labelAr: 'انفجار القنبلة' },
  { key: 'victory', category: 'sfx', url: SFX_FILE_MAP.victory, filename: 'sfx-victory.mp3', labelAr: 'موسيقى الفوز' },
  { key: 'goal', category: 'sfx', url: SFX_FILE_MAP.goal, filename: 'sfx-goal.mp3', labelAr: 'جووول وهتاف الجمهور' },
  { key: 'correct', category: 'sfx', url: SFX_FILE_MAP.correct, filename: 'sfx-correct.mp3', labelAr: 'إجابة صحيحة' },
  { key: 'catch', category: 'sfx', url: SFX_FILE_MAP.catch, filename: 'sfx-catch.mp3', labelAr: 'صيد / لقطة ناجحة' },
  { key: 'gold', category: 'sfx', url: SFX_FILE_MAP.gold, filename: 'sfx-gold.mp3', labelAr: 'نقطة ذهبية / جاكبوت' },
  { key: 'defeat', category: 'sfx', url: SFX_FILE_MAP.defeat, filename: 'sfx-defeat.mp3', labelAr: 'خسارة' },
  { key: 'wrong', category: 'sfx', url: SFX_FILE_MAP.wrong, filename: 'sfx-wrong.mp3', labelAr: 'إجابة غلط' },
  { key: 'error', category: 'sfx', url: SFX_FILE_MAP.error, filename: 'sfx-error.mp3', labelAr: 'تنبيه خطأ' },
  { key: 'hit', category: 'sfx', url: SFX_FILE_MAP.hit, filename: 'sfx-hit.mp3', labelAr: 'خبطة / شوتة' },
  { key: 'slash', category: 'sfx', url: SFX_FILE_MAP.slash, filename: 'sfx-slash.mp3', labelAr: 'ضربة سيف / سكين' },
  { key: 'bounce', category: 'sfx', url: SFX_FILE_MAP.bounce, filename: 'sfx-bounce.mp3', labelAr: 'ارتداد مطب / تصدي' },
  { key: 'sting', category: 'sfx', url: SFX_FILE_MAP.sting, filename: 'sfx-sting.mp3', labelAr: 'انتهاء الوقت / عقاب' },
  { key: 'powerup', category: 'sfx', url: SFX_FILE_MAP.powerup, filename: 'sfx-powerup.mp3', labelAr: 'قوة خاصة' },
  { key: 'freeze', category: 'sfx', url: SFX_FILE_MAP.freeze, filename: 'sfx-freeze.mp3', labelAr: 'تجميد' },
  { key: 'shatter', category: 'sfx', url: SFX_FILE_MAP.shatter, filename: 'sfx-shatter.mp3', labelAr: 'تكسير زجاج' },
  { key: 'wallBounce', category: 'sfx', url: SFX_FILE_MAP.wallBounce, filename: 'sfx-wall-bounce.mp3', labelAr: 'ارتداد في الحيط' },
  { key: 'heartbeat', category: 'sfx', url: SFX_FILE_MAP.heartbeat, filename: 'sfx-heartbeat.mp3', labelAr: 'نبض قلب / توتر' },
  { key: 'laser', category: 'sfx', url: SFX_FILE_MAP.laser, filename: 'sfx-laser.mp3', labelAr: 'طلقة / ليزر' },
  { key: 'clash', category: 'sfx', url: SFX_FILE_MAP.clash, filename: 'sfx-clash.mp3', labelAr: 'تصادم أسلحة / سكاكين' },
  { key: 'splash', category: 'sfx', url: SFX_FILE_MAP.splash, filename: 'sfx-splash.mp3', labelAr: 'طرطشة مياه / ألوان' },
  { key: 'cardFlip', category: 'sfx', url: SFX_FILE_MAP.cardFlip, filename: 'sfx-card-flip.mp3', labelAr: 'تقليب كارت كوتشينة' },
  { key: 'diceRoll', category: 'sfx', url: SFX_FILE_MAP.diceRoll, filename: 'sfx-dice-roll.mp3', labelAr: 'رمي زهر النرد' },
  { key: 'buzzerLock', category: 'sfx', url: SFX_FILE_MAP.buzzerLock, filename: 'sfx-buzzer-lock.mp3', labelAr: 'ضغطة الجرس' },
];
