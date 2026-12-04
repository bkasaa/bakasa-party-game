import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Crown,
  Eye,
  EyeOff,
  Hand,
  Layers,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { Player, RoundDelta } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { GameFX } from '../../utils/gameFX';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { ConfirmModal } from '../ConfirmModal';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { TopBar } from '../TopBar';

interface SkrewGameFlowProps {
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

type Suit = 'hearts' | 'diamonds' | 'spades' | 'clubs' | 'skrew';
type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'SKREW';

interface SkrewCard {
  id: string;
  suit: Suit;
  rank: Rank;
  points: number;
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
  | 'QUICK_MATCH_SELECT_CARD'
  | 'FINAL_REVEAL'
  | 'LEADERBOARD';

function createSkrewDeck(): SkrewCard[] {
  const deck: SkrewCard[] = [];
  const suits: Array<'hearts' | 'diamonds' | 'spades' | 'clubs'> = [
    'hearts',
    'diamonds',
    'spades',
    'clubs',
  ];
  const ranks: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  for (const suit of suits) {
    const isRed = suit === 'hearts' || suit === 'diamonds';
    for (const rank of ranks) {
      let points = 0;
      let powerText: string | undefined;
      if (rank === 'A') points = 1;
      else if (rank === 'J') {
        points = 10;
        powerText = 'بدّل كارتين عمياني';
      } else if (rank === 'Q') {
        points = 10;
        powerText = 'بص ع كارت وبدّله';
      } else if (rank === 'K') {
        points = isRed ? 0 : 13;
      } else {
        points = Number(rank);
        if (rank === '7' || rank === '8') powerText = 'بص على كارتك';
        if (rank === '9' || rank === '10') powerText = 'بص على كارت خصم';
      }

      deck.push({
        id: `${suit}_${rank}_${Math.random().toString(36).slice(2, 7)}`,
        suit,
        rank,
        points,
        label: rank === 'K' ? (isRed ? 'ملك 0' : 'ملك 13') : rank,
        powerText,
      });
    }
  }

  // Add 4 special Skrew (-1) foil cards
  for (let i = 0; i < 4; i++) {
    deck.push({
      id: `skrew_${i}`,
      suit: 'skrew',
      rank: 'SKREW',
      points: -1,
      label: 'سكرو',
      powerText: '-1 نقطة!',
    });
  }

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  hearts: '♥',
  diamonds: '♦',
  spades: '♠',
  clubs: '♣',
  skrew: '★',
};

interface SkrewCardViewProps {
  card?: SkrewCard | null;
  faceUp: boolean;
  size?: 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  badgeText?: string;
  onClick?: () => void;
  disabled?: boolean;
}

const SkrewCardView: React.FC<SkrewCardViewProps> = ({
  card,
  faceUp,
  size = 'md',
  highlighted = false,
  badgeText,
  onClick,
  disabled = false,
}) => {
  const dims =
    size === 'sm'
      ? 'w-14 h-20 rounded-xl text-xs'
      : size === 'lg'
        ? 'w-28 h-40 rounded-2xl text-xl'
        : 'w-20 h-28 rounded-2xl text-sm';

  if (!card) {
    return (
      <div
        className={`${dims} border-2 border-dashed border-slate-400/50 bg-slate-200/40 dark:bg-slate-800/40 flex items-center justify-center text-[11px] font-bold text-slate-400`}
      >
        فاضي
      </div>
    );
  }

  const isSkrew = card.suit === 'skrew';
  const isRedSuit = card.suit === 'hearts' || card.suit === 'diamonds';
  const isRedKing = card.rank === 'K' && isRedSuit;
  const isBlackKing = card.rank === 'K' && !isRedSuit;

  return (
    <button
      type="button"
      disabled={disabled || !onClick}
      onClick={onClick}
      className={`relative ${dims} shrink-0 select-none transition-transform ${
        onClick && !disabled ? 'active:scale-95 cursor-pointer' : 'cursor-default'
      } ${highlighted ? 'ring-4 ring-[#F59E0B] scale-[1.04]' : ''}`}
    >
      {!faceUp ? (
        <div className="w-full h-full rounded-[inherit] bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#0F172A] border-2 border-[#93C5FD] shadow-md p-1.5 flex items-center justify-center">
          <div className="w-full h-full rounded-lg border border-dashed border-amber-300/60 flex flex-col items-center justify-center gap-0.5">
            <Crown className="w-5 h-5 text-amber-300" />
            <span className="text-[9px] font-black text-amber-200 tracking-tight">SKREW</span>
          </div>
        </div>
      ) : (
        <div
          className={`w-full h-full rounded-[inherit] border-2 shadow-md p-1.5 flex flex-col justify-between text-right ${
            isSkrew
              ? 'bg-gradient-to-br from-[#FEF08A] via-[#FDE047] to-[#10B981] border-[#059669] text-[#064E3B]'
              : isRedKing
                ? 'bg-gradient-to-br from-[#FFF1F2] to-[#FFE4E6] border-[#FB7185] text-[#BE123C]'
                : isBlackKing
                  ? 'bg-gradient-to-br from-[#1E293B] to-[#0F172A] border-[#F43F5E] text-white'
                  : 'bg-white border-[#CBD5E1] text-[#1E293B]'
          }`}
        >
          <div className="flex items-center justify-between w-full leading-none">
            <span
              className={`font-black ${
                isSkrew || isBlackKing
                  ? ''
                  : isRedSuit
                    ? 'text-[#DC2626]'
                    : 'text-[#0F172A]'
              }`}
            >
              {card.rank === 'SKREW' ? '-1' : card.rank}
            </span>
            <span
              className={
                isSkrew ? 'text-[#065F46]' : isRedSuit ? 'text-[#DC2626]' : isBlackKing ? 'text-rose-400' : 'text-[#0F172A]'
              }
            >
              {SUIT_SYMBOL[card.suit]}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center leading-tight my-auto">
            {isSkrew ? (
              <>
                <span className="text-lg">👑</span>
                <span className="text-[10px] font-black">سكرو -1</span>
              </>
            ) : (
              <>
                <span
                  className={`text-xl font-black ${
                    isRedSuit ? 'text-[#DC2626]' : isBlackKing ? 'text-rose-300' : 'text-[#0F172A]'
                  }`}
                >
                  {card.rank === 'K' ? '👑' : SUIT_SYMBOL[card.suit]}
                </span>
                <span className="text-[10px] font-extrabold opacity-85 tabular-nums">
                  {formatNumber(card.points)} ن
                </span>
              </>
            )}
          </div>

          {card.powerText && size !== 'sm' && (
            <div className="w-full text-center rounded bg-amber-400/25 px-1 py-0.5 text-[8px] font-black leading-tight truncate">
              {card.powerText}
            </div>
          )}
        </div>
      )}

      {badgeText && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-[#F59E0B] text-[#1E293B] border border-white px-2 py-0.5 text-[10px] font-black whitespace-nowrap shadow">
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
  const [blindSwapOwnIdx, setBlindSwapOwnIdx] = useState<number | null>(null);
  const [quickMatchPlayerId, setQuickMatchPlayerId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string>('');
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [roundHeadline, setRoundHeadline] = useState<string>('');

  const peekTimeoutRef = useRef<number | null>(null);
  const clearPeekTimer = useCallback(() => {
    if (peekTimeoutRef.current !== null) {
      window.clearTimeout(peekTimeoutRef.current);
      peekTimeoutRef.current = null;
    }
  }, []);
  useEffect(() => () => clearPeekTimer(), [clearPeekTimer]);

  const isRoundInProgress = phase !== 'READY' && phase !== 'LEADERBOARD';
  useNavigationGuard(isRoundInProgress, () => setShowExitConfirm(true));

  const startNewGame = () => {
    soundManager.unlock();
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
    [activePlayers, onApplyDeltas, players]
  );

  const advanceTurn = useCallback(
    (latestHands: Record<string, SkrewCard[]>) => {
      setDrawnCard(null);
      setTempPeekTarget(null);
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
    [activePlayers, computeAndEnterReveal, skrewCallerId, turnsLeftAfterSkrew]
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

  // Take Top Discard and swap with own card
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
    setActionMessage(`تم استبدال الكارت بـ ${replaced.label}`);
    advanceTurn(nextHands);
  };

  // Discard newly drawn deck card directly -> trigger Action Powers if 7/8/9/10/J/Q!
  const handleDiscardDrawnDirectly = () => {
    if (!drawnCard) return;
    const card = drawnCard;
    setDiscardPile((prev) => [...prev, card]);
    setDrawnCard(null);
    GameFX.play('cardFlip');

    if (card.rank === '7' || card.rank === '8') {
      setActionMessage(`كارت ${card.rank}: اختار كارت من كروتك تشوفه!`);
      setPhase('POWER_OWN_PEEK');
    } else if (card.rank === '9' || card.rank === '10') {
      setActionMessage(`كارت ${card.rank}: اختار كارت من عند أي خصم تشوفه!`);
      setPhase('POWER_OPP_PEEK');
    } else if (card.rank === 'J') {
      setActionMessage('ولد (J): اختار كارت من عندك وبعدين كارت من عند خصم للتبديل العمياني!');
      setBlindSwapOwnIdx(null);
      setPhase('POWER_BLIND_SWAP');
    } else if (card.rank === 'Q') {
      setActionMessage('بنت (Q): اختار كارت من عند خصم تبص عليه وتقرر تبدّله!');
      setPhase('POWER_QUEEN_PEEK');
    } else {
      advanceTurn(hands);
    }
  };

  // Call Skrew
  const handleCallSkrew = () => {
    if (skrewCallerId) return;
    GameFX.play('buzzerLock');
    setSkrewCallerId(currentPlayer.id);
    // Remaining turns = everyone else gets 1 turn
    setTurnsLeftAfterSkrew(activePlayers.length);
    setActionMessage(`✋ ${currentPlayer.name} نادى "سكرو!" — دور أخير للباقي!`);
    // Advance directly so caller ends turn and others get 1 final turn each
    setTurnsLeftAfterSkrew(activePlayers.length - 1);
    if (activePlayers.length - 1 <= 0) {
      computeAndEnterReveal(hands);
    } else {
      setTurnIdx((idx) => (idx + 1) % activePlayers.length);
      setPhase('PASS_TURN');
    }
  };

  // Power temporary reveal helper
  const showTempPeekAndAdvance = (targetPlayerId: string, cardIdx: number, next: 'ADVANCE' | 'QUEEN_SWAP') => {
    setTempPeekTarget({ playerId: targetPlayerId, cardIdx });
    GameFX.play('successChime');
    clearPeekTimer();
    peekTimeoutRef.current = window.setTimeout(() => {
      if (next === 'QUEEN_SWAP') {
        setPhase('POWER_QUEEN_SWAP');
      } else {
        advanceTurn(hands);
      }
    }, 2400);
  };

  // Quick Match handler
  const handleQuickMatchAttempt = (matcherId: string, cardIdx: number) => {
    if (!topDiscard) return;
    const hand = [...(hands[matcherId] ?? [])];
    const picked = hand[cardIdx];
    if (!picked) return;

    if (picked.rank === topDiscard.rank) {
      // Valid match! Drop card onto discard pile
      hand.splice(cardIdx, 1);
      const nextHands = { ...hands, [matcherId]: hand };
      setHands(nextHands);
      setDiscardPile((prev) => [...prev, picked]);
      setQuickMatchPlayerId(null);
      GameFX.play('successChime');
      triggerHaptic([20, 30]);
      const who = activePlayers.find((p) => p.id === matcherId)?.name ?? '';
      setActionMessage(`⚡ رمي سريع صح! ${who} تخلص من كارت ${picked.label}!`);
      if (hand.length === 0) {
        computeAndEnterReveal(nextHands, `${who} خلّص كروته بالرمي السريع!`);
      } else {
        setPhase('PASS_TURN');
      }
    } else {
      // Wrong match -> +1 penalty card!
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

  return (
    <div className="min-h-[100dvh] w-full flex flex-col">
      <TopBar
        title="سكرو 👑"
        exitLabel="خروج"
        showSettingsButton
        onExit={() => (isRoundInProgress ? setShowExitConfirm(true) : onExitToHub())}
      />

      <main className="flex-1 w-full max-w-md mx-auto px-4 pb-8 pt-2 flex flex-col items-center justify-center">
        {/* SETUP */}
        {phase === 'READY' && (
          <div className="w-full flex flex-col items-center text-center">
            <div className="w-24 h-24 mb-4 rounded-3xl bg-gradient-to-br from-[#1D4ED8] via-[#4F46E5] to-[#F59E0B] border-2 border-white shadow-xl flex items-center justify-center">
              <Crown className="w-12 h-12 text-amber-200" />
            </div>
            <h2 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1.5">
              لعبة الكروت المصرية — سكرو!
            </h2>
            <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-5 leading-relaxed">
              اقلب كروتك في السِر وحاول تجمع أقل مجموع نقاط! كارت <strong className="text-emerald-600">سكرو = -1</strong> والملك الأحمر = <strong className="text-rose-500">0</strong> والملك الأسود = <strong>13</strong>!
            </p>

            {players.length > 6 && (
              <div className="w-full rounded-3xl qada-card p-3.5 mb-4 text-right">
                <div className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5 mb-2">
                  <Users className="w-4 h-4 text-[#4F46E5]" />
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
                        className={`px-2.5 py-1 rounded-xl text-xs font-black border ${
                          picked
                            ? 'bg-[#4F46E5] text-white border-[#A5B4FC]'
                            : 'bg-white dark:bg-[#0F172A] text-[#64748B] border-[#E7DEC8] dark:border-[#334155]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="w-full rounded-3xl qada-card p-4 mb-5 text-right text-xs font-bold text-[#475569] dark:text-[#CBD5E1] space-y-1.5">
              <div>• <strong>7 / 8</strong>: تبص على كارت من كروتك</div>
              <div>• <strong>9 / 10</strong>: تبص على كارت من عند خصم</div>
              <div>• <strong>ولد (J)</strong>: تبدّل كارت عمياني مع خصم</div>
              <div>• <strong>بنت (Q)</strong>: تبص على كارت خصم وتبدّله لو حابب</div>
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
        {phase === 'PASS_INITIAL_PEEK' && (
          <div className="w-full rounded-3xl qada-card p-6 text-center">
            <EyeOff className="w-12 h-12 mx-auto text-[#4F46E5] mb-3" />
            <div className="text-xs font-extrabold text-[#64748B] mb-1">حفظ الكروت السري</div>
            <h2 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-2">
              سلّم الموبايل لـ {activePlayers[initialPeekIdx]?.name}
            </h2>
            <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-5">
              هتشوف كارتين من الـ 4 بتوعك لمدة 4 ثواني بس.. ركز واحفظهم!
            </p>
            <button
              type="button"
              onClick={() => {
                GameFX.play('cardFlip');
                setPhase('INITIAL_PEEK');
              }}
              className="w-full min-h-[54px] rounded-2xl qada-btn-teal text-white text-lg font-black flex items-center justify-center gap-2"
            >
              <Eye className="w-5 h-5" />
              <span>أنا {activePlayers[initialPeekIdx]?.name} — اكشف كروتي</span>
            </button>
          </div>
        )}

        {/* INITIAL PEEK 4s */}
        {phase === 'INITIAL_PEEK' && (
          <div className="w-full rounded-3xl qada-card p-5 text-center">
            <div className="text-sm font-black text-[#D94E30] tabular-nums mb-3">
              بيتحفظ في {formatNumber(peekTimerSec)} ثواني 👀
            </div>
            <div className="grid grid-cols-2 gap-3 justify-items-center max-w-[200px] mx-auto mb-4">
              {(hands[activePlayers[initialPeekIdx]?.id] ?? []).map((card, idx) => (
                <SkrewCardView key={card.id} card={card} faceUp={idx >= 2} />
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
              className="w-full min-h-[46px] rounded-2xl bakasa-btn-green text-white text-sm font-black"
            >
              حفظت! اخفي الكروت
            </button>
          </div>
        )}

        {/* PASS TURN HANDOFF + OPTIONAL QUICK MATCH TRIGGER */}
        {phase === 'PASS_TURN' && currentPlayer && (
          <div className="w-full flex flex-col gap-4">
            {actionMessage && (
              <div className="w-full rounded-2xl bg-[#FEF3C7] dark:bg-amber-950/60 border border-[#F59E0B] px-3 py-2 text-center text-xs font-black text-[#92400E] dark:text-amber-200">
                {actionMessage}
              </div>
            )}

            <div className="w-full rounded-3xl qada-card p-5 text-center flex flex-col items-center">
              <div className="text-xs font-black text-[#64748B] mb-2">آخر كارت على الترابيزة:</div>
              <SkrewCardView card={topDiscard} faceUp size="md" />

              {skrewCallerId && (
                <div className="mt-3 rounded-xl bg-rose-100 dark:bg-rose-950/60 border border-rose-400 px-3 py-1 text-xs font-black text-rose-700 dark:text-rose-200">
                  ✋ سكرو شغال! باقي {formatNumber(turnsLeftAfterSkrew)} أدوار
                </div>
              )}

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] mt-4 mb-1">
                دور {currentPlayer.name}
              </h2>
              <p className="text-xs font-bold text-[#64748B] mb-4">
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
                    <span>حد معاه كارت مطابق ({topDiscard.rank === 'SKREW' ? 'سكرو' : topDiscard.rank})؟</span>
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
                        className="px-2.5 py-1.5 rounded-xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] text-xs font-black text-[#1E293B] dark:text-[#F8FAFC]"
                      >
                        ⚡ {p.name}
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
              اختار الكارت اللي نفس رقم ({topDiscard?.rank === 'SKREW' ? 'سكرو' : topDiscard?.rank}) — لو غلط هتاخد +1 كارت عقاب!
            </p>
            <div className="grid grid-cols-2 gap-3 justify-items-center max-w-[200px] mx-auto mb-4">
              {(hands[quickMatchPlayerId] ?? []).map((card, idx) => (
                <SkrewCardView
                  key={card.id}
                  card={card}
                  faceUp={false}
                  badgeText={`كارت ${formatNumber(idx + 1)}`}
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

        {/* PLAYER TURN / POWERS */}
        {(phase === 'PLAYER_TURN' ||
          phase === 'DRAWN_DECISION' ||
          phase === 'POWER_OWN_PEEK' ||
          phase === 'POWER_OPP_PEEK' ||
          phase === 'POWER_BLIND_SWAP' ||
          phase === 'POWER_QUEEN_PEEK' ||
          phase === 'POWER_QUEEN_SWAP') &&
          currentPlayer && (
            <div className="w-full flex flex-col gap-3">
              {/* Opponents compact strip */}
              <div className="flex flex-wrap justify-center gap-2">
                {activePlayers
                  .filter((p) => p.id !== currentPlayer.id)
                  .map((opp) => (
                    <div
                      key={opp.id}
                      className="rounded-2xl qada-card p-2 flex flex-col items-center gap-1"
                    >
                      <span className="text-[11px] font-black text-[#1E293B] dark:text-[#F8FAFC]">
                        {opp.name} ({formatNumber(hands[opp.id]?.length ?? 0)})
                      </span>
                      <div className="flex gap-1">
                        {(hands[opp.id] ?? []).map((c, idx) => {
                          const isTempVisible =
                            tempPeekTarget?.playerId === opp.id && tempPeekTarget?.cardIdx === idx;
                          const canTapOpp =
                            (phase === 'POWER_OPP_PEEK' && !tempPeekTarget) ||
                            (phase === 'POWER_QUEEN_PEEK' && !tempPeekTarget) ||
                            (phase === 'POWER_BLIND_SWAP' && blindSwapOwnIdx !== null);

                          return (
                            <SkrewCardView
                              key={c.id}
                              card={c}
                              faceUp={isTempVisible}
                              size="sm"
                              highlighted={canTapOpp}
                              onClick={
                                canTapOpp
                                  ? () => {
                                      if (phase === 'POWER_OPP_PEEK') {
                                        showTempPeekAndAdvance(opp.id, idx, 'ADVANCE');
                                      } else if (phase === 'POWER_QUEEN_PEEK') {
                                        showTempPeekAndAdvance(opp.id, idx, 'QUEEN_SWAP');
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
                                        setActionMessage(`🔄 ${currentPlayer.name} بدّل كارت مع ${opp.name}!`);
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
                  ))}
              </div>

              {/* Center Table: Deck & Discard OR Drawn Card */}
              <div className="w-full rounded-3xl qada-card p-4 text-center">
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
                          card={{ id: 'deck_top', suit: 'skrew', rank: 'SKREW', points: 0, label: '' }}
                          faceUp={false}
                          highlighted
                          onClick={handleDrawFromDeck}
                        />
                        <span className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC]">
                          اسحب كارت ({formatNumber(deck.length)})
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <SkrewCardView card={topDiscard} faceUp highlighted={Boolean(topDiscard)} />
                        <span className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC]">
                          الرمي المكشوف
                        </span>
                      </div>
                    </div>

                    {!skrewCallerId && (
                      <button
                        type="button"
                        onClick={handleCallSkrew}
                        className="w-full min-h-[48px] rounded-2xl qada-btn-amber text-[#1E293B] text-base font-black flex items-center justify-center gap-2"
                      >
                        <Hand className="w-5 h-5" />
                        <span>إعلان سكرو! ✋ (آخر لفة)</span>
                      </button>
                    )}
                    {topDiscard && (
                      <p className="text-[11px] font-bold text-[#64748B]">
                        أو اضغط على أي كارت من كروتك تحت عشان تبدّله بـ ({topDiscard.label})!
                      </p>
                    )}
                  </div>
                )}

                {phase === 'DRAWN_DECISION' && drawnCard && (
                  <div className="flex flex-col items-center gap-3">
                    <div className="text-xs font-black text-[#0D9488]">سحبت الكارت ده:</div>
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
                    <p className="text-[11px] font-bold text-[#64748B]">
                      أو اختار كارت من كروتك تحت عشان تبدّله معاه!
                    </p>
                  </div>
                )}

                {phase === 'POWER_QUEEN_SWAP' && tempPeekTarget && (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-xs font-black text-[#4F46E5]">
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
              </div>

              {/* Current Player's 2x2 Hand */}
              <div className="w-full rounded-3xl qada-card p-3.5 text-center">
                <div className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] mb-2">
                  كروتك يا {currentPlayer.name}:
                </div>
                <div className="grid grid-cols-2 gap-3 justify-items-center max-w-[200px] mx-auto">
                  {(hands[currentPlayer.id] ?? []).map((card, idx) => {
                    const isTempOwn =
                      tempPeekTarget?.playerId === currentPlayer.id && tempPeekTarget?.cardIdx === idx;
                    const canTapOwn =
                      (phase === 'PLAYER_TURN' && Boolean(topDiscard)) ||
                      phase === 'DRAWN_DECISION' ||
                      (phase === 'POWER_OWN_PEEK' && !tempPeekTarget) ||
                      (phase === 'POWER_BLIND_SWAP' && blindSwapOwnIdx === null) ||
                      phase === 'POWER_QUEEN_SWAP';

                    return (
                      <SkrewCardView
                        key={card.id}
                        card={card}
                        faceUp={isTempOwn}
                        highlighted={
                          blindSwapOwnIdx === idx ||
                          phase === 'DRAWN_DECISION' ||
                          phase === 'POWER_OWN_PEEK' ||
                          phase === 'POWER_QUEEN_SWAP'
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
            <div className="rounded-3xl qada-card p-4 text-center">
              <Trophy className="w-8 h-8 text-[#F59E0B] mx-auto mb-1" />
              <h2 className="text-lg font-black text-[#1E293B] dark:text-[#F8FAFC]">
                {roundHeadline}
              </h2>
            </div>

            {activePlayers.map((p) => {
              const pCards = hands[p.id] ?? [];
              const sum = pCards.reduce((a, c) => a + c.points, 0);
              return (
                <div key={p.id} className="rounded-2xl qada-card p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-black text-sm text-[#1E293B] dark:text-[#F8FAFC]">
                      {p.name}
                    </span>
                    <span className="rounded-xl bg-[#FEF3C7] text-[#92400E] px-2.5 py-0.5 text-xs font-black tabular-nums">
                      المجموع: {formatNumber(sum)} نقطة
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pCards.map((c) => (
                      <SkrewCardView key={c.id} card={c} faceUp size="sm" />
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
