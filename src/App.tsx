import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { soundEngine } from './utils/soundEngine';
import { soundManager } from './utils/soundManager';
import { ConfirmModal } from './components/ConfirmModal';
const CustomContentModal = lazy(() => import('./components/CustomContentModal').then((m) => ({ default: m.CustomContentModal })));
import { HomeScreen } from './components/HomeScreen';
const MainHubScreen = lazy(() => import('./components/MainHubScreen').then((m) => ({ default: m.MainHubScreen })));
import { OfflineIndicator } from './components/OfflineIndicator';
import { AVATAR_OPTIONS } from './components/PlayerAvatar';
const PlayerSetupScreen = lazy(() => import('./components/PlayerSetupScreen').then((m) => ({ default: m.PlayerSetupScreen })));
const SettingsModal = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
import { SplashIntro } from './components/SplashIntro';
const ArcadeHubScreen = lazy(() => import('./components/arcade/ArcadeHubScreen').then((m) => ({ default: m.ArcadeHubScreen })));
const ArcadeSetupScreen = lazy(() => import('./components/arcade/ArcadeSetupScreen').then((m) => ({ default: m.ArcadeSetupScreen })));
const BlindHitGame = lazy(() => import('./components/arcade/BlindHitGame').then((m) => ({ default: m.BlindHitGame })));
const ChickenCatchGame = lazy(() => import('./components/arcade/ChickenCatchGame').then((m) => ({ default: m.ChickenCatchGame })));
const BalanceTowerGame = lazy(() => import('./components/arcade/BalanceTowerGame').then((m) => ({ default: m.BalanceTowerGame })));
const FrogFlyCatchGame = lazy(() => import('./components/arcade/FrogFlyCatchGame').then((m) => ({ default: m.FrogFlyCatchGame })));
const HappyBirdsGame = lazy(() => import('./components/arcade/HappyBirdsGame').then((m) => ({ default: m.HappyBirdsGame })));
const KhlawisGame = lazy(() => import('./components/arcade/KhlawisGame').then((m) => ({ default: m.KhlawisGame })));
const KnifeHitGame = lazy(() => import('./components/arcade/KnifeHitGame').then((m) => ({ default: m.KnifeHitGame })));
const PaintFightGame = lazy(() => import('./components/arcade/PaintFightGame').then((m) => ({ default: m.PaintFightGame })));
const RacingGame = lazy(() => import('./components/arcade/RacingGame').then((m) => ({ default: m.RacingGame })));
const SoccerGame = lazy(() => import('./components/arcade/SoccerGame').then((m) => ({ default: m.SoccerGame })));
const StreetSoccerGame = lazy(() => import('./components/arcade/StreetSoccerGame').then((m) => ({ default: m.StreetSoccerGame })));
const StickmanBattleGame = lazy(() => import('./components/arcade/StickmanBattleGame').then((m) => ({ default: m.StickmanBattleGame })));
const TankBattleGame = lazy(() => import('./components/arcade/TankBattleGame').then((m) => ({ default: m.TankBattleGame })));
const YouAndYourLuckGame = lazy(() => import('./components/arcade/YouAndYourLuckGame').then((m) => ({ default: m.YouAndYourLuckGame })));
const BankElHazzGameFlow = lazy(() => import('./components/board/BankElHazzGameFlow').then((m) => ({ default: m.BankElHazzGameFlow })));
const BombGameFlow = lazy(() => import('./components/bomb/BombGameFlow').then((m) => ({ default: m.BombGameFlow })));
const BasraGameFlow = lazy(() => import('./components/cards/BasraGameFlow').then((m) => ({ default: m.BasraGameFlow })));
const SkrewGameFlow = lazy(() => import('./components/cards/SkrewGameFlow').then((m) => ({ default: m.SkrewGameFlow })));
const CourtGameFlow = lazy(() => import('./components/court/CourtGameFlow').then((m) => ({ default: m.CourtGameFlow })));
const DrawGameFlow = lazy(() => import('./components/draw/DrawGameFlow').then((m) => ({ default: m.DrawGameFlow })));
const ClubChainGameFlow = lazy(() => import('./components/football/ClubChainGameFlow').then((m) => ({ default: m.ClubChainGameFlow })));
const FootballAuctionFlow = lazy(() => import('./components/football/FootballAuctionFlow').then((m) => ({ default: m.FootballAuctionFlow })));
const FootballCharadesFlow = lazy(() => import('./components/football/FootballCharadesFlow').then((m) => ({ default: m.FootballCharadesFlow })));
const FootballHubScreen = lazy(() => import('./components/football/FootballHubScreen').then((m) => ({ default: m.FootballHubScreen })));
const FootballPasswordFlow = lazy(() => import('./components/football/FootballPasswordFlow').then((m) => ({ default: m.FootballPasswordFlow })));
const FootballThreeGameFlow = lazy(() => import('./components/football/FootballThreeGameFlow').then((m) => ({ default: m.FootballThreeGameFlow })));
const FootballTicTacToeFlow = lazy(() => import('./components/football/FootballTicTacToeFlow').then((m) => ({ default: m.FootballTicTacToeFlow })));
const PenaltyShootoutFlow = lazy(() => import('./components/football/PenaltyShootoutFlow').then((m) => ({ default: m.PenaltyShootoutFlow })));
const BuzzerQuizGameFlow = lazy(() => import('./components/buzzer/BuzzerQuizGameFlow').then((m) => ({ default: m.BuzzerQuizGameFlow })));
const ForgerGameFlow = lazy(() => import('./components/forger/ForgerGameFlow').then((m) => ({ default: m.ForgerGameFlow })));
const HeadsUpGameFlow = lazy(() => import('./components/headsup/HeadsUpGameFlow').then((m) => ({ default: m.HeadsUpGameFlow })));
const OneInMillionGameFlow = lazy(() => import('./components/million/OneInMillionGameFlow').then((m) => ({ default: m.OneInMillionGameFlow })));
const SpyGameFlow = lazy(() => import('./components/spy/SpyGameFlow').then((m) => ({ default: m.SpyGameFlow })));
const TournamentModeFlow = lazy(() => import('./components/tournament/TournamentModeFlow').then((m) => ({ default: m.TournamentModeFlow })));
const ZoomGameFlow = lazy(() => import('./components/zoom/ZoomGameFlow').then((m) => ({ default: m.ZoomGameFlow })));
import { HomeNavigationProvider } from './contexts/NavigationContext';
import { DEFAULT_FOOTBALL_SETTINGS, FootballGlobalSettings } from './data/footballData';
import { DEFAULT_PLAYER_NAMES, PLAYER_COLOR_CYCLE } from './data/gameData';
import { getCustomTotalCount } from './utils/customContentStorage';
import {
  allowAppExit,
  ensureAppGuardState,
  pushAppGuardState,
  useRootNavigationTrap,
} from './hooks/useNavigationGuard';
import { useWakeLock } from './hooks/useWakeLock';
import {
  ALL_CORNER_SLOTS,
  ARCADE_COLOR_ORDER,
  ArcadeColorId,
  ArcadeDelta,
  ArcadePlayer,
  CornerSlot,
  DEFAULT_ARCADE_PLAYERS,
} from './types/arcade';
import {
  AppScreen,
  ArcadeGameId,
  BannerColor,
  FootballGameId,
  GameId,
  Player,
  RoundDelta,
} from './types/game';
import { resetArcadeSessionStats, resetPartySessionStats } from './utils/sessionStats';
import { useTheme } from './utils/themeManager';

