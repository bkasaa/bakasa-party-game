export type SoccerMapId = 'classic' | 'champions' | 'street' | 'desert' | 'ice';

export interface SoccerMapTheme {
  id: SoccerMapId;
  name: string;
  emoji: string;
  subtitle: string;
  outerBg: string;
  stripeA: string;
  stripeB: string;
  lineColor: string;
  centerGlow?: string;
  goalNetBg: string;
  goalNetGrid: string;
  borderTint: string;
}

export const SOCCER_MAPS: SoccerMapTheme[] = [
  {
    id: 'classic',
    name: 'استاد القاهرة',
    emoji: '🌿',
    subtitle: 'عشب أخضر كلاسيك بخطوط بيضاء واضحة',
    outerBg: '#0f6a29',
    stripeA: '#1ea346',
    stripeB: '#188f3b',
    lineColor: 'rgba(255, 255, 255, 0.92)',
    goalNetBg: 'rgba(255, 255, 255, 0.16)',
    goalNetGrid: 'rgba(255, 255, 255, 0.36)',
    borderTint: '#22c55e',
  },
  {
    id: 'champions',
    name: 'ليلة الأبطال',
    emoji: '🌟',
    subtitle: 'نجيلة ليلية فخمة تحت كشافات الاستاد',
    outerBg: '#091529',
    stripeA: '#103b32',
    stripeB: '#0c2f28',
    lineColor: 'rgba(224, 242, 254, 0.9)',
    centerGlow: 'rgba(56, 189, 248, 0.16)',
    goalNetBg: 'rgba(56, 189, 248, 0.15)',
    goalNetGrid: 'rgba(186, 230, 253, 0.38)',
    borderTint: '#38bdf8',
  },
  {
    id: 'street',
    name: 'أسفلت الحارة',
    emoji: '🏙️',
    subtitle: 'شارع متخطط بطباشير وشبكة حديد',
    outerBg: '#1e293b',
    stripeA: '#334155',
    stripeB: '#2b3648',
    lineColor: 'rgba(253, 224, 71, 0.85)',
    goalNetBg: 'rgba(251, 191, 36, 0.14)',
    goalNetGrid: 'rgba(253, 224, 71, 0.32)',
    borderTint: '#f59e0b',
  },
  {
    id: 'desert',
    name: 'ملعب الواحة',
    emoji: '🏜️',
    subtitle: 'رمل دهبي دافي ومواجهات تحت الشمس',
    outerBg: '#78350f',
    stripeA: '#d97706',
    stripeB: '#b45309',
    lineColor: 'rgba(255, 251, 235, 0.92)',
    centerGlow: 'rgba(253, 230, 138, 0.14)',
    goalNetBg: 'rgba(255, 251, 235, 0.18)',
    goalNetGrid: 'rgba(254, 243, 199, 0.38)',
    borderTint: '#fbbf24',
  },
  {
    id: 'ice',
    name: 'حلبة التلج',
    emoji: '❄️',
    subtitle: 'أرضية زرقاء لامعة وتحدي ساقع',
    outerBg: '#0c4a6e',
    stripeA: '#38bdf8',
    stripeB: '#0ea5e9',
    lineColor: 'rgba(255, 255, 255, 0.95)',
    centerGlow: 'rgba(255, 255, 255, 0.2)',
    goalNetBg: 'rgba(255, 255, 255, 0.24)',
    goalNetGrid: 'rgba(224, 242, 254, 0.5)',
    borderTint: '#bae6fd',
  },
];

export function getSoccerMapTheme(id: SoccerMapId): SoccerMapTheme {
  return SOCCER_MAPS.find((m) => m.id === id) ?? SOCCER_MAPS[0];
}

/**
 * Illustrated thumbnails from art already shipped in public/assets/aistudio.
 * One visual system: navy frame + gold ring (see GameThumb). Games without a
 * sensible illustrated match keep their rich SVG icon badge.
 */
export const GAME_THUMBNAILS: Record<string, string> = {
  // ألعاب القعدة
  spy: '/assets/aistudio/5aa768b4-cad5-480e-a2fa-0d239a59e406_b3b3e5aa.png',
  court: '/assets/aistudio/6060d1e6-0944-48a0-87d1-c375083bc089_09e7c74e.png',
  skrew: '/assets/aistudio/image_f1180b84.png',
  basra: '/assets/aistudio/image_ff067807.png',
  bank_el_hazz: '/assets/aistudio/image_223ed37f.png',
  // تحدي الشاشة 2D
  racing: '/assets/aistudio/08e42f74-da42-476c-be19-ee8cae2f37fe_ebb7ffbc.png',
  chicken: '/assets/aistudio/28ef5ccc-5097-4a48-9be6-a28724316d26_f5c2ca41.jpg',
  stickman: '/assets/aistudio/34af343d-7c3d-420c-9368-32644248d7d1_48b0e234.png',
  paint: '/assets/aistudio/3548c0be-c0fd-4f4e-9180-207f17d11ae2_fb928727.png',
  birds: '/assets/aistudio/4089c6cf-b4d6-4c94-9407-302ca34d84fa_5175d0df.png',
  soccer: '/assets/aistudio/a3b04cf9-e6f3-48d6-a83b-e00be9e43249_38da94bc.jpg',
  frog: '/assets/aistudio/ba7fa1ed-15b4-4ab8-8d84-2de5246ecb4b_5e4616c5.png',
  knife: '/assets/aistudio/dbef3192-af64-45d9-9cf4-4a9f36f3d5fb_a3d82b4d.png',
};

export type SpriteAssetKey = 'soccerBall' | 'chicken';

export const ASSET_SPRITES: Record<SpriteAssetKey, string> = {
  soccerBall: '/assets/sprites/soccer-ball.svg',
  chicken: '/assets/sprites/chicken.svg',
};

const spriteImageCache: Partial<Record<SpriteAssetKey, HTMLImageElement>> = {};
const spriteFailed: Set<SpriteAssetKey> = new Set();

export function preloadSpriteCache(): void {
  if (typeof window === 'undefined') return;
  (Object.keys(ASSET_SPRITES) as SpriteAssetKey[]).forEach((key) => {
    if (spriteImageCache[key] || spriteFailed.has(key)) return;
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0) {
        spriteImageCache[key] = img;
      } else {
        spriteFailed.add(key);
      }
    };
    img.onerror = () => {
      spriteFailed.add(key);
    };
    img.src = ASSET_SPRITES[key];
  });
}

export function getLoadedSprite(key: SpriteAssetKey): HTMLImageElement | null {
  const img = spriteImageCache[key];
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}
