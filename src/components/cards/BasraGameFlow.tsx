import React, { useMemo, useState } from 'react';
import { Award, Check, Flame, Layers, Sparkles, Trophy, Users } from 'lucide-react';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { Player, RoundDelta } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { GameFX } from '../../utils/gameFX';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { ConfirmModal } from '../ConfirmModal';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { SubtleConfettiBurst } from '../SubtleConfettiBurst';
import { TopBar } from '../TopBar';

interface BasraGameFlowProps {
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

type Suit = 'hearts' | 'diamonds' | 'spades' | 'clubs';
type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  numVal: number; // 1..10 for numeric, 11=J, 12=Q, 13=K
}

type BasraPhase =
  | 'READY'
  | 'PASS_TURN'
  | 'PLAYER_TURN'
  | 'RESULT_BREAKDOWN'
  | 'LEADERBOARD';

const SUIT_CHAR: Record<Suit, string> = {
  hearts: '♥',
  diamonds: '♦',
  spades: '♠',
  clubs: '♣',
};

function createBasraDeck(): Card[] {
  const suits: Suit[] = ['hearts', 'diamonds', 'spades', 'clubs'];
  const ranks: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck: Card[] = [];
  for (const suit of suits) {
    for (const rank of ranks) {
      const numVal =
        rank === 'A'
          ? 1
          : rank === 'J'
            ? 11
            : rank === 'Q'
              ? 12
              : rank === 'K'
                ? 13
                : Number(rank);
      deck.push({ id: `${suit}_${rank}`, suit, rank, numVal });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function isKomiSeven(c: Card): boolean {
  return c.rank === '7' && c.suit === 'diamonds';
}

/**
 * Finds the maximum set of table card IDs that can be captured together
 * by playing `handCard` using standard Egyptian Basra rules:
 * - J or 7♦ sweeps ALL table cards
 * - Q/K only capture identical ranks
 * - Numeric 1..10 captures all matching rank cards + disjoint subsets summing to target
 */
function findBestBasraCaptureIds(handCard: Card, table: Card[]): string[] {
  if (table.length === 0) return [];
  if (handCard.rank === 'J' || isKomiSeven(handCard)) {
    return table.map((c) => c.id);
  }
  if (handCard.numVal >= 12) {
    return table.filter((c) => c.rank === handCard.rank).map((c) => c.id);
  }

  const target = handCard.numVal;
  const directMatches = table.filter((c) => c.numVal === target).map((c) => c.id);
  const candidates = table.filter((c) => c.numVal < target);

  // Backtracking to pack as many disjoint numeric subsets summing to target
  let bestCombo: string[] = [];
  const used = new Set<string>();

  const findSubset = (
    idx: number,
    currSum: number,
    currIds: string[],
    results: string[][]
  ) => {
    if (currSum === target) {
      results.push([...currIds]);
      return;
    }
    if (currSum > target || idx >= candidates.length) return;
    const c = candidates[idx];
    if (!used.has(c.id)) {
      currIds.push(c.id);
      findSubset(idx + 1, currSum + c.numVal, currIds, results);
      currIds.pop();
    }
    findSubset(idx + 1, currSum, currIds, results);
  };

  const packDisjoint = (collected: string[]) => {
    if (collected.length > bestCombo.length) {
      bestCombo = [...collected];
    }
    const subsets: string[][] = [];
    findSubset(0, 0, [], subsets);
    for (const sub of subsets) {
      if (sub.some((id) => used.has(id))) continue;
      sub.forEach((id) => used.add(id));
      packDisjoint([...collected, ...sub]);
      sub.forEach((id) => used.delete(id));
    }
  };

  packDisjoint([]);
  return [...directMatches, ...bestCombo];
}

/**
 * Checks whether a user-manually-selected set of table card IDs can be
 * partitioned completely into valid captures for `handCard`.
 */
function isValidManualSelection(handCard: Card, selectedTable: Card[]): boolean {
  if (selectedTable.length === 0) return false;
  if (handCard.rank === 'J' || isKomiSeven(handCard)) return true;
  if (handCard.numVal >= 12) {
    return selectedTable.every((c) => c.rank === handCard.rank);
  }
  const target = handCard.numVal;
  const leftover = selectedTable.filter((c) => c.numVal !== target);
  if (leftover.some((c) => c.numVal > target)) return false;
  if (leftover.length === 0) return true;

  const canPartition = (rem: Card[]): boolean => {
    if (rem.length === 0) return true;
    const n = rem.length;
    for (let mask = 1; mask < 1 << n; mask++) {
      let sum = 0;
      const nextRem: Card[] = [];
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) sum += rem[i].numVal;
        else nextRem.push(rem[i]);
      }
      if (sum === target && canPartition(nextRem)) return true;
    }
    return false;
  };
  return canPartition(leftover);
}

const PlayingCardView: React.FC<{
  card: Card;
  selected?: boolean;
  compact?: boolean;
  onClick?: () => void;
}> = ({ card, selected = false, compact = false, onClick }) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const komi = isKomiSeven(card);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`relative shrink-0 ${
        compact ? 'w-14 h-20 rounded-xl p-1' : 'w-16 h-24 rounded-2xl p-1.5'
      } border-2 shadow-md flex flex-col justify-between transition-all select-none ${
        komi
          ? 'bg-gradient-to-br from-[#FEF08A] to-[#F59E0B] border-[#B45309] text-[#78350F]'
          : 'bg-white border-[#CBD5E1] text-[#0F172A]'
      } ${
        selected
          ? 'ring-4 ring-[#10B981] -translate-y-1.5 scale-105'
          : onClick
            ? 'active:scale-95 hover:-translate-y-0.5'
            : ''
      }`}
    >
      <div
        className={`flex items-center justify-between w-full leading-none font-black ${
          compact ? 'text-xs' : 'text-sm'
        } ${!komi && isRed ? 'text-[#DC2626]' : ''}`}
      >
        <span>{card.rank}</span>
        <span>{SUIT_CHAR[card.suit]}</span>
      </div>

      <div
        className={`my-auto text-center leading-none ${
          compact ? 'text-xl' : 'text-2xl'
        } ${!komi && isRed ? 'text-[#DC2626]' : ''}`}
      >
        {komi ? '🔥' : SUIT_CHAR[card.suit]}
      </div>

      {komi && (
        <span className="text-[8px] font-black text-center leading-none bg-black/15 rounded py-0.5">
          الكومي
        </span>
      )}
    </button>
  );
};