const PLAYERS_STORAGE_KEY = 'bakasa_players_v1';
const ARCADE_PLAYERS_STORAGE_KEY = 'bakasa_arcade_players_v1';
const ARCADE_COUNT_STORAGE_KEY = 'bakasa_arcade_count_v1';
const LAST_GAME_STORAGE_KEY = 'qada_last_game_v1';

const GAME_SCREEN_LABELS: Partial<Record<AppScreen, string>> = {
  SPY_GAME: 'الجاسوس', BOMB_QUESTIONS_GAME: 'أسئلة القنبلة', BOMB_CLASSIC_GAME: 'القنبلة',
  DRAW_GAME: 'رسمة في 10 ثواني', FORGER_GAME: 'المزور', COURT_GAME: 'محكمة الصحاب',
  HEADSUP_GAME: 'بدون كلام', GENERAL_THREE_GAME: 'قول 3 بسرعة',
  GENERAL_CHARADES_GAME: 'خمن الكلمة واوصفها', ZOOM_GAME: 'زووم',
  ONE_IN_MILLION_GAME: '١ في المليون', BUZZER_QUIZ_GAME: 'تحدي الأسئلة',
  SKREW_GAME: 'سكرو', BASRA_GAME: 'بصرة', BANK_EL_HAZZ_GAME: 'بنك الحظ',
  ARCADE_PAINT: 'حرب الرولات', ARCADE_KNIFE: 'تحدي السكاكين', ARCADE_FROG: 'صيد الضفادع',
  ARCADE_BIRDS: 'الطيور الطائرة', ARCADE_RACING: 'سباق العربيات', ARCADE_CHICKEN: 'اصطياد الدجاج',
  ARCADE_SOCCER: 'كرة القدم', ARCADE_STREET_SOCCER: 'كورة الشارع', ARCADE_STICKMAN: 'حرب الستيك مان',
  ARCADE_BALANCE: 'برج التوازن', ARCADE_KHLAWIS: 'خلاويص', ARCADE_LUCK: 'إنت ورزقك',
  ARCADE_TANK: 'حرب الدبابات', ARCADE_BLIND: 'الضرب العمياني',
  FOOTBALL_SPY: 'جاسوس الكورة', FOOTBALL_CHAIN: 'قول اسم لاعب', FOOTBALL_THREE: 'قول 3 لاعيبة بسرعة',
  FOOTBALL_CHARADES: 'خمن اللاعب واوصفه', FOOTBALL_PENALTY: 'ضربات الجزاء',
  FOOTBALL_PASSWORD: 'كلمة السر', FOOTBALL_AUCTION: 'تحدي المزاد', FOOTBALL_TICTACTOE: 'إكس أو الكورة',
};

