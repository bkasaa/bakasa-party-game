/**
 * Central App Version Configuration — "قعدة الشلة"
 *
 * PERMANENT MAINTENANCE RULE:
 * Bump APP_VERSION (and keep package.json "version" in sync) after EVERY update:
 * - Patch (+0.0.1, e.g. 3.1.0 -> 3.1.1): bug fixes, text/copy tweaks, visual/audio polish.
 * - Minor (+0.1.0, e.g. 3.1.0 -> 3.2.0): new mini-games, mechanics, or notable features.
 * - Major (+1.0.0, e.g. 3.1.0 -> 4.0.0): major architectural or release milestones.
 */
export const APP_VERSION = '3.3.0' as const;

export const APP_VERSION_TAG = `v${APP_VERSION}` as const;

export const APP_RELEASE_TITLE = 'تحديث الصور الحقيقية والهوية الذهبية ✨' as const;
