import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Hand,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { BANNER_COLOR_CLASSES } from '../../data/gameData';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { Player, RoundDelta } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { GameFX } from '../../utils/gameFX';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { ConfirmModal } from '../ConfirmModal';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { PlayerAvatar } from '../PlayerAvatar';
import { SubtleConfettiBurst } from '../SubtleConfettiBurst';
import { TopBar } from '../TopBar';
import {
  SkrewBoxHeaderSvg,
  SkrewCardBackSvg,
  SkrewCardFaceSvg,
  SkrewCardKind,
} from './SkrewCardGraphic';

interface SkrewGameFlowProps {
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

interface SkrewCard {
  id: string;
  kind: SkrewCardKind;
  numberValue?: number;
  points: number;
  matchKey: string;
  label: string;
  powerText?: string;
}

type SkrewPhase =
  | 'READY'
  | 'PASS_INITIAL_PEEK'
  | 'INITIAL_PEEK'
  | 'PASS_TURN'
  | 'PLAYER_TURN'
  | 'DRAWN_DECISION'
  | 'POWER_OWN_PEEK'
  | 'POWER_OPP_PEEK'
  | 'POWER_BLIND_SWAP'
  | 'POWER_QUEEN_PEEK'
  | 'POWER_QUEEN_SWAP'
  | 'POWER_KAAB_DAYER'
  | 'POWER_BASRA_DISCARD'
  | 'POWER_ALA_KEFAK'
  | 'QUICK_MATCH_SELECT_CARD'
  | 'FINAL_REVEAL'
  | 'LEADERBOARD';

function createSkrewDeck(): SkrewCard[] {
  const deck: SkrewCard[] = [];
  let seq = 0;
  const uid = (tag: string) => `${tag}_${++seq}_${Math.random().toString(36).slice(2, 6)}`;

  // Number cards 1..10 (4 copies of 1..6, 3 copies of 7..10)
  for (let n = 1; n <= 10; n++) {
    const copies = n <= 6 ? 4 : 3;
    for (let c = 0; c < copies; c++) {
      deck.push({
        id: uid(`num_${n}`),
        kind: 'number',
        numberValue: n,
        points: n,
        matchKey: `num_${n}`,
        label: `رقم ${formatNumber(n)}`,
      });
    }
  }

  // Green -1 cards (4 copies)
  for (let c = 0; c < 4; c++) {
    deck.push({
      id: uid('minus1'),
      kind: 'minus1',
      points: -1,
      matchKey: 'minus1',
      label: '-1 نقطة',
    });
  }

  // Red Skrew 0 cards (3 copies)
  for (let c = 0; c < 3; c++) {
    deck.push({
      id: uid('skrew0'),
      kind: 'skrew0',
      points: 0,
      matchKey: 'skrew0',
      label: 'سكرو (0)',
    });
  }

  // Red +20 penalty cards (3 copies)
  for (let c = 0; c < 3; c++) {
    deck.push({
      id: uid('plus20'),
      kind: 'plus20',
      points: 20,
      matchKey: 'plus20',
      label: '+20 عقاب',
    });
  }

  // Authentic Egyptian Action cards (value 10)
  const actionDefs: Array<{
    kind: SkrewCardKind;
    count: number;
    label: string;
    powerText: string;
  }> = [
    { kind: 'peek_own', count: 3, label: 'بص في ورقتك', powerText: 'بص في ورقتك' },
    { kind: 'peek_opp', count: 3, label: 'بص في ورقة غيرك', powerText: 'بص في ورقة غيرك' },
    { kind: 'see_and_swap', count: 3, label: 'خد وهات', powerText: 'بص على كارت وبدّله' },
    { kind: 'kaab_dayer', count: 2, label: 'كعب داير', powerText: 'كارت من كل خصم' },
    { kind: 'basra_discard', count: 2, label: 'بصرة', powerText: 'تخلّص من كارت ليك' },
    { kind: 'harami', count: 1, label: 'الحرامي', powerText: 'بدّل كارت عمياني' },
    { kind: 'ala_kefak', count: 2, label: 'على كيفك', powerText: 'اختار أي ميزة!' },
  ];

  for (const def of actionDefs) {
    for (let c = 0; c < def.count; c++) {
      deck.push({
        id: uid(def.kind),
        kind: def.kind,
        points: 10,
        matchKey: def.kind,
        label: def.label,
        powerText: def.powerText,
      });
    }
  }

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

interface SkrewCardViewProps {
  card?: SkrewCard | null;
  faceUp: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  badgeText?: string;
  dealDelayMs?: number;
  onClick?: () => void;
  disabled?: boolean;
}

const SkrewCardView: React.FC<SkrewCardViewProps> = ({
  card,
  faceUp,
  size = 'md',
  highlighted = false,
  badgeText,
  dealDelayMs,
  onClick,
  disabled = false,
}) => {
  const dims =
    size === 'xs'
      ? 'w-[40px] h-[56px] rounded-lg'
      : size === 'sm'
        ? 'w-[54px] h-[78px] rounded-xl'
        : size === 'lg'
          ? 'w-[104px] h-[148px] rounded-2xl'
          : 'w-[72px] h-[102px] rounded-xl';

  if (!card) {
    return (
      <div
        className={`${dims} border-2 border-dashed border-purple-300/60 bg-slate-200/40 dark:bg-slate-800/40 flex items-center justify-center text-[11px] font-bold text-slate-400`}
      >
        فاضي
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || !onClick}
      onClick={onClick}
      style={dealDelayMs !== undefined ? { animationDelay: `${dealDelayMs}ms` } : undefined}
      className={`relative qada-flip-card ${dims} shrink-0 select-none ${
        dealDelayMs !== undefined ? 'animate-card-deal' : ''
      } ${
        onClick && !disabled ? 'cursor-pointer active:scale-95 transition-transform' : 'cursor-default'
      } ${
        highlighted
          ? 'ring-3 ring-[#F59E0B] ring-offset-2 ring-offset-white dark:ring-offset-slate-900 scale-[1.03]'
          : ''
      }`}
      aria-label={faceUp ? card.label : 'كارت مقلوب'}
    >
      <div className={`qada-flip-inner ${faceUp ? 'is-face-up' : ''}`}>
        {/* Card Back (0deg) */}
        <div className="qada-flip-face rounded-[inherit] overflow-hidden shadow-md">
          <SkrewCardBackSvg className="w-full h-full block" />
        </div>

        {/* Card Front (180deg) */}
        <div className="qada-flip-face qada-flip-face--front rounded-[inherit] overflow-hidden shadow-md">
          <SkrewCardFaceSvg
            card={{
              kind: card.kind,
              numberValue: card.numberValue,
              points: card.points,
              title: card.label,
            }}
            className="w-full h-full block"
          />
        </div>
      </div>

      {badgeText && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#F59E0B] text-[#1E293B] border border-white px-2 py-0.5 text-[10px] font-black whitespace-nowrap shadow">
          {badgeText}
        </span>
      )}
    </button>
  );
};

export const SkrewGameFlow: React.FC<SkrewGameFlowProps> = ({
  players,
  onApplyDeltas,
  onExitToHub,
  onTournamentFinish,
}) => {
  const guard = useTapGuard(300);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    players.slice(0, 6).map((p) => p.id)
  );
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => players.some((p) => p.id === id));
      return valid.length >= 2 ? valid.slice(0, 6) : players.slice(0, 6).map((p) => p.id);
    });
  }, [players]);

  const activePlayers = useMemo(() => {
    const picked = players.filter((p) => selectedIds.includes(p.id));
    return picked.length >= 2 ? picked.slice(0, 6) : players.slice(0, 6);
  }, [players, selectedIds]);

  const [phase, setPhase] = useState<SkrewPhase>('READY');
  const [deck, setDeck] = useState<SkrewCard[]>([]);
  const [discardPile, setDiscardPile] = useState<SkrewCard[]>([]);
  const [hands, setHands] = useState<Record<string, SkrewCard[]>>({});
  const [turnIdx, setTurnIdx] = useState<number>(0);
  const [initialPeekIdx, setInitialPeekIdx] = useState<number>(0);
  const [peekTimerSec, setPeekTimerSec] = useState<number>(4);

  const [drawnCard, setDrawnCard] = useState<SkrewCard | null>(null);
  const [skrewCallerId, setSkrewCallerId] = useState<string | null>(null);
  const [turnsLeftAfterSkrew, setTurnsLeftAfterSkrew] = useState<number>(0);
  const [tempPeekTarget, setTempPeekTarget] = useState<{
    playerId: string;
    cardIdx: number;
  } | null>(null);
  const [kaabRevealedTargets, setKaabRevealedTargets] = useState<
    Array<{ playerId: string; cardIdx: number }>
  >([]);
  const [blindSwapOwnIdx, setBlindSwapOwnIdx] = useState<number | null>(null);
  const [quickMatchPlayerId, setQuickMatchPlayerId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string>('');
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [roundHeadline, setRoundHeadline] = useState<string>('');
  const [skrewBanner, setSkrewBanner] = useState<string | null>(null);
  const [swapBanner, setSwapBanner] = useState<{ key: number; text: string } | null>(null);

  const peekTimeoutRef = useRef<number | null>(null);
  const overlayTimerRef = useRef<number | null>(null);
  const clearPeekTimer = useCallback(() => {
    if (peekTimeoutRef.current !== null) {
      window.clearTimeout(peekTimeoutRef.current);
      peekTimeoutRef.current = null;
    }
  }, []);
  useEffect(() => {
    return () => {
      clearPeekTimer();
      if (overlayTimerRef.current !== null) {
        window.clearTimeout(overlayTimerRef.current);
      }
    };
  }, [clearPeekTimer]);

  const triggerSwapBanner = useCallback((text: string) => {
    setSwapBanner({ key: Date.now(), text });
    if (overlayTimerRef.current !== null) {
      window.clearTimeout(overlayTimerRef.current);
    }
    overlayTimerRef.current = window.setTimeout(() => {
      setSwapBanner(null);
      setSkrewBanner(null);
    }, 950);
  }, []);

  const isRoundInProgress =
    phase !== 'READY' && phase !== 'FINAL_REVEAL' && phase !== 'LEADERBOARD';
  useNavigationGuard(isRoundInProgress, () => setShowExitConfirm(true));

  const startNewGame = () => {
    soundManager.unlock();
    clearPeekTimer();
    const freshDeck = createSkrewDeck();
    const dealt: Record<string, SkrewCard[]> = {};
    let cursor = 0;
    activePlayers.forEach((p) => {
      dealt[p.id] = freshDeck.slice(cursor, cursor + 4);
      cursor += 4;
    });
    const firstDiscard = freshDeck[cursor];
    const remainingDeck = freshDeck.slice(cursor + 1);

    setHands(dealt);
    setDiscardPile([firstDiscard]);
    setDeck(remainingDeck);
    setInitialPeekIdx(0);
    setTurnIdx(0);
    setSkrewCallerId(null);
    setTurnsLeftAfterSkrew(0);
    setDrawnCard(null);
    setTempPeekTarget(null);
    setKaabRevealedTargets([]);
    setBlindSwapOwnIdx(null);
    setActionMessage('');
    GameFX.play('cardFlip');
    setPhase('PASS_INITIAL_PEEK');
  };

  // Initial 4-second peek countdown
  useEffect(() => {
    if (phase !== 'INITIAL_PEEK') return;
    setPeekTimerSec(4);
    const interval = window.setInterval(() => {
      setPeekTimerSec((s) => {
        if (s <= 1) {
          window.clearInterval(interval);
          if (initialPeekIdx + 1 < activePlayers.length) {
            setInitialPeekIdx((i) => i + 1);
            setPhase('PASS_INITIAL_PEEK');
          } else {
            setPhase('PASS_TURN');
          }
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activePlayers.length, initialPeekIdx, phase]);

  // Refill deck if empty
  const ensureDeckHasCard = (currDeck: SkrewCard[], currDiscard: SkrewCard[]) => {
    if (currDeck.length > 0) return { nextDeck: currDeck, nextDiscard: currDiscard };
    if (currDiscard.length <= 1) return { nextDeck: createSkrewDeck(), nextDiscard: currDiscard };
    const top = currDiscard[currDiscard.length - 1];
    const recycled = [...currDiscard.slice(0, -1)];
    for (let i = recycled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [recycled[i], recycled[j]] = [recycled[j], recycled[i]];
    }
    return { nextDeck: recycled, nextDiscard: [top] };
  };

  const computeAndEnterReveal = useCallback(
    (finalHands: Record<string, SkrewCard[]>, headlinePrefix?: string) => {
      clearPeekTimer();
      GameFX.play('victoryFanfare');
      const totals = activePlayers.map((p) => {
        const cards = finalHands[p.id] ?? [];
        const sum = cards.reduce((acc, c) => acc + c.points, 0);
        return { player: p, sum };
      });
      const minScore = Math.min(...totals.map((t) => t.sum));
      const winners = totals.filter((t) => t.sum === minScore);
      const sorted = [...totals].sort((a, b) => a.sum - b.sum);
      const secondScore = sorted.find((t) => t.sum > minScore)?.sum;

      const deltas: RoundDelta[] = players.map((p) => {
        const match = totals.find((t) => t.player.id === p.id);
        if (!match) return { playerId: p.id, delta: 0 };
        if (match.sum === minScore) return { playerId: p.id, delta: 5 };
        if (activePlayers.length >= 3 && secondScore !== undefined && match.sum === secondScore) {
          return { playerId: p.id, delta: 2 };
        }
        return { playerId: p.id, delta: 0 };
      });
      onApplyDeltas(deltas);
      setRoundDeltas(deltas);

      const winnerNames = winners.map((w) => w.player.name).join(' و ');
      setRoundHeadline(
        `${headlinePrefix ? headlinePrefix + ' · ' : ''}👑 ${winnerNames} كسب السكرو بأقل مجموع (${formatNumber(minScore)} نقطة)!`
      );
      setPhase('FINAL_REVEAL');
    },
    [activePlayers, clearPeekTimer, onApplyDeltas, players]
  );

  const advanceTurn = useCallback(
    (latestHands: Record<string, SkrewCard[]>) => {
      clearPeekTimer();
      setDrawnCard(null);
      setTempPeekTarget(null);
      setKaabRevealedTargets([]);
      setBlindSwapOwnIdx(null);

      // If any player emptied all their cards, instant finish!
      const emptyPlayer = activePlayers.find((p) => (latestHands[p.id]?.length ?? 0) === 0);
      if (emptyPlayer) {
        computeAndEnterReveal(latestHands, `${emptyPlayer.name} خلّص كل كروته!`);
        return;
      }

      if (skrewCallerId) {
        const remaining = turnsLeftAfterSkrew - 1;
        if (remaining <= 0) {
          computeAndEnterReveal(latestHands, 'انتهت اللفة الأخيرة بعد السكرو!');
          return;
        }
        setTurnsLeftAfterSkrew(remaining);
      }

      setTurnIdx((idx) => (idx + 1) % activePlayers.length);
      setPhase('PASS_TURN');
    },
    [activePlayers, clearPeekTimer, computeAndEnterReveal, skrewCallerId, turnsLeftAfterSkrew]
  );

  const currentPlayer = activePlayers[turnIdx % activePlayers.length];
  const topDiscard = discardPile[discardPile.length - 1] ?? null;

  // Draw from Deck
  const handleDrawFromDeck = () => {
    const { nextDeck, nextDiscard } = ensureDeckHasCard(deck, discardPile);
    const card = nextDeck[0];
    setDeck(nextDeck.slice(1));
    setDiscardPile(nextDiscard);
    setDrawnCard(card);
    setActionMessage('');
    GameFX.play('cardFlip');
    setPhase('DRAWN_DECISION');
  };

  // Take Top Discard or Drawn card and swap with own card
  const handleSwapDrawnWithOwn = (ownIdx: number, cardToInsert: SkrewCard, fromDiscard: boolean) => {
    const hand = [...(hands[currentPlayer.id] ?? [])];
    const replaced = hand[ownIdx];
    hand[ownIdx] = cardToInsert;
    const nextHands = { ...hands, [currentPlayer.id]: hand };
    setHands(nextHands);

    if (fromDiscard) {
      setDiscardPile((prev) => [...prev.slice(0, -1), replaced]);
    } else {
      setDiscardPile((prev) => [...prev, replaced]);
    }

    GameFX.play('cardFlip');
    triggerHaptic(18);
    triggerSwapBanner(`🔄 تم التبديل بـ ${cardToInsert.label}!`);
    setActionMessage(`تم استبدال الكارت بـ ${replaced.label}`);
    advanceTurn(nextHands);
  };

  const triggerActionPower = (kind: SkrewCardKind) => {
    if (kind === 'peek_own') {
      setActionMessage('👀 بص في ورقتك: اختار كارت من كروتك تحت تشوفه!');
      setPhase('POWER_OWN_PEEK');
    } else if (kind === 'peek_opp') {
      setActionMessage('🔍 بص في ورقة غيرك: اختار كارت من عند أي خصم فوق تشوفه!');
      setPhase('POWER_OPP_PEEK');
    } else if (kind === 'see_and_swap') {
      setActionMessage('🔄 خد وهات: اختار كارت خصم تبص عليه وتقرر تبدّله بكارت من عندك!');
      setPhase('POWER_QUEEN_PEEK');
    } else if (kind === 'kaab_dayer') {
      setKaabRevealedTargets([]);
      setActionMessage('🌀 كعب داير: اختار كارت واحد من كل خصم حوالين الترابيزة تشوفه!');
      setPhase('POWER_KAAB_DAYER');
    } else if (kind === 'basra_discard') {
      setActionMessage('💥 بصرة! اختار كارت من كروتك تحت تتخلّص منه فوراً في الرمي!');
      setPhase('POWER_BASRA_DISCARD');
    } else if (kind === 'harami') {
      setBlindSwapOwnIdx(null);
      setActionMessage('🥷 الحرامي: اختار كارت من عندك وبعدين كارت من عند خصم للتبديل العمياني!');
      setPhase('POWER_BLIND_SWAP');
    } else if (kind === 'ala_kefak') {
      setActionMessage('✨ على كيفك! اختار الميزة اللي تحب تنفذها دلوقتي:');
      setPhase('POWER_ALA_KEFAK');
    } else {
      advanceTurn(hands);
    }
  };

  // Discard newly drawn deck card directly -> trigger Action Powers
  const handleDiscardDrawnDirectly = () => {
    if (!drawnCard) return;
    const card = drawnCard;
    setDiscardPile((prev) => [...prev, card]);
    setDrawnCard(null);
    GameFX.play('cardFlip');
    triggerActionPower(card.kind);
  };

  // Call Skrew
  const handleCallSkrew = () => {
    if (skrewCallerId) return;
    GameFX.play('buzzerLock');
    triggerHaptic([35, 25, 55]);
    setSkrewCallerId(currentPlayer.id);
    setSkrewBanner(`✋ ${currentPlayer.name} أعلن سكرو!`);
    if (overlayTimerRef.current !== null) {
      window.clearTimeout(overlayTimerRef.current);
    }
    overlayTimerRef.current = window.setTimeout(() => setSkrewBanner(null), 1150);
    setActionMessage(`✋ ${currentPlayer.name} نادى "سكرو!" — دور أخير للباقي!`);
    setTurnsLeftAfterSkrew(activePlayers.length - 1);
    if (activePlayers.length - 1 <= 0) {
      computeAndEnterReveal(hands);
    } else {
      setTurnIdx((idx) => (idx + 1) % activePlayers.length);
      setPhase('PASS_TURN');
    }
  };

  // Power temporary reveal helper
  const showTempPeekAndAdvance = (
    targetPlayerId: string,
    cardIdx: number,
    next: 'ADVANCE' | 'QUEEN_SWAP'
  ) => {
    setTempPeekTarget({ playerId: targetPlayerId, cardIdx });
    GameFX.play('cardFlip');
    clearPeekTimer();
    peekTimeoutRef.current = window.setTimeout(() => {
      if (next === 'QUEEN_SWAP') {
        setPhase('POWER_QUEEN_SWAP');
      } else {
        advanceTurn(hands);
      }
    }, 2400);
  };

  // Kaab Dayer multi-player peek handler
  const handleKaabTapOpponent = (oppId: string, cardIdx: number) => {
    if (kaabRevealedTargets.some((t) => t.playerId === oppId)) return;
    const nextRevealed = [...kaabRevealedTargets, { playerId: oppId, cardIdx }];
    setKaabRevealedTargets(nextRevealed);
    GameFX.play('cardFlip');
    triggerHaptic(15);

    const totalOpponents = activePlayers.filter((p) => p.id !== currentPlayer?.id).length;
    if (nextRevealed.length >= totalOpponents) {
      clearPeekTimer();
      peekTimeoutRef.current = window.setTimeout(() => {
        advanceTurn(hands);
      }, 2600);
    }
  };

  // Quick Match handler
  const handleQuickMatchAttempt = (matcherId: string, cardIdx: number) => {
    if (!topDiscard) return;
    const hand = [...(hands[matcherId] ?? [])];
    const picked = hand[cardIdx];
    if (!picked) return;

    if (picked.matchKey === topDiscard.matchKey) {
      hand.splice(cardIdx, 1);
      const nextHands = { ...hands, [matcherId]: hand };
      setHands(nextHands);
      setDiscardPile((prev) => [...prev, picked]);
      setQuickMatchPlayerId(null);
      GameFX.play('successChime');
      triggerHaptic([20, 30]);
      const who = activePlayers.find((p) => p.id === matcherId)?.name ?? '';
      triggerSwapBanner(`⚡ رمي سريع صح لـ ${who}!`);
      setActionMessage(`⚡ رمي سريع صح! ${who} تخلص من كارت ${picked.label}!`);
      if (hand.length === 0) {
        computeAndEnterReveal(nextHands, `${who} خلّص كروته بالرمي السريع!`);
      } else {
        setPhase('PASS_TURN');
      }
    } else {
      const { nextDeck, nextDiscard } = ensureDeckHasCard(deck, discardPile);
      const penaltyCard = nextDeck[0];
      setDeck(nextDeck.slice(1));
      setDiscardPile(nextDiscard);
      hand.push(penaltyCard);
      const nextHands = { ...hands, [matcherId]: hand };
      setHands(nextHands);
      setQuickMatchPlayerId(null);
      GameFX.play('failBuzz');
      triggerHaptic(55);
      const who = activePlayers.find((p) => p.id === matcherId)?.name ?? '';
      setActionMessage(`❌ رمي غلط! ${who} سحب كارت زيادة (+1)!`);
      setPhase('PASS_TURN');
    }
  };

  const opponents = activePlayers.filter((p) => p.id !== currentPlayer?.id);

  return (
    <div className="min-h-[100dvh] w-full flex flex-col">
      {skrewBanner && (
        <div className="pointer-events-none fixed inset-x-0 top-1/3 z-50 flex justify-center px-4">
          <div className="animate-skrew-banner rounded-3xl bg-gradient-to-r from-[#E11D48] via-[#F59E0B] to-[#E11D48] border-4 border-white px-7 py-4 text-center shadow-2xl">
            <div className="text-2xl sm:text-3xl font-black text-white drop-shadow">
              {skrewBanner}
            </div>
            <div className="text-xs font-black text-amber-100 mt-0.5">
              اللفة الأخيرة بدأت! 🔥
            </div>
          </div>
        </div>
      )}
      {!skrewBanner && swapBanner && (
        <div
          key={swapBanner.key}
          className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4"
        >
          <div className="animate-skrew-banner rounded-2xl bg-[#0F172A]/95 border-2 border-[#F59E0B] px-5 py-2 text-sm font-black text-[#FDE047] shadow-xl">
            {swapBanner.text}
          </div>
        </div>
      )}
      <TopBar
        title="سكرو — صاحب صاحبه"
        exitLabel="خروج"
        showSettingsButton
        onExit={() => (isRoundInProgress ? setShowExitConfirm(true) : onExitToHub())}
      />

      <main className="flex-1 w-full max-w-md mx-auto px-4 pb-8 pt-2 flex flex-col items-center justify-center">
        {/* SETUP */}
        {phase === 'READY' && (
          <div className="w-full flex flex-col items-center text-center">
            <SkrewBoxHeaderSvg className="w-60 h-28 mb-4 drop-shadow-xl" />

            <h2 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1.5">
              كروت سكرو المصرية الأصلية
            </h2>
            <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-4 leading-relaxed">
              اقلب كروتك في السِر وجمّع أقل نقط! كارت <strong className="text-emerald-600">-1</strong> بيقلّلك، وكارت <strong className="text-rose-600">سكرو = 0</strong>، واحذر من <strong className="text-rose-600">+20 عقاب</strong>!
            </p>

            {players.length > 6 && (
              <div className="w-full rounded-3xl qada-card p-3.5 mb-4 text-right">
                <div className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5 mb-2">
                  <Users className="w-4 h-4 text-[#6D28D9]" />
                  <span>اختر 2–6 لاعبين ({formatNumber(selectedIds.length)}/6):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {players.map((p) => {
                    const picked = selectedIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          soundManager.play('click');
                          setSelectedIds((prev) => {
                            if (prev.includes(p.id)) {
                              return prev.length > 2 ? prev.filter((id) => id !== p.id) : prev;
                            }
                            if (prev.length >= 6) return prev;
                            return [...prev, p.id];
                          });
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 ${
                          picked
                            ? 'bg-[#5B21B6] text-white border-[#C4B5FD]'
                            : 'bg-white dark:bg-[#0F172A] text-[#64748B] border-[#E7DEC8] dark:border-[#334155]'
                        }`}
                      >
                        <PlayerAvatar avatarId={p.avatarId} name={p.name} size="sm" />
                        <span>{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="w-full rounded-3xl qada-card p-3.5 mb-5 text-right text-xs font-bold text-[#475569] dark:text-[#CBD5E1] grid grid-cols-1 gap-1.5">
              <div>• <strong>بص في ورقتك / ورقة غيرك</strong>: اكشف كارت ليك أو لخصم</div>
              <div>• <strong>خد وهات</strong>: بص على كارت خصم وبدّله لو حابب</div>
              <div>• <strong>كعب داير</strong>: اكشف كارت من كل لاعب حوالين الترابيزة</div>
              <div>• <strong>بصرة</strong>: تخلّص من أي كارت من إيدك فوراً</div>
              <div>• <strong>الحرامي / على كيفك</strong>: سرقة عمياني أو اختار أي ميزة!</div>
            </div>

            <button
              type="button"
              onClick={guard(startNewGame)}
              className="w-full max-w-[280px] min-h-[56px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2"
            >
              <Sparkles className="w-5 h-5" />
              <span>وزّع الكروت!</span>
            </button>
          </div>
        )}

        {/* PASS INITIAL PEEK */}
        {phase === 'PASS_INITIAL_PEEK' && activePlayers[initialPeekIdx] && (
          <div className="w-full rounded-3xl qada-card p-6 text-center flex flex-col items-center">
            <div
              style={{
                borderColor: BANNER_COLOR_CLASSES[activePlayers[initialPeekIdx].color].hex,
              }}
              className="p-1.5 rounded-full border-4 shadow-md mb-3 bg-white dark:bg-[#0F172A]"
            >
              <PlayerAvatar
                avatarId={activePlayers[initialPeekIdx].avatarId}
                name={activePlayers[initialPeekIdx].name}
                size="lg"
              />
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 dark:bg-purple-950/60 px-3 py-1 text-xs font-black text-[#6D28D9] dark:text-purple-200 mb-2">
              <EyeOff className="w-3.5 h-3.5" />
              <span>حفظ الكروت السري</span>
            </div>
            <h2 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-2">
              سلّم الموبايل لـ {activePlayers[initialPeekIdx].name}
            </h2>
            <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-5">
              هتشوف الكارتين اللي تحت من الـ 4 بتوعك لمدة 4 ثواني بس.. ركز واحفظهم!
            </p>
            <button
              type="button"
              onClick={() => {
                GameFX.play('cardFlip');
                setPhase('INITIAL_PEEK');
              }}
              className="w-full min-h-[54px] rounded-2xl qada-btn-teal text-white text-lg font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <Eye className="w-5 h-5" />
              <span>أنا {activePlayers[initialPeekIdx].name} — اكشف كروتي</span>
            </button>
          </div>
        )}

        {/* INITIAL PEEK 4s (Strict 2x2 grid: top 2 face-down, bottom 2 face-up) */}
        {phase === 'INITIAL_PEEK' && (
          <div className="w-full rounded-3xl qada-card p-5 text-center animate-card-enter">
            <div className="text-sm font-black text-[#D94E30] tabular-nums mb-1">
              بيتحفظ في {formatNumber(peekTimerSec)} ثواني 👀
            </div>
            <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mb-3">
              الكارتين اللي تحت مكشوفين لك — واللي فوق مقفولين!
            </div>
            <div
              dir="ltr"
              className="grid grid-cols-2 gap-3 justify-items-center w-fit mx-auto mb-4"
            >
              {(hands[activePlayers[initialPeekIdx]?.id] ?? []).map((card, idx) => (
                <SkrewCardView
                  key={card.id}
                  card={card}
                  faceUp={idx >= 2}
                  dealDelayMs={idx * 55}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (initialPeekIdx + 1 < activePlayers.length) {
                  setInitialPeekIdx((i) => i + 1);
                  setPhase('PASS_INITIAL_PEEK');
                } else {
                  setPhase('PASS_TURN');
                }
              }}
              className="w-full min-h-[46px] rounded-2xl bakasa-btn-green text-white text-sm font-black active:scale-95 transition-transform"
            >
              حفظت! اخفي الكروت
            </button>
          </div>
        )}

        {/* PASS TURN HANDOFF + OPTIONAL QUICK MATCH TRIGGER */}
        {phase === 'PASS_TURN' && currentPlayer && (
          <div className="w-full flex flex-col gap-3.5">
            {actionMessage && (
              <div className="w-full rounded-2xl bg-[#FEF3C7] dark:bg-amber-950/60 border border-[#F59E0B] px-3 py-2 text-center text-xs font-black text-[#92400E] dark:text-amber-200">
                {actionMessage}
              </div>
            )}

            <div className="w-full rounded-3xl qada-card p-5 text-center flex flex-col items-center">
              <div
                style={{
                  borderColor: BANNER_COLOR_CLASSES[currentPlayer.color].hex,
                }}
                className="p-1.5 rounded-full border-4 shadow-md mb-2 bg-white dark:bg-[#0F172A]"
              >
                <PlayerAvatar
                  avatarId={currentPlayer.avatarId}
                  name={currentPlayer.name}
                  size="lg"
                />
              </div>

              <div className="text-xs font-black text-[#64748B] mb-2">آخر كارت على الترابيزة:</div>
              <SkrewCardView card={topDiscard} faceUp size="md" />

              {skrewCallerId && (
                <div className="mt-3 rounded-xl bg-rose-100 dark:bg-rose-950/60 border border-rose-400 px-3 py-1 text-xs font-black text-rose-700 dark:text-rose-200">
                  ✋ سكرو شغال! باقي {formatNumber(turnsLeftAfterSkrew)} أدوار
                </div>
              )}

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] mt-3 mb-1">
                دور {currentPlayer.name}
              </h2>
              <p className="text-xs font-bold text-[#64748B] mb-4 tabular-nums">
                باقي الكروت في السحب: {formatNumber(deck.length)}
              </p>

              <button
                type="button"
                onClick={() => {
                  soundManager.play('next');
                  setPhase('PLAYER_TURN');
                }}
                className="w-full min-h-[54px] rounded-2xl bakasa-btn-green text-white text-lg font-black mb-3"
              >
                أنا {currentPlayer.name} — ابدأ دوري
              </button>

              {topDiscard && (
                <div className="w-full pt-3 border-t border-[#E7DEC8] dark:border-[#334155]">
                  <div className="text-xs font-black text-[#D94E30] mb-2 flex items-center justify-center gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    <span>حد معاه كارت مطابق ({topDiscard.label})؟</span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {activePlayers.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          soundManager.play('click');
                          setQuickMatchPlayerId(p.id);
                          setPhase('QUICK_MATCH_SELECT_CARD');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[#FFF9F0] dark:bg-[#0F172A] border-2 text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5"
                        style={{ borderColor: `${BANNER_COLOR_CLASSES[p.color].hex}66` }}
                      >
                        <PlayerAvatar avatarId={p.avatarId} name={p.name} size="sm" />
                        <span>⚡ {p.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* QUICK MATCH PICK CARD */}
        {phase === 'QUICK_MATCH_SELECT_CARD' && quickMatchPlayerId && (
          <div className="w-full rounded-3xl qada-card p-5 text-center">
            <h3 className="text-lg font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1">
              رمي سريع لـ {activePlayers.find((p) => p.id === quickMatchPlayerId)?.name}
            </h3>
            <p className="text-xs font-bold text-[#64748B] mb-4">
              اختار الكارت المطابق لـ ({topDiscard?.label}) — لو غلط هتاخد +1 كارت عقاب!
            </p>
            <div
              dir="ltr"
              className="grid grid-cols-2 gap-3 justify-items-center w-fit mx-auto mb-4"
            >
              {(hands[quickMatchPlayerId] ?? []).map((card, idx) => (
                <SkrewCardView
                  key={card.id}
                  card={card}
                  faceUp={false}
                  badgeText={`كارت ${formatNumber(idx + 1)}`}
                  dealDelayMs={idx * 45}
                  onClick={() => handleQuickMatchAttempt(quickMatchPlayerId, idx)}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setQuickMatchPlayerId(null);
                setPhase('PASS_TURN');
              }}
              className="text-xs font-black text-[#64748B] underline"
            >
              إلغاء ورجوع
            </button>
          </div>
        )}

        {/* PLAYER TURN / POWERS — MULTI-SEAT ROUND TABLE LAYOUT */}
        {(phase === 'PLAYER_TURN' ||
          phase === 'DRAWN_DECISION' ||
          phase === 'POWER_OWN_PEEK' ||
          phase === 'POWER_OPP_PEEK' ||
          phase === 'POWER_BLIND_SWAP' ||
          phase === 'POWER_QUEEN_PEEK' ||
          phase === 'POWER_QUEEN_SWAP' ||
          phase === 'POWER_KAAB_DAYER' ||
          phase === 'POWER_BASRA_DISCARD' ||
          phase === 'POWER_ALA_KEFAK') &&
          currentPlayer && (
            <div
              className="w-full rounded-[28px] border-4 border-[#92400E]/50 bg-gradient-to-b from-[#064E3B] via-[#065F46] to-[#047857] dark:from-[#1E1B4B] dark:via-[#2E1065] dark:to-[#0F172A] p-3 shadow-xl flex flex-col gap-3"
              style={{ touchAction: 'manipulation' }}
            >
              {/* Seated Opponents Around Top & Side Edges */}
              <div
                className={`grid gap-2 ${
                  opponents.length === 1
                    ? 'grid-cols-1 max-w-[260px] mx-auto w-full'
                    : opponents.length === 2
                      ? 'grid-cols-2'
                      : opponents.length === 3
                        ? 'grid-cols-3'
                        : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                {opponents.map((opp) => {
                  const oppTheme = BANNER_COLOR_CLASSES[opp.color];
                  const alreadyPickedKaab = kaabRevealedTargets.some(
                    (t) => t.playerId === opp.id
                  );
                  return (
                    <div
                      key={opp.id}
                      style={{ borderColor: `${oppTheme.hex}AA` }}
                      className="rounded-2xl bg-slate-950/55 backdrop-blur-sm border-2 p-2 flex flex-col items-center gap-1.5 shadow-md"
                    >
                      <div className="flex items-center gap-1.5 w-full justify-center">
                        <div
                          style={{ borderColor: oppTheme.hex }}
                          className="rounded-full border-2 shrink-0 bg-white/95"
                        >
                          <PlayerAvatar avatarId={opp.avatarId} name={opp.name} size="sm" />
                        </div>
                        <div className="min-w-0 text-right leading-tight">
                          <div className="text-[11px] font-black text-white truncate max-w-[82px]">
                            {opp.name}
                          </div>
                          <div
                            style={{ color: oppTheme.hex }}
                            className="text-[10px] font-black tabular-nums"
                          >
                            {formatNumber(hands[opp.id]?.length ?? 0)} كروت
                          </div>
                        </div>
                      </div>

                      <div
                        dir="ltr"
                        className="grid grid-cols-2 gap-1.5 justify-items-center w-fit mx-auto"
                      >
                        {(hands[opp.id] ?? []).map((c, idx) => {
                          const isTempVisible =
                            (tempPeekTarget?.playerId === opp.id &&
                              tempPeekTarget?.cardIdx === idx) ||
                            kaabRevealedTargets.some(
                              (t) => t.playerId === opp.id && t.cardIdx === idx
                            );
                          const canTapOpp =
                            (phase === 'POWER_OPP_PEEK' && !tempPeekTarget) ||
                            (phase === 'POWER_QUEEN_PEEK' && !tempPeekTarget) ||
                            (phase === 'POWER_KAAB_DAYER' && !alreadyPickedKaab) ||
                            (phase === 'POWER_BLIND_SWAP' && blindSwapOwnIdx !== null);

                          return (
                            <SkrewCardView
                              key={c.id}
                              card={c}
                              faceUp={isTempVisible}
                              size="xs"
                              highlighted={canTapOpp}
                              onClick={
                                canTapOpp
                                  ? () => {
                                      if (phase === 'POWER_OPP_PEEK') {
                                        showTempPeekAndAdvance(opp.id, idx, 'ADVANCE');
                                      } else if (phase === 'POWER_QUEEN_PEEK') {
                                        showTempPeekAndAdvance(opp.id, idx, 'QUEEN_SWAP');
                                      } else if (phase === 'POWER_KAAB_DAYER') {
                                        handleKaabTapOpponent(opp.id, idx);
                                      } else if (
                                        phase === 'POWER_BLIND_SWAP' &&
                                        blindSwapOwnIdx !== null
                                      ) {
                                        const nextHands = { ...hands };
                                        const myHand = [...(nextHands[currentPlayer.id] ?? [])];
                                        const oppHand = [...(nextHands[opp.id] ?? [])];
                                        const tmp = myHand[blindSwapOwnIdx];
                                        myHand[blindSwapOwnIdx] = oppHand[idx];
                                        oppHand[idx] = tmp;
                                        nextHands[currentPlayer.id] = myHand;
                                        nextHands[opp.id] = oppHand;
                                        setHands(nextHands);
                                        GameFX.play('cardFlip');
                                        triggerSwapBanner(`🥷 تبديل عمياني مع ${opp.name}!`);
                                        setActionMessage(
                                          `🥷 الحرامي: ${currentPlayer.name} بدّل كارت مع ${opp.name}!`
                                        );
                                        advanceTurn(nextHands);
                                      }
                                    }
                                  : undefined
                              }
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Center Table Felt Zone: Deck & Discard OR Drawn Card OR Power UI */}
              <div className="w-full rounded-3xl bg-white/95 dark:bg-[#0F172A]/95 border-2 border-amber-300/60 dark:border-purple-400/40 p-3.5 text-center shadow-lg">
                {actionMessage && (
                  <p className="text-xs font-black text-[#D94E30] dark:text-[#FF8C73] mb-2">
                    {actionMessage}
                  </p>
                )}

                {phase === 'PLAYER_TURN' && (
                  <div className="flex flex-col items-center gap-3">
                    <div className="flex items-center justify-center gap-5">
                      <div className="flex flex-col items-center gap-1">
                        <SkrewCardView
                          card={{
                            id: 'deck_top',
                            kind: 'skrew0',
                            points: 0,
                            matchKey: 'deck',
                            label: 'سحب',
                          }}
                          faceUp={false}
                          highlighted
                          onClick={handleDrawFromDeck}
                        />
                        <span className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] tabular-nums">
                          اسحب كارت ({formatNumber(deck.length)})
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <SkrewCardView
                          card={topDiscard}
                          faceUp
                          highlighted={Boolean(topDiscard)}
                        />
                        <span className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC]">
                          الرمي المكشوف
                        </span>
                      </div>
                    </div>

                    {!skrewCallerId && (
                      <button
                        type="button"
                        onClick={handleCallSkrew}
                        className="w-full min-h-[46px] rounded-2xl qada-btn-amber text-[#1E293B] text-base font-black flex items-center justify-center gap-2"
                      >
                        <Hand className="w-5 h-5" />
                        <span>إعلان سكرو! ✋ (آخر لفة)</span>
                      </button>
                    )}
                    {topDiscard && (
                      <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                        أو اضغط على أي كارت من كروتك تحت عشان تبدّله بـ ({topDiscard.label})!
                      </p>
                    )}
                  </div>
                )}

                {phase === 'DRAWN_DECISION' && drawnCard && (
                  <div className="flex flex-col items-center gap-2.5">
                    <div className="text-xs font-black text-[#0D9488] dark:text-[#2DD4BF]">
                      سحبت الكارت ده:
                    </div>
                    <SkrewCardView card={drawnCard} faceUp size="lg" />
                    <button
                      type="button"
                      onClick={handleDiscardDrawnDirectly}
                      className="w-full min-h-[46px] rounded-2xl bakasa-btn-red text-white text-sm font-black"
                    >
                      {drawnCard.powerText
                        ? `ارميه وفعل الميزة (${drawnCard.powerText})`
                        : 'ارميه في الرمي واخلص'}
                    </button>
                    <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      أو اختار كارت من كروتك تحت عشان تبدّله معاه!
                    </p>
                  </div>
                )}

                {phase === 'POWER_QUEEN_SWAP' && tempPeekTarget && (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-xs font-black text-[#5B21B6] dark:text-purple-300">
                      اختار كارت من كروتك تحت تبدّله بالكارت اللي شفته، أو تخطي:
                    </div>
                    <button
                      type="button"
                      onClick={() => advanceTurn(hands)}
                      className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-black"
                    >
                      مش هبدّل — تخطي
                    </button>
                  </div>
                )}

                {phase === 'POWER_KAAB_DAYER' && (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-xs font-black text-[#5B21B6] dark:text-purple-300 tabular-nums">
                      اتكشف {formatNumber(kaabRevealedTargets.length)} من{' '}
                      {formatNumber(opponents.length)} خصوم
                    </div>
                    {kaabRevealedTargets.length >= opponents.length && (
                      <button
                        type="button"
                        onClick={() => advanceTurn(hands)}
                        className="px-4 py-2 rounded-xl bakasa-btn-green text-white text-xs font-black flex items-center gap-1"
                      >
                        <Check className="w-4 h-4" />
                        <span>حفظت الكل — كمل الدور</span>
                      </button>
                    )}
                  </div>
                )}

                {phase === 'POWER_BASRA_DISCARD' && (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                      اضغط على أي كارت من كروتك تحت تتخلص منه فوراً!
                    </div>
                    <button
                      type="button"
                      onClick={() => advanceTurn(hands)}
                      className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-black"
                    >
                      تخطي بدون رمي
                    </button>
                  </div>
                )}

                {phase === 'POWER_ALA_KEFAK' && (
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    {(
                      [
                        { kind: 'peek_own', label: '👀 بص في ورقتك' },
                        { kind: 'peek_opp', label: '🔍 بص في ورقة غيرك' },
                        { kind: 'see_and_swap', label: '🔄 خد وهات' },
                        { kind: 'kaab_dayer', label: '🌀 كعب داير' },
                        { kind: 'basra_discard', label: '💥 بصرة (تخلّص من كارت)' },
                        { kind: 'harami', label: '🥷 الحرامي (بدّل عمياني)' },
                      ] as Array<{ kind: SkrewCardKind; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.kind}
                        type="button"
                        onClick={() => {
                          soundManager.play('click');
                          triggerActionPower(opt.kind);
                        }}
                        className="min-h-[44px] rounded-xl bg-[#F3E8FF] dark:bg-purple-950/60 border border-[#C4B5FD] dark:border-purple-700 text-[#4C1D95] dark:text-purple-100 text-xs font-black px-2"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom Active Player Seat with Avatar, Color Accent & Strict 2x2 Hand Grid */}
              <div
                style={{
                  borderColor: BANNER_COLOR_CLASSES[currentPlayer.color].hex,
                }}
                className="w-full rounded-3xl bg-slate-950/65 backdrop-blur-sm border-2 p-3 text-center shadow-lg animate-turn-glow"
              >
                <div className="flex items-center justify-center gap-2 mb-2.5">
                  <div
                    style={{
                      borderColor: BANNER_COLOR_CLASSES[currentPlayer.color].hex,
                    }}
                    className="rounded-full border-2 bg-white shrink-0"
                  >
                    <PlayerAvatar
                      avatarId={currentPlayer.avatarId}
                      name={currentPlayer.name}
                      size="sm"
                    />
                  </div>
                  <div className="text-sm font-black text-white">
                    مقعدك يا {currentPlayer.name}
                  </div>
                  <span
                    style={{
                      backgroundColor: BANNER_COLOR_CLASSES[currentPlayer.color].hex,
                    }}
                    className="rounded-full px-2 py-0.5 text-[10px] font-black text-white tabular-nums"
                  >
                    {formatNumber(hands[currentPlayer.id]?.length ?? 0)} كروت
                  </span>
                </div>

                <div
                  dir="ltr"
                  className="grid grid-cols-2 gap-2.5 justify-items-center w-fit mx-auto"
                >
                  {(hands[currentPlayer.id] ?? []).map((card, idx) => {
                    const isTempOwn =
                      tempPeekTarget?.playerId === currentPlayer.id &&
                      tempPeekTarget?.cardIdx === idx;
                    const canTapOwn =
                      (phase === 'PLAYER_TURN' && Boolean(topDiscard)) ||
                      phase === 'DRAWN_DECISION' ||
                      (phase === 'POWER_OWN_PEEK' && !tempPeekTarget) ||
                      (phase === 'POWER_BLIND_SWAP' && blindSwapOwnIdx === null) ||
                      phase === 'POWER_QUEEN_SWAP' ||
                      phase === 'POWER_BASRA_DISCARD';

                    return (
                      <SkrewCardView
                        key={card.id}
                        card={card}
                        faceUp={isTempOwn}
                        highlighted={
                          blindSwapOwnIdx === idx ||
                          phase === 'DRAWN_DECISION' ||
                          phase === 'POWER_OWN_PEEK' ||
                          phase === 'POWER_QUEEN_SWAP' ||
                          phase === 'POWER_BASRA_DISCARD'
                        }
                        badgeText={`#${formatNumber(idx + 1)}`}
                        onClick={
                          canTapOwn
                            ? () => {
                                if (phase === 'PLAYER_TURN' && topDiscard) {
                                  handleSwapDrawnWithOwn(idx, topDiscard, true);
                                } else if (phase === 'DRAWN_DECISION' && drawnCard) {
                                  handleSwapDrawnWithOwn(idx, drawnCard, false);
                                } else if (phase === 'POWER_OWN_PEEK') {
                                  showTempPeekAndAdvance(currentPlayer.id, idx, 'ADVANCE');
                                } else if (phase === 'POWER_BLIND_SWAP') {
                                  soundManager.play('click');
                                  setBlindSwapOwnIdx(idx);
                                  setActionMessage('دلوقتي اضغط على كارت أي خصم فوق عشان تبدّل!');
                                } else if (phase === 'POWER_BASRA_DISCARD') {
                                  const myH = [...(hands[currentPlayer.id] ?? [])];
                                  const [dropped] = myH.splice(idx, 1);
                                  const nextHands = { ...hands, [currentPlayer.id]: myH };
                                  setHands(nextHands);
                                  setDiscardPile((prev) => [...prev, dropped]);
                                  GameFX.play('successChime');
                                  triggerSwapBanner(`💥 بصرة! تخلّص من ${dropped.label}!`);
                                  setActionMessage(
                                    `💥 بصرة! ${currentPlayer.name} تخلّص من كارت ${dropped.label}!`
                                  );
                                  advanceTurn(nextHands);
                                } else if (phase === 'POWER_QUEEN_SWAP' && tempPeekTarget) {
                                  const nextHands = { ...hands };
                                  const myH = [...(nextHands[currentPlayer.id] ?? [])];
                                  const oppH = [...(nextHands[tempPeekTarget.playerId] ?? [])];
                                  const tmp = myH[idx];
                                  myH[idx] = oppH[tempPeekTarget.cardIdx];
                                  oppH[tempPeekTarget.cardIdx] = tmp;
                                  nextHands[currentPlayer.id] = myH;
                                  nextHands[tempPeekTarget.playerId] = oppH;
                                  setHands(nextHands);
                                  GameFX.play('cardFlip');
                                  triggerSwapBanner('🔄 تم التبديل بنجاح!');
                                  advanceTurn(nextHands);
                                }
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}

        {/* FINAL REVEAL */}
        {phase === 'FINAL_REVEAL' && (
          <div className="w-full flex flex-col gap-3">
            <SubtleConfettiBurst active />
            <div className="rounded-3xl qada-card p-4 text-center animate-card-enter">
              <Trophy className="w-8 h-8 text-[#F59E0B] mx-auto mb-1" />
              <h2 className="text-lg font-black text-[#1E293B] dark:text-[#F8FAFC]">
                {roundHeadline}
              </h2>
            </div>

            {activePlayers.map((p) => {
              const pCards = hands[p.id] ?? [];
              const sum = pCards.reduce((a, c) => a + c.points, 0);
              const pTheme = BANNER_COLOR_CLASSES[p.color];
              return (
                <div
                  key={p.id}
                  style={{ borderRightColor: pTheme.hex }}
                  className="rounded-2xl qada-card p-3 border-r-4"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <PlayerAvatar avatarId={p.avatarId} name={p.name} size="sm" />
                      <span className="font-black text-sm text-[#1E293B] dark:text-[#F8FAFC]">
                        {p.name}
                      </span>
                    </div>
                    <span className="rounded-xl bg-[#FEF3C7] text-[#92400E] px-2.5 py-0.5 text-xs font-black tabular-nums">
                      المجموع: {formatNumber(sum)} نقطة
                    </span>
                  </div>
                  <div
                    dir="ltr"
                    className="grid grid-cols-2 gap-2 justify-items-center w-fit mx-auto"
                  >
                    {pCards.map((c, idx) => (
                      <SkrewCardView
                        key={c.id}
                        card={c}
                        faceUp
                        size="sm"
                        dealDelayMs={idx * 45}
                      />
                    ))}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setPhase('LEADERBOARD')}
              className="w-full min-h-[54px] rounded-2xl bakasa-btn-green text-white text-lg font-black"
            >
              عرض الترتيب العام 🏆
            </button>
          </div>
        )}

        {phase === 'LEADERBOARD' && (
          <LeaderboardScreen
            players={players}
            deltas={roundDeltas}
            summaryHeadline={roundHeadline}
            isTournamentMode={Boolean(onTournamentFinish)}
            onNewRound={startNewGame}
            onFinishGame={() =>
              onTournamentFinish ? onTournamentFinish(roundDeltas) : onExitToHub()
            }
          />
        )}
      </main>

      <ConfirmModal
        open={showExitConfirm}
        title="متأكد إنك عايز تخرج؟"
        message="دور السكرو لسه شغال! لو خرجت الدور الحالي هيضيع."
        confirmLabel="نعم، اخرج"
        cancelLabel="كمّل لعب"
        onConfirm={() => {
          clearPeekTimer();
          setShowExitConfirm(false);
          onExitToHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