function createInitialPlayers(): Player[] {
  try {
    const raw = localStorage.getItem(PLAYERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Player[];
      if (Array.isArray(parsed) && parsed.length >= 2 && parsed.length <= 20) {
        const usedColors = new Set<BannerColor>();
        return parsed.map((p, idx) => {
          let color: BannerColor =
            p.color && PLAYER_COLOR_CYCLE.includes(p.color)
              ? p.color
              : PLAYER_COLOR_CYCLE[idx % PLAYER_COLOR_CYCLE.length];
          if (usedColors.has(color)) {
            const available = PLAYER_COLOR_CYCLE.find((c) => !usedColors.has(c));
            if (available) color = available;
          }
          usedColors.add(color);
          const seatSlot =
            p.seatSlot && ALL_CORNER_SLOTS.includes(p.seatSlot)
              ? p.seatSlot
              : idx < 4
                ? ALL_CORNER_SLOTS[idx]
                : undefined;
          return {
            id: typeof p.id === 'string' ? p.id : `p_${idx}_${Date.now()}`,
            name: typeof p.name === 'string' && p.name.trim() ? p.name : `لاعب ${idx + 1}`,
            score: typeof p.score === 'number' && Number.isFinite(p.score) ? p.score : 0,
            avatarId: typeof p.avatarId === 'number' ? Math.abs(p.avatarId) % AVATAR_OPTIONS.length : idx % AVATAR_OPTIONS.length,
            color,
            seatSlot,
          };
        });
      }
    }
  } catch {
    // Fallback to defaults if storage unavailable or corrupted
  }

  return DEFAULT_PLAYER_NAMES.map((name, idx) => ({
    id: `player_${idx + 1}`,
    name,
    score: 0,
    avatarId: idx % AVATAR_OPTIONS.length,
    color: PLAYER_COLOR_CYCLE[idx % PLAYER_COLOR_CYCLE.length],
    seatSlot: idx < 4 ? ALL_CORNER_SLOTS[idx] : undefined,
  }));
}

function createInitialArcadePlayers(): ArcadePlayer[] {
  try {
    const raw = localStorage.getItem(ARCADE_PLAYERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ArcadePlayer[];
      if (Array.isArray(parsed) && parsed.length === 4) {
        const usedColors = new Set<ArcadeColorId>();
        const usedSlots = new Set<CornerSlot>();
        return parsed.map((p, idx) => {
          let colorId: ArcadeColorId =
            p.colorId && ARCADE_COLOR_ORDER.includes(p.colorId)
              ? p.colorId
              : ARCADE_COLOR_ORDER[idx];
          if (usedColors.has(colorId)) {
            colorId = ARCADE_COLOR_ORDER.find((c) => !usedColors.has(c)) ?? ARCADE_COLOR_ORDER[idx];
          }
          usedColors.add(colorId);

          let seatSlot: CornerSlot =
            p.seatSlot && ALL_CORNER_SLOTS.includes(p.seatSlot)
              ? p.seatSlot
              : ALL_CORNER_SLOTS[idx];
          if (usedSlots.has(seatSlot)) {
            seatSlot = ALL_CORNER_SLOTS.find((s) => !usedSlots.has(s)) ?? ALL_CORNER_SLOTS[idx];
          }
          usedSlots.add(seatSlot);

          return {
            id: typeof p.id === 'string' ? p.id : `arc_${idx + 1}`,
            name: typeof p.name === 'string' && p.name.trim() ? p.name : `لاعب ${idx + 1}`,
            colorId,
            score: typeof p.score === 'number' && Number.isFinite(p.score) ? p.score : 0,
            seatSlot,
          };
        });
      }
    }
  } catch {
    // Fallback to default 4 arcade players
  }
  return DEFAULT_ARCADE_PLAYERS;
}

function createInitialArcadeCount(): 2 | 3 | 4 {
  try {
    const raw = Number(localStorage.getItem(ARCADE_COUNT_STORAGE_KEY));
    if (raw === 2 || raw === 3 || raw === 4) return raw;
  } catch {
    // Ignore
  }
  return 4;
}

/**
 * Overlays the shared party roster (names + seats) onto the four arcade
 * slots. Arcade scores/colors stay category-local; identity is shared.
 */
function syncArcadeRoster(arcade: ArcadePlayer[], party: Player[]): ArcadePlayer[] {
  return arcade.map((slot, idx) => {
    const person = party[idx];
    if (!person) return slot;
    return {
      ...slot,
      name: person.name,
      seatSlot: person.seatSlot ?? slot.seatSlot ?? ALL_CORNER_SLOTS[idx],
    };
  });
}