export const BasraGameFlow: React.FC<BasraGameFlowProps> = ({
  players,
  onApplyDeltas,
  onExitToHub,
  onTournamentFinish,
}) => {
  const guard = useTapGuard(300);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    players.slice(0, 4).map((p) => p.id)
  );
  const activePlayers = useMemo(() => {
    const picked = players.filter((p) => selectedIds.includes(p.id));
    return picked.length >= 2 ? picked.slice(0, 4) : players.slice(0, 4);
  }, [players, selectedIds]);

  const [phase, setPhase] = useState<BasraPhase>('READY');
  const [deck, setDeck] = useState<Card[]>([]);
  const [tableCards, setTableCards] = useState<Card[]>([]);
  const [hands, setHands] = useState<Record<string, Card[]>>({});
  const [capturedCounts, setCapturedCounts] = useState<Record<string, number>>({});
  const [basraCounts, setBasraCounts] = useState<Record<string, number>>({});
  const [turnIdx, setTurnIdx] = useState<number>(0);
  const [lastCapturerId, setLastCapturerId] = useState<string | null>(null);

  const [selectedHandCardId, setSelectedHandCardId] = useState<string | null>(null);
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([]);
  const [basraBanner, setBasraBanner] = useState<string | null>(null);
  const [confettiBurst, setConfettiBurst] = useState<boolean>(false);
  const [turnLog, setTurnLog] = useState<string>('');
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [roundHeadline, setRoundHeadline] = useState<string>('');

  const isRoundInProgress = phase !== 'READY' && phase !== 'LEADERBOARD';
  useNavigationGuard(isRoundInProgress, () => setShowExitConfirm(true));

  const startBasraMatch = () => {
    soundManager.unlock();
    const fresh = createBasraDeck();
    let cursor = 0;

    // Deal 4 cards to each player
    const initHands: Record<string, Card[]> = {};
    const initCap: Record<string, number> = {};
    const initBasra: Record<string, number> = {};
    activePlayers.forEach((p) => {
      initHands[p.id] = fresh.slice(cursor, cursor + 4);
      initCap[p.id] = 0;
      initBasra[p.id] = 0;
      cursor += 4;
    });

    // Deal 4 table cards ensuring NO Jack appears initially
    let remaining = fresh.slice(cursor);
    let initialTable: Card[] = [];
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = remaining.slice(0, 4);
      if (candidate.every((c) => c.rank !== 'J')) {
        initialTable = candidate;
        remaining = remaining.slice(4);
        break;
      }
      // Put those 4 at bottom and shuffle remaining
      remaining = [...remaining.slice(4), ...candidate].sort(() => Math.random() - 0.5);
    }
    if (initialTable.length === 0) {
      initialTable = remaining.slice(0, 4);
      remaining = remaining.slice(4);
    }

    setHands(initHands);
    setTableCards(initialTable);
    setDeck(remaining);
    setCapturedCounts(initCap);
    setBasraCounts(initBasra);
    setTurnIdx(0);
    setLastCapturerId(null);
    setSelectedHandCardId(null);
    setSelectedTableIds([]);
    setBasraBanner(null);
    setTurnLog('تم توزيع الكروت — بالتوفيق!');
    GameFX.play('cardFlip');
    setPhase('PASS_TURN');
  };

  const finishMatch = (
    finalCap: Record<string, number>,
    finalBasras: Record<string, number>,
    leftoverTable: Card[],
    capturerId: string | null
  ) => {
    // Award leftover table cards to last capturer
    const adjustedCap = { ...finalCap };
    if (leftoverTable.length > 0 && capturerId && adjustedCap[capturerId] !== undefined) {
      adjustedCap[capturerId] += leftoverTable.length;
    }
    setCapturedCounts(adjustedCap);

    // Majority card count bonus (+3 Basra pts)
    const counts = activePlayers.map((p) => adjustedCap[p.id] ?? 0);
    const maxCap = Math.max(...counts);
    const majorityWinners = activePlayers.filter(
      (p) => (adjustedCap[p.id] ?? 0) === maxCap && maxCap > 0
    );

    const totalScores = activePlayers.map((p) => {
      const basraPts = (finalBasras[p.id] ?? 0) * 10;
      const majPts = majorityWinners.length === 1 && majorityWinners[0].id === p.id ? 3 : 0;
      return { player: p, total: basraPts + majPts, basras: finalBasras[p.id] ?? 0, cards: adjustedCap[p.id] ?? 0 };
    });

    const topPts = Math.max(...totalScores.map((s) => s.total));
    const winners = totalScores.filter((s) => s.total === topPts);

    const deltas: RoundDelta[] = players.map((p) => {
      const entry = totalScores.find((s) => s.player.id === p.id);
      if (!entry) return { playerId: p.id, delta: 0 };
      const bonus = entry.basras * 3 + (winners.some((w) => w.player.id === p.id) ? 4 : 0);
      return { playerId: p.id, delta: Math.max(entry.total > 0 ? 1 : 0, bonus) };
    });

    onApplyDeltas(deltas);
    setRoundDeltas(deltas);
    const headline = `🃏 ${winners.map((w) => w.player.name).join(' و ')} كسب البصرة (${formatNumber(topPts)} نقطة لعبة)!`;
    setRoundHeadline(headline);
    GameFX.play('victoryFanfare');
    setPhase('RESULT_BREAKDOWN');
  };

  const currentPlayer = activePlayers[turnIdx % activePlayers.length];
  const currentHand = currentPlayer ? hands[currentPlayer.id] ?? [] : [];
  const selectedHandCard = currentHand.find((c) => c.id === selectedHandCardId) ?? null;

  const handleSelectHandCard = (card: Card) => {
    soundManager.play('click');
    setSelectedHandCardId(card.id);
    const bestIds = findBestBasraCaptureIds(card, tableCards);
    setSelectedTableIds(bestIds);
  };

  const handleToggleTableCard = (card: Card) => {
    if (!selectedHandCard) return;
    soundManager.play('click');
    setSelectedTableIds((prev) =>
      prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]
    );
  };

  const canCaptureSelected = useMemo(() => {
    if (!selectedHandCard || selectedTableIds.length === 0) return false;
    const picked = tableCards.filter((c) => selectedTableIds.includes(c.id));
    return isValidManualSelection(selectedHandCard, picked);
  }, [selectedHandCard, selectedTableIds, tableCards]);

  const handlePlayCard = () => {
    if (!currentPlayer || !selectedHandCard) return;

    const newHand = currentHand.filter((c) => c.id !== selectedHandCard.id);
    const nextHands = { ...hands, [currentPlayer.id]: newHand };
    let nextTable = [...tableCards];
    const nextCap = { ...capturedCounts };
    const nextBasra = { ...basraCounts };
    let nextCapturer = lastCapturerId;

    if (canCaptureSelected) {
      const capturedCards = tableCards.filter((c) => selectedTableIds.includes(c.id));
      nextTable = tableCards.filter((c) => !selectedTableIds.includes(c.id));
      nextCap[currentPlayer.id] = (nextCap[currentPlayer.id] ?? 0) + capturedCards.length + 1;
      nextCapturer = currentPlayer.id;

      // Check Basra condition: table becomes completely empty!
      // Jack never scores Basra; 7♦ scores Basra if it swept a single card (or identical 7)
      const isKomi = isKomiSeven(selectedHandCard);
      const isBasra =
        nextTable.length === 0 &&
        selectedHandCard.rank !== 'J' &&
        (!isKomi || tableCards.length === 1 || tableCards.every((t) => t.rank === '7'));

      if (isBasra) {
        nextBasra[currentPlayer.id] = (nextBasra[currentPlayer.id] ?? 0) + 1;
        setBasraBanner(`بصرة! 🔥 ${currentPlayer.name} كنس الترابيزة (+10)`);
        setConfettiBurst(true);
        window.setTimeout(() => setConfettiBurst(false), 1800);
        GameFX.play('victoryFanfare');
        triggerHaptic([35, 35, 70]);
        setTurnLog(`🔥 بصرة من ${currentPlayer.name} بكارت ${selectedHandCard.rank}${SUIT_CHAR[selectedHandCard.suit]}!`);
      } else {
        setBasraBanner(null);
        GameFX.play('successChime');
        triggerHaptic(18);
        setTurnLog(
          `✅ ${currentPlayer.name} أكل ${formatNumber(capturedCards.length)} كروت على الترابيزة!`
        );
      }
    } else {
      // Throw onto table
      nextTable = [...tableCards, selectedHandCard];
      setBasraBanner(null);
      GameFX.play('cardFlip');
      setTurnLog(
        `🃏 ${currentPlayer.name} نزل ${selectedHandCard.rank}${SUIT_CHAR[selectedHandCard.suit]} على الأرض`
      );
    }

    setSelectedHandCardId(null);
    setSelectedTableIds([]);
    setCapturedCounts(nextCap);
    setBasraCounts(nextBasra);
    setLastCapturerId(nextCapturer);

    // Check if everyone's hand is empty -> deal next 4 each or end match
    const allEmpty = activePlayers.every((p) => (nextHands[p.id]?.length ?? 0) === 0);
    if (allEmpty) {
      if (deck.length >= activePlayers.length * 4) {
        let cursor = 0;
        const refilled: Record<string, Card[]> = {};
        activePlayers.forEach((p) => {
          refilled[p.id] = deck.slice(cursor, cursor + 4);
          cursor += 4;
        });
        setHands(refilled);
        setDeck(deck.slice(cursor));
        setTableCards(nextTable);
        setTurnIdx((idx) => (idx + 1) % activePlayers.length);
        setPhase('PASS_TURN');
      } else {
        setHands(nextHands);
        setTableCards(nextTable);
        finishMatch(nextCap, nextBasra, nextTable, nextCapturer);
      }
    } else {
      setHands(nextHands);
      setTableCards(nextTable);
      setTurnIdx((idx) => (idx + 1) % activePlayers.length);
      setPhase('PASS_TURN');
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col">
      <SubtleConfettiBurst active={confettiBurst} />
      <TopBar
        title="كوتشينة - بصرة 🃏"
        exitLabel="خروج"
        showSettingsButton
        onExit={() => (isRoundInProgress ? setShowExitConfirm(true) : onExitToHub())}
      />

      <main className="flex-1 w-full max-w-md mx-auto px-4 pb-8 pt-2 flex flex-col items-center justify-center">
        {phase === 'READY' && (
          <div className="w-full flex flex-col items-center text-center">
            <div className="w-24 h-24 mb-4 rounded-3xl bg-gradient-to-br from-[#059669] via-[#10B981] to-[#F59E0B] border-2 border-white shadow-xl flex items-center justify-center">
              <Layers className="w-12 h-12 text-white" />
            </div>
            <h2 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1.5">
              البصرة المصرية الأصلية!
            </h2>
            <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-5 leading-relaxed">
              اجمع أرقام الترابيزة بمجموع كارتك، اكنس بالـ <strong>ولد (J)</strong> أو{' '}
              <strong className="text-amber-600">السبعة الكومي (7♦)</strong>، واعمل بصرة (+10)!
            </p>

            {players.length > 4 && (
              <div className="w-full rounded-3xl qada-card p-3.5 mb-4 text-right">
                <div className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5 mb-2">
                  <Users className="w-4 h-4 text-[#10B981]" />
                  <span>اختر 2 إلى 4 لاعبين ({formatNumber(selectedIds.length)}/4):</span>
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
                            if (prev.length >= 4) return prev;
                            return [...prev, p.id];
                          });
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-black border ${
                          picked
                            ? 'bg-[#10B981] text-white border-[#6EE7B7]'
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

            <button
              type="button"
              onClick={guard(startBasraMatch)}
              className="w-full max-w-[280px] min-h-[56px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2"
            >
              <Sparkles className="w-5 h-5" />
              <span>ابدأ توزيع الورق!</span>
            </button>
          </div>
        )}

        {(phase === 'PASS_TURN' || phase === 'PLAYER_TURN') && currentPlayer && (
          <div className="w-full flex flex-col gap-3">
            {basraBanner && (
              <div className="w-full rounded-2xl bg-gradient-to-r from-[#F59E0B] to-[#EF4444] text-white px-4 py-2.5 text-center font-black text-base shadow-lg flex items-center justify-center gap-2">
                <Flame className="w-5 h-5" />
                <span>{basraBanner}</span>
              </div>
            )}

            {turnLog && (
              <div className="text-center text-xs font-extrabold text-[#475569] dark:text-[#CBD5E1]">
                {turnLog}
              </div>
            )}

            {/* Score Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {activePlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className={`rounded-2xl px-2.5 py-1.5 border text-center ${
                    idx === turnIdx % activePlayers.length
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/60 border-[#10B981]'
                      : 'bg-white/80 dark:bg-slate-900/70 border-[#E7DEC8] dark:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-black truncate text-[#1E293B] dark:text-[#F8FAFC]">
                    {p.name}
                  </div>
                  <div className="text-[10px] font-extrabold text-[#059669] tabular-nums">
                    {formatNumber(capturedCounts[p.id] ?? 0)} ورق · {formatNumber(basraCounts[p.id] ?? 0)} بصرة
                  </div>
                </div>
              ))}
            </div>

            {/* Table Area */}
            <div className="w-full rounded-3xl bg-gradient-to-br from-[#065F46] to-[#064E3B] border-4 border-[#047857] p-4 shadow-xl min-h-[150px] flex flex-col items-center justify-center">
              <div className="text-[11px] font-black text-emerald-200 mb-2 tabular-nums">
                الأرض ({formatNumber(tableCards.length)} كارت) · باقي في الكوتشينة {formatNumber(deck.length)}
              </div>
              {tableCards.length === 0 ? (
                <div className="text-sm font-black text-emerald-300/75 py-6">
                  الترابيزة فاضية! 🔥
                </div>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  {tableCards.map((c) => (
                    <PlayingCardView
                      key={c.id}
                      card={c}
                      compact
                      selected={selectedTableIds.includes(c.id)}
                      onClick={phase === 'PLAYER_TURN' ? () => handleToggleTableCard(c) : undefined}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Pass Screen OR Player Hand */}
            {phase === 'PASS_TURN' ? (
              <div className="w-full rounded-3xl qada-card p-5 text-center">
                <h3 className="text-xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1">
                  دور {currentPlayer.name}
                </h3>
                <p className="text-xs font-bold text-[#64748B] mb-4">
                  سلّم الموبايل لـ {currentPlayer.name} عشان يشوف ورقه في السِر!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    GameFX.play('cardFlip');
                    setPhase('PLAYER_TURN');
                  }}
                  className="w-full min-h-[52px] rounded-2xl bakasa-btn-green text-white text-lg font-black"
                >
                  أنا {currentPlayer.name} — اكشف ورقي
                </button>
              </div>
            ) : (
              <div className="w-full rounded-3xl qada-card p-4 text-center">
                <div className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] mb-3">
                  ورقك يا {currentPlayer.name} — اختار كارت تلعبه:
                </div>
                <div className="flex flex-wrap justify-center gap-2.5 mb-4">
                  {currentHand.map((c) => (
                    <PlayingCardView
                      key={c.id}
                      card={c}
                      selected={selectedHandCardId === c.id}
                      onClick={() => handleSelectHandCard(c)}
                    />
                  ))}
                </div>

                {selectedHandCard ? (
                  <button
                    type="button"
                    onClick={handlePlayCard}
                    className={`w-full min-h-[52px] rounded-2xl text-white text-base font-black flex items-center justify-center gap-2 ${
                      canCaptureSelected ? 'bakasa-btn-green' : 'qada-btn-amber !text-[#1E293B]'
                    }`}
                  >
                    <Check className="w-5 h-5" />
                    <span>
                      {canCaptureSelected
                        ? `اكل ${formatNumber(selectedTableIds.length)} كارت بالـ ${selectedHandCard.rank}${SUIT_CHAR[selectedHandCard.suit]}!`
                        : `نزّل ${selectedHandCard.rank}${SUIT_CHAR[selectedHandCard.suit]} على الأرض`}
                    </span>
                  </button>
                ) : (
                  <div className="text-xs font-bold text-[#64748B]">
                    اضغط على كارت من إيدك عشان تشوف تقدر تاكل بيه إيه!
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {phase === 'RESULT_BREAKDOWN' && (
          <div className="w-full rounded-3xl qada-card p-5 text-center">
            <Trophy className="w-10 h-10 text-[#F59E0B] mx-auto mb-2" />
            <h2 className="text-lg font-black text-[#1E293B] dark:text-[#F8FAFC] mb-3">
              {roundHeadline}
            </h2>
            <div className="flex flex-col gap-2 mb-5 text-right">
              {activePlayers.map((p) => {
                const cap = capturedCounts[p.id] ?? 0;
                const basras = basraCounts[p.id] ?? 0;
                const maxCap = Math.max(...activePlayers.map((ap) => capturedCounts[ap.id] ?? 0));
                const isMaj =
                  cap === maxCap &&
                  activePlayers.filter((ap) => (capturedCounts[ap.id] ?? 0) === maxCap).length === 1;
                const total = basras * 10 + (isMaj ? 3 : 0);
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-3 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-black text-[#1E293B] dark:text-[#F8FAFC]">
                        {p.name}
                      </div>
                      <div className="text-[11px] font-bold text-[#64748B] tabular-nums">
                        {formatNumber(cap)} كارت {isMaj ? '(أكثرية +3 🏆)' : ''} · {formatNumber(basras)} بصرة (+{formatNumber(basras * 10)})
                      </div>
                    </div>
                    <div className="text-lg font-black text-[#059669] tabular-nums">
                      {formatNumber(total)} ن
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPhase('LEADERBOARD')}
              className="w-full min-h-[54px] rounded-2xl bakasa-btn-green text-white text-lg font-black flex items-center justify-center gap-2"
            >
              <Award className="w-5 h-5" />
              <span>لوحة الشرف النهائية</span>
            </button>
          </div>
        )}

        {phase === 'LEADERBOARD' && (
          <LeaderboardScreen
            players={players}
            deltas={roundDeltas}
            summaryHeadline={roundHeadline}
            isTournamentMode={Boolean(onTournamentFinish)}
            onNewRound={startBasraMatch}
            onFinishGame={() =>
              onTournamentFinish ? onTournamentFinish(roundDeltas) : onExitToHub()
            }
          />
        )}
      </main>

      <ConfirmModal
        open={showExitConfirm}
        title="متأكد إنك عايز تخرج؟"
        message="دور البصرة شغال! لو خرجت النقاط الحالية مش هتتحفظ."
        confirmLabel="نعم، اخرج"
        cancelLabel="كمّل لعب"
        onConfirm={() => {
          setShowExitConfirm(false);
          onExitToHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
