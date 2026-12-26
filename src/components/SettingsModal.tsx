import React, { useEffect, useState } from 'react';
import {
  Eraser,
  FileAudio,
  Maximize2,
  Minimize2,
  Moon,
  Music,
  Settings,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { APP_VERSION_TAG } from '../config/appVersion';
import { useFullscreen } from '../hooks/useFullscreen';
import { AUDIO_BASE_FOLDER, AUDIO_DESCRIPTORS } from '../utils/audioManifest';
import { formatNumber } from '../utils/formatNumber';
import { usePenaltyIntensity } from '../utils/penaltySettings';
import { soundManager } from '../utils/soundManager';
import { useTheme } from '../utils/themeManager';
import { getUsedItemsCount, resetAllUsedItems } from '../utils/usedItemsMemory';
import { ConfirmModal } from './ConfirmModal';
import { PenaltyIntensitySelector } from './PenaltyIntensitySelector';
import { RichIconBadge } from './RichGameIcons';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPlayerSetup?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  onOpenPlayerSetup,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const { isFullscreen, isSupported: fsSupported, toggleFullscreen } = useFullscreen();
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => soundManager.isMuted());
  const [musicMuted, setMusicMuted] = useState<boolean>(() => soundManager.isMusicMuted());
  const [sfxVolume, setSfxVolume] = useState<number>(() => soundManager.getSfxVolume());
  const [musicVolume, setMusicVolume] = useState<number>(() => soundManager.getMusicVolume());
  const [penaltyIntensity, setPenaltyIntensity] = usePenaltyIntensity();
  const [usedCount, setUsedCount] = useState<number>(() => getUsedItemsCount());
  const [confirmReset, setConfirmReset] = useState(false);
  const [showAudioGuide, setShowAudioGuide] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const unsubSfx = soundManager.subscribe(setSfxMuted);
    const unsubMusic = soundManager.subscribeMusic(setMusicMuted);
    const unsubVolumes = soundManager.subscribeVolumes((sfx, music) => {
      setSfxVolume(sfx);
      setMusicVolume(music);
    });
    return () => {
      unsubSfx();
      unsubMusic();
      unsubVolumes();
    };
  }, []);

  useEffect(() => {
    if (open) {
      setUsedCount(getUsedItemsCount());
    }
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/82 animate-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
      >
        <div className="w-full max-w-md max-h-[88dvh] rounded-3xl qada-glass-modal animate-modal-in flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E7DEC8]/70 dark:border-white/10 flex items-center justify-between gap-3 bg-white/40 dark:bg-[#0F172A]/50">
            <h2
              id="settings-modal-title"
              className="text-xl font-black text-[#1E293B] dark:text-white flex items-center gap-2.5"
            >
              <RichIconBadge tone="teal" size="sm">
                <Settings className="w-5 h-5 text-white" />
              </RichIconBadge>
              <span>الإعدادات العامة</span>
            </h2>
            <button
              type="button"
              aria-label="إغلاق"
              onClick={() => {
                soundManager.play('whoosh');
                onClose();
              }}
              className="min-w-[44px] min-h-[44px] rounded-xl qada-glass-pill flex items-center justify-center text-[#1E293B] dark:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-3 text-right">
            {/* Fullscreen Mode Toggle */}
            <button
              type="button"
              onClick={async () => {
                soundManager.unlock();
                soundManager.play('click');
                if (!fsSupported) {
                  setToast('المتصفح الحالي مش بيدعم ملء الشاشة التلقائي');
                  return;
                }
                const entered = await toggleFullscreen();
                setToast(entered ? 'تم تفعيل وضع ملء الشاشة ⛶' : 'تم الخروج من وضع ملء الشاشة');
              }}
              className="w-full min-h-[60px] rounded-2xl qada-card px-4 py-3 flex items-center justify-between gap-3 hover:brightness-[1.02] transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isFullscreen
                      ? 'bg-emerald-500 text-white'
                      : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  }`}
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-5 h-5" />
                  ) : (
                    <Maximize2 className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-black text-[#1E293B] dark:text-white">
                    وضع ملء الشاشة (Fullscreen)
                  </div>
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    {isFullscreen
                      ? 'شغال — الشاشة مليانة بالكامل'
                      : 'تكبير اللعب وإخفاء شريط المتصفح'}
                  </div>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-xl text-xs font-black shrink-0 ${
                  isFullscreen
                    ? 'bg-emerald-500 text-white'
                    : 'bg-[#FFF5E8] dark:bg-slate-800 text-[#475569] dark:text-slate-300 border border-[#E7DEC8] dark:border-slate-700'
                }`}
              >
                {isFullscreen ? 'مفعّل' : 'تشغيل'}
              </span>
            </button>

            {/* Sound Effects Toggle */}
            <button
              type="button"
              onClick={() => {
                soundManager.unlock();
                soundManager.toggleMute();
              }}
              className="w-full min-h-[60px] rounded-2xl qada-card px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    !sfxMuted
                      ? 'bg-[#14B8A6] text-white'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {sfxMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-black text-[#1E293B] dark:text-white">
                    كتم الصوت كله
                  </div>
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    {sfxMuted ? 'كل الأصوات والموسيقى مكتومة' : 'شغال — كليكات ومؤثرات وموسيقى'}
                  </div>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-xl text-xs font-black shrink-0 ${
                  !sfxMuted
                    ? 'bg-[#14B8A6] text-white'
                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                }`}
              >
                {sfxMuted ? 'مقفول' : 'شغال'}
              </span>
            </button>

            {/* Background Music Toggle */}
            <button
              type="button"
              onClick={() => {
                soundManager.unlock();
                soundManager.toggleMusicMute();
              }}
              className="w-full min-h-[60px] rounded-2xl qada-card px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    !musicMuted
                      ? 'bg-[#F59E0B] text-white'
                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Music className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-black text-[#1E293B] dark:text-white">
                    موسيقى الخلفية
                  </div>
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    {musicMuted ? 'متوقفة حالياً — اضغط للتشغيل' : 'شغالة بهدوء في الخلفية والألعاب'}
                  </div>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-xl text-xs font-black shrink-0 ${
                  !musicMuted
                    ? 'bg-[#F59E0B] text-[#1E293B]'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {musicMuted ? 'إيقاف' : 'تشغيل'}
              </span>
            </button>

            {/* Volume Sliders: SFX vs Music */}
            <div className="w-full rounded-2xl qada-card px-4 py-3.5 flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between text-xs sm:text-sm font-black text-[#1E293B] dark:text-white">
                  <span>🔊 صوت المؤثرات</span>
                  <span className="tabular-nums">{formatNumber(Math.round(sfxVolume * 100))}٪</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(sfxVolume * 100)}
                  aria-label="مستوى صوت المؤثرات"
                  onChange={(e) => {
                    soundManager.unlock();
                    soundManager.setSfxVolume(Number(e.target.value) / 100);
                  }}
                  onPointerUp={() => soundManager.play('confirm')}
                  className="w-full min-h-[32px] accent-[#14B8A6]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between text-xs sm:text-sm font-black text-[#1E293B] dark:text-white">
                  <span>🎵 صوت الموسيقى</span>
                  <span className="tabular-nums">{formatNumber(Math.round(musicVolume * 100))}٪</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(musicVolume * 100)}
                  aria-label="مستوى صوت الموسيقى"
                  onChange={(e) => {
                    soundManager.unlock();
                    soundManager.setMusicVolume(Number(e.target.value) / 100);
                  }}
                  className="w-full min-h-[32px] accent-[#F59E0B]"
                />
              </label>
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => {
                soundManager.unlock();
                soundManager.play('click');
                toggleTheme();
              }}
              className="w-full min-h-[60px] rounded-2xl qada-card px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isDark
                      ? 'bg-indigo-600 text-amber-300'
                      : 'bg-amber-400/25 text-amber-600'
                  }`}
                >
                  {isDark ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-black text-[#1E293B] dark:text-white">
                    المظهر العام للتطبيق
                  </div>
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    {isDark ? 'الوضع الليلي الداكن 🌙' : 'الوضع النهاري المشرق ☀️'}
                  </div>
                </div>
              </div>
              <span className="px-3 py-1 rounded-xl text-xs font-black bg-[#FFF5E8] dark:bg-slate-800 text-[#1E293B] dark:text-white border border-[#E7DEC8] dark:border-slate-700 shrink-0">
                تبديل
              </span>
            </button>

            {/* Penalty Intensity Selector */}
            <div className="w-full rounded-2xl qada-card px-4 py-3.5">
              <PenaltyIntensitySelector
                value={penaltyIntensity}
                onChange={setPenaltyIntensity}
                title="مستوى العقوبات في القعدة"
              />
            </div>

            {/* Quick Player Setup */}
            {onOpenPlayerSetup && (
              <button
                type="button"
                onClick={() => {
                  soundManager.play('next');
                  onClose();
                  onOpenPlayerSetup();
                }}
                className="w-full min-h-[54px] rounded-2xl qada-card px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FF6B4A]/15 text-[#FF6B4A] flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="text-sm sm:text-base font-black text-[#1E293B] dark:text-white">
                    تخصيص اللاعبين والأفاتار والألوان
                  </span>
                </div>
                <span className="text-xs font-black text-[#FF6B4A]">تعديل</span>
              </button>
            )}

            {/* Reset Saved History */}
            <button
              type="button"
              onClick={() => {
                soundManager.play('click');
                setConfirmReset(true);
              }}
              className="w-full min-h-[54px] rounded-2xl qada-card px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Eraser className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm sm:text-base font-black text-[#1E293B] dark:text-white">
                    تصفير سجل الكلمات والأسئلة
                  </div>
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {usedCount > 0
                      ? `${formatNumber(usedCount)} عنصر اتلعبوا قبل كده`
                      : 'كل الكلمات والأسئلة متاحة حالياً'}
                  </div>
                </div>
              </div>
              <span className="text-xs font-black text-[#D94E30] dark:text-[#FB7185] shrink-0">
                تصفير
              </span>
            </button>

            {/* External Audio Assets Directory Guide */}
            <div className="rounded-2xl qada-card overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  soundManager.play('click');
                  setShowAudioGuide((prev) => !prev);
                }}
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-right"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <FileAudio className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-black text-[#1E293B] dark:text-white">
                      دليل ملفات الصوت والموسيقى
                    </div>
                    <div dir="ltr" className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                      {AUDIO_BASE_FOLDER} ({AUDIO_DESCRIPTORS.length} ملف)
                    </div>
                  </div>
                </div>
                <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 shrink-0">
                  {showAudioGuide ? 'إخفاء' : 'عرض'}
                </span>
              </button>

              {showAudioGuide && (
                <div className="px-4 pb-4 pt-1 border-t border-[#E7DEC8]/70 dark:border-white/10 text-right animate-card-enter">
                  <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-2 leading-relaxed">
                    الصوت شغال دلوقتي بمؤثرات متولّدة جوه اللعبة. لو عايز أصوات حقيقية، حط ملفات MP3 بالأسماء دي جوه الفولدر <span dir="ltr" className="font-mono text-indigo-600 dark:text-indigo-300">{AUDIO_BASE_FOLDER}</span> وهتشتغل تلقائياً من غير أي كود إضافي:
                  </p>
                  <div className="max-h-44 overflow-y-auto rounded-xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-2.5 flex flex-col gap-1.5">
                    {AUDIO_DESCRIPTORS.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 text-[11px] border-b border-[#E7DEC8]/40 dark:border-white/5 pb-1 last:border-b-0 last:pb-0"
                      >
                        <span className="font-bold text-[#475569] dark:text-[#CBD5E1] truncate">
                          {item.category === 'music' ? '🎵 ' : '🔊 '}
                          {item.labelAr}
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono font-black text-[#1E293B] dark:text-amber-300 shrink-0"
                        >
                          {item.filename}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {toast && (
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 px-3 py-2 text-center text-xs font-black text-emerald-700 dark:text-emerald-300">
                {toast}
              </div>
            )}
          </div>

          <div className="p-4 border-t border-[#E7DEC8]/70 dark:border-white/10 bg-white/40 dark:bg-[#0F172A]/50 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                soundManager.play('whoosh');
                onClose();
              }}
              className="w-full min-h-[48px] rounded-2xl bakasa-btn-green text-white font-black text-base"
            >
              تم
            </button>
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              <span>إصدار التطبيق:</span>
              <span dir="ltr" className="font-mono font-black text-[#1E293B] dark:text-[#CBD5E1]">
                {APP_VERSION_TAG}
              </span>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmReset}
        title="إعادة تصفير الأسئلة المحفوظة؟"
        message="متأكد؟ ده هيخلي كل الأسئلة والكلمات القديمة تظهر تاني من الأول."
        confirmLabel="نعم، صفّر"
        cancelLabel="إلغاء"
        onConfirm={() => {
          resetAllUsedItems();
          setUsedCount(0);
          setConfirmReset(false);
          soundManager.play('next');
          setToast('تم تصفير سجل الأسئلة والكلمات بنجاح ✅');
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
};