export default function App() {
  useTheme();
  const [showSplash, setShowSplash] = useState(true);
  const [players, setPlayers] = useState<Player[]>(createInitialPlayers);
  // One shared roster: party/football names+seats are canonical for the first
  // four slots, so entering 2D never resets the group to generic names.
  const [arcadePlayers, setArcadePlayers] = useState<ArcadePlayer[]>(() =>
    syncArcadeRoster(createInitialArcadePlayers(), players)
  );
  const [arcadeCount, setArcadeCount] = useState<2 | 3 | 4>(createInitialArcadeCount);
  const [footballSettings, setFootballSettings] = useState<FootballGlobalSettings>(
    DEFAULT_FOOTBALL_SETTINGS
  );
  const [screen, setScreen] = useState<AppScreen>('HOME');
  const [setupReturnTarget, setSetupReturnTarget] = useState<
    | 'HUB'
    | 'FOOTBALL_HUB'
    | 'TOURNAMENT_MODE'
    | 'ARCADE_BALANCE'
    | 'ARCADE_KHLAWIS'
    | 'ARCADE_LUCK'
    | 'ARCADE_BLIND'
  >('HUB');
  const [arcadeSetupReturnTarget, setArcadeSetupReturnTarget] = useState<AppScreen>('ARCADE_HUB');
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showExitAppConfirm, setShowExitAppConfirm] = useState(false);
  const [customTotalCount, setCustomTotalCount] = useState<number>(() => getCustomTotalCount());
  const [lastGameScreen, setLastGameScreen] = useState<AppScreen | null>(() => {
    try {
      const saved = localStorage.getItem(LAST_GAME_STORAGE_KEY) as AppScreen | null;
      return saved && GAME_SCREEN_LABELS[saved] ? saved : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (GAME_SCREEN_LABELS[screen]) {
      setLastGameScreen(screen);
      try {
        localStorage.setItem(LAST_GAME_STORAGE_KEY, screen);
      } catch {
        // Ignore storage failures
      }
    }
  }, [screen]);

  const isGameActive =
    screen !== 'HOME' &&
    screen !== 'SETUP' &&
    screen !== 'HUB' &&
    screen !== 'ARCADE_SETUP' &&
    screen !== 'ARCADE_HUB' &&
    screen !== 'FOOTBALL_HUB';
  useWakeLock(isGameActive);

  useEffect(() => {
    soundManager.setAmbientEnabled(!showSplash);
    return () => {
      soundManager.setAmbientEnabled(false);
    };
  }, [showSplash]);

  const prevScreenRef = useRef<AppScreen>(screen);
  const navigatedViaPopRef = useRef(false);

  useEffect(() => {
    if (prevScreenRef.current !== screen) {
      prevScreenRef.current = screen;
      if (navigatedViaPopRef.current) {
        navigatedViaPopRef.current = false;
      } else {
        pushAppGuardState(screen);
      }
      if (soundEngine.timeSinceLastPlay() > 120) {
        soundEngine.play('whoosh');
      }
    }
  }, [screen]);

  const getPreviousScreen = (current: AppScreen): AppScreen => {
    switch (current) {
      case 'SETUP':
        if (
          setupReturnTarget === 'FOOTBALL_HUB' ||
          setupReturnTarget === 'TOURNAMENT_MODE' ||
          setupReturnTarget === 'ARCADE_BALANCE' ||
          setupReturnTarget === 'ARCADE_KHLAWIS' ||
          setupReturnTarget === 'ARCADE_LUCK' ||
          setupReturnTarget === 'ARCADE_BLIND'
        ) {
          return setupReturnTarget;
        }
        return 'HOME';
      case 'HUB':
        return 'SETUP';
      case 'SPY_GAME':
      case 'BOMB_QUESTIONS_GAME':
      case 'BOMB_CLASSIC_GAME':
      case 'DRAW_GAME':
      case 'FORGER_GAME':
      case 'COURT_GAME':
      case 'HEADSUP_GAME':
      case 'GENERAL_THREE_GAME':
      case 'GENERAL_CHARADES_GAME':
      case 'ZOOM_GAME':
      case 'ONE_IN_MILLION_GAME':
      case 'BUZZER_QUIZ_GAME':
      case 'SKREW_GAME':
      case 'BASRA_GAME':
      case 'BANK_EL_HAZZ_GAME':
        return 'HUB';
      case 'ARCADE_SETUP':
        return 'HOME';
      case 'ARCADE_HUB':
        return 'ARCADE_SETUP';
      case 'ARCADE_PAINT':
      case 'ARCADE_KNIFE':
      case 'ARCADE_FROG':
      case 'ARCADE_BIRDS':
      case 'ARCADE_RACING':
      case 'ARCADE_CHICKEN':
      case 'ARCADE_SOCCER':
      case 'ARCADE_STREET_SOCCER':
      case 'ARCADE_STICKMAN':
      case 'ARCADE_BALANCE':
      case 'ARCADE_KHLAWIS':
      case 'ARCADE_LUCK':
      case 'ARCADE_TANK':
      case 'ARCADE_BLIND':
        return 'ARCADE_HUB';
      case 'FOOTBALL_HUB':
        return 'HOME';
      case 'FOOTBALL_SPY':
      case 'FOOTBALL_CHAIN':
      case 'FOOTBALL_THREE':
      case 'FOOTBALL_CHARADES':
      case 'FOOTBALL_PENALTY':
      case 'FOOTBALL_PASSWORD':
      case 'FOOTBALL_AUCTION':
      case 'FOOTBALL_TICTACTOE':
        return 'FOOTBALL_HUB';
      case 'TOURNAMENT_MODE':
        return 'HOME';
      case 'HOME':
      default:
        return 'HOME';
    }
  };

  useRootNavigationTrap(() => {
    if (showSplash) {
      setShowSplash(false);
      return false;
    }
    if (showExitAppConfirm) {
      soundManager.play('whoosh');
      setShowExitAppConfirm(false);
      return false;
    }
    if (showSettingsModal) {
      soundManager.play('whoosh');
      setShowSettingsModal(false);
      return false;
    }
    if (showCustomModal) {
      soundManager.play('whoosh');
      setShowCustomModal(false);
      setCustomTotalCount(getCustomTotalCount());
      return false;
    }
    if (screen === 'HOME') {
      soundManager.play('whoosh');
      setShowExitAppConfirm(true);
      return false;
    }
    const target = getPreviousScreen(screen);
    soundManager.stopMusic();
    navigatedViaPopRef.current = true;
    setScreen(target);
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(PLAYERS_STORAGE_KEY, JSON.stringify(players));
    } catch {
      // Ignore storage quota errors
    }
  }, [players]);

  useEffect(() => {
    try {
      localStorage.setItem(ARCADE_PLAYERS_STORAGE_KEY, JSON.stringify(arcadePlayers));
    } catch {
      // Ignore storage quota errors
    }
  }, [arcadePlayers]);

  useEffect(() => {
    try {
      localStorage.setItem(ARCADE_COUNT_STORAGE_KEY, String(arcadeCount));
    } catch {
      // Ignore storage quota errors
    }
  }, [arcadeCount]);

  // Party games player handlers
  const handleAddPlayer = (name: string) => {
    setPlayers((prev) => {
      if (prev.length >= 20) return prev;
      const nextIdx = prev.length;
      const usedAvatars = new Set(prev.map((p) => p.avatarId));
      let avatarId = nextIdx % AVATAR_OPTIONS.length;
      for (let i = 0; i < AVATAR_OPTIONS.length; i++) {
        if (!usedAvatars.has(i)) {
          avatarId = i;
          break;
        }
      }
      const usedColors = new Set(prev.map((p) => p.color));
      const uniqueColor =
        PLAYER_COLOR_CYCLE.find((c) => !usedColors.has(c)) ??
        PLAYER_COLOR_CYCLE[nextIdx % PLAYER_COLOR_CYCLE.length];
      const next = [
        ...prev,
        {
          id: `player_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          score: 0,
          avatarId,
          color: uniqueColor,
        },
      ];
      setArcadePlayers((arc) => syncArcadeRoster(arc, next));
      return next;
    });
  };

  const handleUpdatePlayerName = (id: string, name: string) => {
    const idx = players.findIndex((p) => p.id === id);
    if (idx >= 0 && idx < 4) {
      setArcadePlayers((arc) => arc.map((a, i) => (i === idx ? { ...a, name } : a)));
    }
    setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
  };

  const handleUpdatePlayerAppearance = (id: string, avatarId: number, color: BannerColor) => {
    setPlayers((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target) return prev;
      const oldColor = target.color;
      return prev.map((p) => {
        if (p.id === id) return { ...p, avatarId, color };
        if (color !== oldColor && p.color === color) return { ...p, color: oldColor };
        return p;
      });
    });
  };

  const handleRemovePlayer = (id: string) => {
    setPlayers((prev) => {
      if (prev.length <= 2) return prev;
      const next = prev.filter((p) => p.id !== id);
      // Keep 2D names/seats following the group after a removal shifts slots.
      setArcadePlayers((arc) => syncArcadeRoster(arc, next));
      return next;
    });
  };

  const handleResetScores = () => {
    resetPartySessionStats();
    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })));
  };

  const handleApplyDeltas = (deltas: RoundDelta[]) => {
    const deltaMap = new Map(deltas.map((d) => [d.playerId, d.delta]));
    setPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        score: p.score + (deltaMap.get(p.id) ?? 0),
      }))
    );
  };

  const handleSelectGame = (gameId: GameId) => {
    if (gameId === 'spy') {
      setScreen('SPY_GAME');
    } else if (gameId === 'bomb_questions') {
      setScreen('BOMB_QUESTIONS_GAME');
    } else if (gameId === 'bomb_classic') {
      setScreen('BOMB_CLASSIC_GAME');
    } else if (gameId === 'draw') {
      setScreen('DRAW_GAME');
    } else if (gameId === 'forger') {
      setScreen('FORGER_GAME');
    } else if (gameId === 'court') {
      setScreen('COURT_GAME');
    } else if (gameId === 'headsup') {
      setScreen('HEADSUP_GAME');
    } else if (gameId === 'general_three') {
      setScreen('GENERAL_THREE_GAME');
    } else if (gameId === 'general_charades') {
      setScreen('GENERAL_CHARADES_GAME');
    } else if (gameId === 'zoom') {
      setScreen('ZOOM_GAME');
    } else if (gameId === 'one_in_million') {
      setScreen('ONE_IN_MILLION_GAME');
    } else if (gameId === 'buzzer_quiz') {
      setScreen('BUZZER_QUIZ_GAME');
    } else if (gameId === 'skrew') {
      setScreen('SKREW_GAME');
    } else if (gameId === 'basra') {
      setScreen('BASRA_GAME');
    } else if (gameId === 'bank_el_hazz') {
      setScreen('BANK_EL_HAZZ_GAME');
    }
  };

  // 2D Arcade handlers
  const handleUpdateArcadeName = (id: string, name: string) => {
    const idx = arcadePlayers.findIndex((p) => p.id === id);
    if (idx >= 0) {
      setPlayers((party) => party.map((p, i) => (i === idx ? { ...p, name } : p)));
    }
    setArcadePlayers((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
  };

  const handleSelectArcadeColor = (playerId: string, colorId: ArcadeColorId) => {
    setArcadePlayers((prev) => {
      const target = prev.find((p) => p.id === playerId);
      if (!target || target.colorId === colorId) return prev;
      const oldColor = target.colorId;
      return prev.map((p) => {
        if (p.id === playerId) return { ...p, colorId };
        if (p.colorId === colorId) return { ...p, colorId: oldColor };
        return p;
      });
    });
  };

  const handleAssignArcadeSeat = (playerId: string, targetSlot: CornerSlot) => {
    setArcadePlayers((prev) => {
      const targetIdx = prev.findIndex((p) => p.id === playerId);
      if (targetIdx === -1) return prev;
      const currentSlot = prev[targetIdx].seatSlot ?? ALL_CORNER_SLOTS[targetIdx];
      if (currentSlot === targetSlot) return prev;

      const occupantIdx = prev.findIndex(
        (p, idx) => idx !== targetIdx && (p.seatSlot ?? ALL_CORNER_SLOTS[idx]) === targetSlot
      );

      setPlayers((party) =>
        party.map((p, idx) => {
          if (idx === targetIdx) return { ...p, seatSlot: targetSlot };
          if (idx === occupantIdx) return { ...p, seatSlot: currentSlot };
          return p;
        })
      );
      return prev.map((p, idx) => {
        if (idx === targetIdx) return { ...p, seatSlot: targetSlot };
        if (idx === occupantIdx) return { ...p, seatSlot: currentSlot };
        return p;
      });
    });
  };

  const handleResetArcadeScores = () => {
    resetArcadeSessionStats();
    setArcadePlayers((prev) => prev.map((p) => ({ ...p, score: 0 })));
  };

  const handleApplyArcadeDeltas = (deltas: ArcadeDelta[]) => {
    const deltaMap = new Map(deltas.map((d) => [d.playerId, d.delta]));
    setArcadePlayers((prev) =>
      prev.map((p) => ({
        ...p,
        score: p.score + (deltaMap.get(p.id) ?? 0),
      }))
    );
  };

  const handleSelectArcadeGame = (gameId: ArcadeGameId) => {
    if (gameId === 'paint') setScreen('ARCADE_PAINT');
    else if (gameId === 'knife') setScreen('ARCADE_KNIFE');
    else if (gameId === 'frog') setScreen('ARCADE_FROG');
    else if (gameId === 'birds') setScreen('ARCADE_BIRDS');
    else if (gameId === 'racing') setScreen('ARCADE_RACING');
    else if (gameId === 'chicken') setScreen('ARCADE_CHICKEN');
    else if (gameId === 'soccer') setScreen('ARCADE_SOCCER');
    else if (gameId === 'street_soccer') setScreen('ARCADE_STREET_SOCCER');
    else if (gameId === 'stickman') setScreen('ARCADE_STICKMAN');
    else if (gameId === 'balance') setScreen('ARCADE_BALANCE');
    else if (gameId === 'khlawis') setScreen('ARCADE_KHLAWIS');
    else if (gameId === 'luck') setScreen('ARCADE_LUCK');
    else if (gameId === 'tank') setScreen('ARCADE_TANK');
    else if (gameId === 'blind') setScreen('ARCADE_BLIND');
  };

  const handleSelectFootballGame = (gameId: FootballGameId) => {
    if (gameId === 'football_spy') setScreen('FOOTBALL_SPY');
    else if (gameId === 'football_password') setScreen('FOOTBALL_PASSWORD');
    else if (gameId === 'football_chain') setScreen('FOOTBALL_CHAIN');
    else if (gameId === 'football_three') setScreen('FOOTBALL_THREE');
    else if (gameId === 'football_charades') setScreen('FOOTBALL_CHARADES');
    else if (gameId === 'football_penalty') setScreen('FOOTBALL_PENALTY');
    else if (gameId === 'football_auction') setScreen('FOOTBALL_AUCTION');
    else if (gameId === 'football_tictactoe') setScreen('FOOTBALL_TICTACTOE');
  };

  const activeArcadePlayers = arcadePlayers.slice(0, arcadeCount);

  return (
    <HomeNavigationProvider
      onGoHome={() => setScreen('HOME')}
      onOpenSettings={() => setShowSettingsModal(true)}
    >
      <div dir="rtl" className="min-h-screen w-full bakasa-bg text-[#1E293B] dark:text-[#F8FAFC] overflow-x-hidden">
        {showSplash && <SplashIntro onComplete={() => setShowSplash(false)} />}

        <div key={screen} className="animate-screen-in min-h-screen w-full">
        <Suspense fallback={<div className="min-h-[100dvh] w-full flex items-center justify-center text-base font-black text-[#64748B] dark:text-[#94A3B8]">بنجهّز اللعبة… 🎲</div>}>
      {screen === 'HOME' && (
        <HomeScreen
          playerCount={players.length}
          arcadePlayerCount={arcadeCount}
          customTotalCount={customTotalCount}
          onStartPlay={() => {
            setSetupReturnTarget('HUB');
            setScreen('SETUP');
          }}
          onStartArcade={() => {
            setArcadeSetupReturnTarget('ARCADE_HUB');
            setScreen('ARCADE_SETUP');
          }}
          onStartFootball={() => setScreen('FOOTBALL_HUB')}
          onStartTournament={() => setScreen('TOURNAMENT_MODE')}
          lastGameLabel={lastGameScreen ? GAME_SCREEN_LABELS[lastGameScreen] : undefined}
          onResumeLastGame={lastGameScreen ? () => setScreen(lastGameScreen) : undefined}
          onOpenCustomContent={() => setShowCustomModal(true)}
          onOpenSettings={() => setShowSettingsModal(true)}
        />
      )}

      {screen === 'SETUP' && (
        <PlayerSetupScreen
          players={players}
          onAddPlayer={handleAddPlayer}
          onUpdatePlayerName={handleUpdatePlayerName}
          onUpdatePlayerAppearance={handleUpdatePlayerAppearance}
          onRemovePlayer={handleRemovePlayer}
          onResetScores={handleResetScores}
          onContinue={() => setScreen(setupReturnTarget)}
          onBackToHome={() =>
            setScreen(
              setupReturnTarget === 'FOOTBALL_HUB'
                ? 'FOOTBALL_HUB'
                : setupReturnTarget === 'TOURNAMENT_MODE'
                  ? 'TOURNAMENT_MODE'
                  : setupReturnTarget === 'ARCADE_BALANCE'
                    ? 'ARCADE_BALANCE'
                    : setupReturnTarget === 'ARCADE_KHLAWIS'
                      ? 'ARCADE_KHLAWIS'
                      : setupReturnTarget === 'ARCADE_LUCK'
                        ? 'ARCADE_LUCK'
                        : setupReturnTarget === 'ARCADE_BLIND'
                          ? 'ARCADE_BLIND'
                          : 'HOME'
            )
          }
        />
      )}

      {screen === 'HUB' && (
        <MainHubScreen
          players={players}
          onSelectGame={handleSelectGame}
          onEditPlayers={() => {
            setSetupReturnTarget('HUB');
            setScreen('SETUP');
          }}
        />
      )}

      {screen === 'SPY_GAME' && (
        <SpyGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'BOMB_QUESTIONS_GAME' && (
        <BombGameFlow
          mode="questions"
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'BOMB_CLASSIC_GAME' && (
        <BombGameFlow
          mode="classic"
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'DRAW_GAME' && (
        <DrawGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'FORGER_GAME' && (
        <ForgerGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'COURT_GAME' && (
        <CourtGameFlow
          players={players}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'HEADSUP_GAME' && (
        <HeadsUpGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'GENERAL_THREE_GAME' && (
        <FootballThreeGameFlow
          variant="general"
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'GENERAL_CHARADES_GAME' && (
        <FootballCharadesFlow
          variant="general"
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'ZOOM_GAME' && (
        <ZoomGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'ONE_IN_MILLION_GAME' && (
        <OneInMillionGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'BUZZER_QUIZ_GAME' && (
        <BuzzerQuizGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'SKREW_GAME' && (
        <SkrewGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'BASRA_GAME' && (
        <BasraGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {screen === 'BANK_EL_HAZZ_GAME' && (
        <BankElHazzGameFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('HUB')}
        />
      )}

      {/* 2D Arcade Section */}
      {screen === 'ARCADE_SETUP' && (
        <ArcadeSetupScreen
          players={arcadePlayers}
          playerCount={arcadeCount}
          onChangePlayerCount={setArcadeCount}
          onUpdatePlayerName={handleUpdateArcadeName}
          onSelectPlayerColor={handleSelectArcadeColor}
          onAssignSeat={handleAssignArcadeSeat}
          onResetScores={handleResetArcadeScores}
          onContinue={() => setScreen(arcadeSetupReturnTarget)}
          onBackToHome={() =>
            setScreen(arcadeSetupReturnTarget === 'ARCADE_HUB' ? 'HOME' : arcadeSetupReturnTarget)
          }
        />
      )}

      {screen === 'ARCADE_HUB' && (
        <ArcadeHubScreen
          players={activeArcadePlayers}
          onSelectGame={handleSelectArcadeGame}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_HUB');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_PAINT' && (
        <PaintFightGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_PAINT');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_KNIFE' && (
        <KnifeHitGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_KNIFE');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_FROG' && (
        <FrogFlyCatchGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_FROG');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_BIRDS' && (
        <HappyBirdsGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_BIRDS');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_RACING' && (
        <RacingGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_RACING');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_CHICKEN' && (
        <ChickenCatchGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_CHICKEN');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_SOCCER' && (
        <SoccerGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_SOCCER');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_STREET_SOCCER' && (
        <StreetSoccerGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_STREET_SOCCER');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_STICKMAN' && (
        <StickmanBattleGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_STICKMAN');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_BALANCE' && (
        <BalanceTowerGame
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onEditPlayers={() => {
            setSetupReturnTarget('ARCADE_BALANCE');
            setScreen('SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_KHLAWIS' && (
        <KhlawisGame
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onEditPlayers={() => {
            setSetupReturnTarget('ARCADE_KHLAWIS');
            setScreen('SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_LUCK' && (
        <YouAndYourLuckGame
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onEditPlayers={() => {
            setSetupReturnTarget('ARCADE_LUCK');
            setScreen('SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_TANK' && (
        <TankBattleGame
          players={activeArcadePlayers}
          onApplyDeltas={handleApplyArcadeDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onUpdatePlayerName={handleUpdateArcadeName}
          onAssignSeat={handleAssignArcadeSeat}
          onEditPlayers={() => {
            setArcadeSetupReturnTarget('ARCADE_TANK');
            setScreen('ARCADE_SETUP');
          }}
        />
      )}

      {screen === 'ARCADE_BLIND' && (
        <BlindHitGame
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToArcadeHub={() => setScreen('ARCADE_HUB')}
          onEditPlayers={() => {
            setSetupReturnTarget('ARCADE_BLIND');
            setScreen('SETUP');
          }}
        />
      )}

      {/* Football Corner (قعدة اللاعيبة) */}
      {screen === 'FOOTBALL_HUB' && (
        <FootballHubScreen
          players={players}
          settings={footballSettings}
          onChangeSettings={setFootballSettings}
          onSelectGame={handleSelectFootballGame}
          onEditPlayers={() => {
            setSetupReturnTarget('FOOTBALL_HUB');
            setScreen('SETUP');
          }}
          onBackToHome={() => setScreen('HOME')}
        />
      )}

      {screen === 'FOOTBALL_SPY' && (
        <SpyGameFlow
          variant="football"
          players={players}
          footballSettings={footballSettings}
          onUpdateFootballSettings={setFootballSettings}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('FOOTBALL_HUB')}
        />
      )}

      {screen === 'FOOTBALL_PASSWORD' && (
        <FootballPasswordFlow
          players={players}
          initialSettings={footballSettings}
          onUpdateSettings={setFootballSettings}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('FOOTBALL_HUB')}
        />
      )}

      {screen === 'FOOTBALL_CHAIN' && (
        <ClubChainGameFlow
          players={players}
          initialSettings={footballSettings}
          onUpdateSettings={setFootballSettings}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('FOOTBALL_HUB')}
        />
      )}

      {screen === 'FOOTBALL_THREE' && (
        <FootballThreeGameFlow
          players={players}
          initialSettings={footballSettings}
          onUpdateSettings={setFootballSettings}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('FOOTBALL_HUB')}
        />
      )}

      {screen === 'FOOTBALL_CHARADES' && (
        <FootballCharadesFlow
          players={players}
          initialSettings={footballSettings}
          onUpdateSettings={setFootballSettings}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('FOOTBALL_HUB')}
        />
      )}

      {screen === 'FOOTBALL_PENALTY' && (
        <PenaltyShootoutFlow
          players={players}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('FOOTBALL_HUB')}
        />
      )}

      {screen === 'FOOTBALL_AUCTION' && (
        <FootballAuctionFlow
          players={players}
          initialSettings={footballSettings}
          onUpdateSettings={setFootballSettings}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('FOOTBALL_HUB')}
        />
      )}

      {screen === 'FOOTBALL_TICTACTOE' && (
        <FootballTicTacToeFlow
          players={players}
          initialSettings={footballSettings}
          onUpdateSettings={setFootballSettings}
          onApplyDeltas={handleApplyDeltas}
          onExitToHub={() => setScreen('FOOTBALL_HUB')}
        />
      )}

      {screen === 'TOURNAMENT_MODE' && (
        <TournamentModeFlow
          players={players}
          footballSettings={footballSettings}
          onUpdateFootballSettings={setFootballSettings}
          onEditPlayers={() => {
            setSetupReturnTarget('TOURNAMENT_MODE');
            setScreen('SETUP');
          }}
          onExitToHome={() => setScreen('HOME')}
        />
      )}
        </Suspense>
        </div>

      <Suspense fallback={null}>
      <CustomContentModal
        open={showCustomModal}
        onClose={() => {
          setShowCustomModal(false);
          setCustomTotalCount(getCustomTotalCount());
        }}
      />

      <SettingsModal
        open={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        onOpenPlayerSetup={() => {
          setSetupReturnTarget('HUB');
          setScreen('SETUP');
        }}
      />
      </Suspense>

      <ConfirmModal
        open={showExitAppConfirm}
        title="متأكد إنك عايز تقفل قعدة الشلة؟"
        message="ممكن تكمل القعدة واللعب مع الشلة أو تخرج من التطبيق."
        cancelLabel="كمل لعب"
        confirmLabel="خروج"
        onCancel={() => {
          ensureAppGuardState('HOME');
          setShowExitAppConfirm(false);
        }}
        onConfirm={() => {
          setShowExitAppConfirm(false);
          allowAppExit();
        }}
      />

      <OfflineIndicator />
      </div>
    </HomeNavigationProvider>
  );
}
