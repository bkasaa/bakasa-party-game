import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  Dice5,
  Flag,
  Home,
  Sparkles,
  Trophy,
  Users,
  X,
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
import {
  BankElHazzBuildingSvg,
  BanknoteStackSvg,
  ClassicBoardPawn,
  TileCornerIllustration,
} from './BankElHazzArtwork';

interface BankElHazzGameFlowProps {
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

type MatchMode = 'fast15' | 'classic';
type Phase = 'READY' | 'PLAYING' | 'RESULT_SUMMARY' | 'LEADERBOARD';

type TileType = 'go' | 'property' | 'station' | 'utility' | 'luck' | 'tax' | 'jail' | 'rest' | 'gotojail';

interface BoardTile {
  index: number;
  name: string;
  shortName: string;
  type: TileType;
  colorHex?: string;
  price?: number;
  baseRent?: number;
  houseCost?: number;
  taxAmount?: number;
}

const BOARD_TILES: BoardTile[] = [
  { index: 0, name: 'البداية (+٢٠٠ ج)', shortName: 'البداية', type: 'go' },
  { index: 1, name: 'شبرا', shortName: 'شبرا', type: 'property', colorHex: '#991B1B', price: 60, baseRent: 15, houseCost: 50 },
  { index: 2, name: 'حظك اليوم', shortName: 'حظك', type: 'luck' },
  { index: 3, name: 'العباسية', shortName: 'العباسية', type: 'property', colorHex: '#991B1B', price: 80, baseRent: 20, houseCost: 50 },
  { index: 4, name: 'محكمة — ضرائب', shortName: 'محكمة', type: 'tax', taxAmount: 120 },
  { index: 5, name: 'محطة مصر', shortName: 'محطة مصر', type: 'station', colorHex: '#1E293B', price: 180, baseRent: 45 },
  { index: 6, name: 'السجن / زيارة', shortName: 'السجن', type: 'jail' },
  { index: 7, name: 'وسط البلد', shortName: 'وسط البلد', type: 'property', colorHex: '#0284C7', price: 120, baseRent: 30, houseCost: 70 },
  { index: 8, name: 'شركة الكهرباء', shortName: 'الكهرباء', type: 'utility', colorHex: '#CA8A04', price: 150, baseRent: 40 },
  { index: 9, name: 'الدقي', shortName: 'الدقي', type: 'property', colorHex: '#0284C7', price: 140, baseRent: 35, houseCost: 70 },
  { index: 10, name: 'المعادي', shortName: 'المعادي', type: 'property', colorHex: '#DB2777', price: 160, baseRent: 42, houseCost: 85 },
  { index: 11, name: 'حظك اليوم', shortName: 'حظك', type: 'luck' },
  { index: 12, name: 'استراحة الكنز', shortName: 'استراحة', type: 'rest' },
  { index: 13, name: 'المهندسين', shortName: 'المهندسين', type: 'property', colorHex: '#EA580C', price: 200, baseRent: 52, houseCost: 100 },
  { index: 14, name: 'مصر الجديدة', shortName: 'م. الجديدة', type: 'property', colorHex: '#EA580C', price: 220, baseRent: 58, houseCost: 100 },
  { index: 15, name: 'حظك اليوم', shortName: 'حظك', type: 'luck' },
  { index: 16, name: 'الزمالك', shortName: 'الزمالك', type: 'property', colorHex: '#DC2626', price: 260, baseRent: 70, houseCost: 125 },
  { index: 17, name: 'محكمة — ضريبة فاخرة', shortName: 'محكمة', type: 'tax', taxAmount: 150 },
  { index: 18, name: 'اذهب للسجن', shortName: 'للسجن', type: 'gotojail' },
  { index: 19, name: 'الشيخ زايد', shortName: 'زايد', type: 'property', colorHex: '#059669', price: 280, baseRent: 75, houseCost: 140 },
  { index: 20, name: 'التجمع الخامس', shortName: 'التجمع', type: 'property', colorHex: '#059669', price: 300, baseRent: 82, houseCost: 140 },
  { index: 21, name: 'حظك اليوم', shortName: 'حظك', type: 'luck' },
  { index: 22, name: 'الساحل الشمالي', shortName: 'الساحل', type: 'property', colorHex: '#1D4ED8', price: 350, baseRent: 98, houseCost: 160 },
  { index: 23, name: 'شرم الشيخ', shortName: 'شرم الشيخ', type: 'property', colorHex: '#1D4ED8', price: 400, baseRent: 115, houseCost: 180 },
];

interface LuckCard {
  id: number;
  text: string;
  cashDelta?: number;
  perPlayerGift?: number;
  moveSteps?: number;
  gotoTile?: number;
}

const EGYPTIAN_LUCK_CARDS: LuckCard[] = [
  { id: 1, text: 'لقيت ٢٠٠ جنيه في جيب جاكيت الشتاء القديم! 🧥💵', cashDelta: 200 },
  { id: 2, text: 'غرامة ركنة صف تاني في وسط البلد.. ادفع ١٠٠ جنيه! 🚓', cashDelta: -100 },
  { id: 3, text: 'عزمت الشلة على كشري التحرير وقهوة سادة (-٩٠ ج) 🍲', cashDelta: -90 },
  { id: 4, text: 'كسبت رهان الماتش مع صحابك (+١٥٠ ج) ⚽🔥', cashDelta: 150 },
  { id: 5, text: 'فاتورة كهرباء شهر أغسطس جت مولعة (-١٣٠ ج) ⚡', cashDelta: -130 },
  { id: 6, text: 'جدتك دعتلك وادتك عيدية محترمة (+٢٥٠ ج) 🎁', cashDelta: 250 },
  { id: 7, text: 'ركبت أوبر وقت الذروة في كوبري أكتوبر (-٨٥ ج) 🚕', cashDelta: -85 },
  { id: 8, text: 'مكافأة شغلك نزلت بدري الشهر ده (+١٨٠ ج) 💼', cashDelta: 180 },
  { id: 9, text: 'شاشة موبايلك اتكسرت وصلّحتها (-١٤٠ ج) 📱💔', cashDelta: -140 },
  { id: 10, text: 'اطلع لخانة البداية وخد ٢٠٠ جنيه فريش! 🏁', gotoTile: 0 },
  { id: 11, text: 'تخفيض جامد في الساحل.. روح على طول للساحل الشمالي! 🏖️', gotoTile: 22 },
  { id: 12, text: 'عيد ميلادك النهاردة! كل لاعب يهديك ٤٠ جنيه 🎉', perPlayerGift: 40 },
  { id: 13, text: 'رجعت فلوس سلفة كنت ناسيها من سنتين (+١٢٠ ج) 🤝', cashDelta: 120 },
  { id: 14, text: 'وقعت في رادار الطريق الدائري.. ادفع ١١٠ جنيه! 📸', cashDelta: -110 },
  { id: 15, text: 'اتقدّم ٣ خطوات قدّام بسرعة! 🏃‍♂️', moveSteps: 3 },
  { id: 16, text: 'بعت لابتوب قديم كان مرمي في الدولاب (+٢٢٠ ج) 💻', cashDelta: 220 },
  { id: 17, text: 'دفعت اشتراك الجيم ومروحتش غير يومين (-٧٥ ج) 🏋️', cashDelta: -75 },
  { id: 18, text: 'عملت جمعية وطلعتلك الأول (+٣٠٠ ج) 🏦', cashDelta: 300 },
  { id: 19, text: 'جبت آيس كريم ومانجا للكل في الحر (-٦٥ ج) 🥭', cashDelta: -65 },
  { id: 20, text: 'روح على محطة مصر تركب القطر السريع 🚂', gotoTile: 5 },
  { id: 21, text: 'عربية الفول عملتلك ساندوتش سبيشيال ومسابقة وكسبت (+٩٠ ج) 🥙', cashDelta: 90 },
  { id: 22, text: 'نسيت محفظتك في البيت واضطريت تستلف (-٥٠ ج) 👛', cashDelta: -50 },
  { id: 23, text: 'القهوجي صبلك شاي زيادة ببلاش ومعاه جائزة (+٦٠ ج) ☕', cashDelta: 60 },
  { id: 24, text: 'صيانة التكييف قبل الصيف خدت تحويشتك (-١٢٥ ج) ❄️', cashDelta: -125 },
  { id: 25, text: 'مبروك! شقتك في الزمالك سعرها زاد وصرفولك عائد (+١٧٠ ج) 🏢', cashDelta: 170 },
];

/**
 * Classic Egyptian Bank El-Hazz perimeter mapping:
 * - Tile 0 (البداية START) sits at Bottom-Left (row: 7, col: 1)
 * - Moves right along bottom edge -> Tile 6 (السجن) at Bottom-Right (row: 7, col: 7)
 * - Moves up along right edge -> Tile 12 (استراحة) at Top-Right (row: 1, col: 7)
 * - Moves left along top edge -> Tile 18 (للسجن) at Top-Left (row: 1, col: 1)
 * - Moves down along left edge (19..23) back to 0.
 */
function getGridPosition(idx: number): { col: number; row: number } {
  if (idx <= 6) return { row: 7, col: idx + 1 };
  if (idx <= 12) return { row: 7 - (idx - 6), col: 7 };
  if (idx <= 18) return { row: 1, col: 7 - (idx - 12) };
  return { row: 1 + (idx - 18), col: 1 };
}

interface BankPlayerState {
  playerId: string;
  cash: number;
  pos: number;
  inJail: boolean;
  bankrupt: boolean;
}

interface OwnedProperty {
  ownerId: string;
  houses: number; // 0..3
}

const PAWN_HEX: Record<Player['color'], string> = {
  pink: '#EC4899',
  blue: '#0EA5E9',
  coral: '#FF6B4A',
  green: '#10B981',
  orange: '#F59E0B',
  plum: '#8B5CF6',
  crimson: '#E11D48',
  indigo: '#6366F1',
  cyan: '#06B6D4',
  lime: '#84CC16',
  amber: '#D97706',
  rose: '#F43F5E',
  sky: '#38BDF8',
  violet: '#7C3AED',
  emerald: '#059669',
  fuchsia: '#D946EF',
};

const DICE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

const ClassicDieFace: React.FC<{ value: number; rolling: boolean }> = ({ value, rolling }) => {
  const pips = DICE_PIPS[value] ?? DICE_PIPS[1];
  return (
    <div
      className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-white border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B] p-0.5 flex items-center justify-center ${
        rolling ? 'animate-spin' : ''
      }`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-label={`نرد ${value}`}>
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r="10.5"
            fill={value === 1 ? '#DC2626' : '#0F172A'}
          />
        ))}
      </svg>
    </div>
  );
};

export const BankElHazzGameFlow: React.FC<BankElHazzGameFlowProps> = ({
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

  const [matchMode, setMatchMode] = useState<MatchMode>('fast15');
  const [phase, setPhase] = useState<Phase>('READY');
  const [bankStates, setBankStates] = useState<BankPlayerState[]>([]);
  const [properties, setProperties] = useState<Record<number, OwnedProperty>>({});
  const [turnIdx, setTurnIdx] = useState<number>(0);
  const [roundNum, setRoundNum] = useState<number>(1);
  const [dice, setDice] = useState<[number, number]>([1, 1]);
  const [isAnimatingMove, setIsAnimatingMove] = useState<boolean>(false);
  const [eventLog, setEventLog] = useState<string>('ابدأ ارمي النرد يا معلم!');
  const [inspectedTile, setInspectedTile] = useState<BoardTile | null>(null);

  const [pendingAction, setPendingAction] = useState<
    | { kind: 'BUY'; tile: BoardTile; playerId: string }
    | { kind: 'UPGRADE'; tile: BoardTile; playerId: string; currentHouses: number }
    | { kind: 'LUCK'; card: LuckCard; playerId: string }
    | { kind: 'DEBT_RESCUE'; playerId: string; debtReason: string }
    | null
  >(null);

  const [showPropsModal, setShowPropsModal] = useState<boolean>(false);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [roundHeadline, setRoundHeadline] = useState<string>('');
  const hopTimersRef = useRef<number[]>([]);

  const clearHopTimers = useCallback(() => {
    hopTimersRef.current.forEach((id) => window.clearTimeout(id));
    hopTimersRef.current = [];
  }, []);
  useEffect(() => () => clearHopTimers(), [clearHopTimers]);

  const isRoundInProgress = phase === 'PLAYING';
  useNavigationGuard(isRoundInProgress, () => setShowExitConfirm(true));

  const startGame = () => {
    soundManager.unlock();
    clearHopTimers();
    setBankStates(
      activePlayers.map((p) => ({
        playerId: p.id,
        cash: 1500,
        pos: 0,
        inJail: false,
        bankrupt: false,
      }))
    );
    setProperties({});
    setTurnIdx(0);
    setRoundNum(1);
    setDice([3, 4]);
    setIsAnimatingMove(false);
    setPendingAction(null);
    setInspectedTile(null);
    setShowPropsModal(false);
    setEventLog(`ابدأ ارمي النرد يا معلم — الكل معاه ١,٥٠٠ جنيه!`);
    GameFX.play('diceRoll');
    setPhase('PLAYING');
  };

  const computeNetWorth = useCallback(
    (pid: string, states: BankPlayerState[], props: Record<number, OwnedProperty>) => {
      const st = states.find((s) => s.playerId === pid);
      if (!st || st.bankrupt) return 0;
      let propSum = 0;
      Object.entries(props).forEach(([idxStr, own]) => {
        if (own.ownerId === pid) {
          const t = BOARD_TILES[Number(idxStr)];
          propSum += (t?.price ?? 0) + own.houses * (t?.houseCost ?? 0);
        }
      });
      return st.cash + propSum;
    },
    []
  );

  const endBankMatch = useCallback(
    (finalStates: BankPlayerState[], finalProps: Record<number, OwnedProperty>, reason: string) => {
      clearHopTimers();
      setInspectedTile(null);
      setShowPropsModal(false);
      setPendingAction(null);
      const ranked = activePlayers
        .map((p) => ({
          player: p,
          worth: computeNetWorth(p.id, finalStates, finalProps),
        }))
        .sort((a, b) => b.worth - a.worth);

      const topWorth = ranked[0]?.worth ?? 0;
      const secondWorth = ranked.find((r) => r.worth < topWorth)?.worth;

      const deltas: RoundDelta[] = players.map((p) => {
        const entry = ranked.find((r) => r.player.id === p.id);
        if (!entry) return { playerId: p.id, delta: 0 };
        if (entry.worth === topWorth) return { playerId: p.id, delta: 6 };
        if (secondWorth !== undefined && entry.worth === secondWorth) return { playerId: p.id, delta: 3 };
        return { playerId: p.id, delta: entry.worth > 0 ? 1 : 0 };
      });
      onApplyDeltas(deltas);
      setRoundDeltas(deltas);
      setRoundHeadline(
        `${reason} 🏆 أغنى إمبراطور: ${ranked[0]?.player.name} (${formatNumber(topWorth)} ج)!`
      );
      GameFX.play('victoryFanfare');
      setPhase('RESULT_SUMMARY');
    },
    [activePlayers, clearHopTimers, computeNetWorth, onApplyDeltas, players]
  );

  const advanceNextTurn = useCallback(
    (latestStates: BankPlayerState[], latestProps: Record<number, OwnedProperty>) => {
      setPendingAction(null);
      setIsAnimatingMove(false);

      const activeSurvivors = latestStates.filter((s) => !s.bankrupt);
      if (activeSurvivors.length <= 1) {
        endBankMatch(latestStates, latestProps, 'إفلاس المنافسين!');
        return;
      }

      let nextIdx = (turnIdx + 1) % activePlayers.length;
      let loops = 0;
      while (latestStates[nextIdx]?.bankrupt && loops < activePlayers.length) {
        nextIdx = (nextIdx + 1) % activePlayers.length;
        loops++;
      }

      let nextRound = roundNum;
      if (nextIdx <= turnIdx) {
        nextRound += 1;
        if (matchMode === 'fast15' && nextRound > 15) {
          endBankMatch(latestStates, latestProps, 'انتهت الـ ١٥ لفة السريعة!');
          return;
        }
        setRoundNum(nextRound);
      }

      setTurnIdx(nextIdx);
    },
    [activePlayers.length, endBankMatch, matchMode, roundNum, turnIdx]
  );

  const resolveLandingTile = useCallback(
    (
      playerId: string,
      tileIdx: number,
      statesSnapshot: BankPlayerState[],
      propsSnapshot: Record<number, OwnedProperty>
    ) => {
      const tile = BOARD_TILES[tileIdx];
      const pName = activePlayers.find((p) => p.id === playerId)?.name ?? '';

      if (tile.type === 'gotojail') {
        GameFX.play('failBuzz');
        const updated = statesSnapshot.map((s) =>
          s.playerId === playerId ? { ...s, pos: 6, inJail: true } : s
        );
        setBankStates(updated);
        setEventLog(`🚓 ${pName} دخل السجن! هيدفع ٥٠ ج كفالة الدور الجاي.`);
        const t = window.setTimeout(() => advanceNextTurn(updated, propsSnapshot), 900);
        hopTimersRef.current.push(t);
        return;
      }

      if (tile.type === 'tax') {
        const tax = tile.taxAmount ?? 100;
        GameFX.play('failBuzz');
        const hasAssets = Object.values(propsSnapshot).some((pr) => pr.ownerId === playerId);
        let needsRescue = false;
        const updated = statesSnapshot.map((s) => {
          if (s.playerId !== playerId) return s;
          const nextCash = s.cash - tax;
          if (nextCash < 0 && hasAssets) {
            needsRescue = true;
            return { ...s, cash: nextCash };
          }
          return { ...s, cash: nextCash, bankrupt: nextCash < 0 };
        });
        setBankStates(updated);
        setEventLog(`⚖️ ${pName} دفع ${formatNumber(tax)} ج في ${tile.name}!`);
        if (needsRescue) {
          setPendingAction({
            kind: 'DEBT_RESCUE',
            playerId,
            debtReason: `ضريبة ${tile.name} (${formatNumber(tax)} ج)`,
          });
          return;
        }
        const t = window.setTimeout(() => advanceNextTurn(updated, propsSnapshot), 850);
        hopTimersRef.current.push(t);
        return;
      }

      if (tile.type === 'luck') {
        const card = EGYPTIAN_LUCK_CARDS[Math.floor(Math.random() * EGYPTIAN_LUCK_CARDS.length)];
        GameFX.play('cardFlip');
        setPendingAction({ kind: 'LUCK', card, playerId });
        return;
      }

      if (tile.type === 'property' || tile.type === 'station' || tile.type === 'utility') {
        const owned = propsSnapshot[tile.index];
        const me = statesSnapshot.find((s) => s.playerId === playerId);
        if (!owned && me && tile.price && me.cash >= tile.price) {
          setPendingAction({ kind: 'BUY', tile, playerId });
          return;
        }
        if (
          owned &&
          owned.ownerId === playerId &&
          tile.houseCost &&
          owned.houses < 3 &&
          me &&
          me.cash >= tile.houseCost
        ) {
          setPendingAction({ kind: 'UPGRADE', tile, playerId, currentHouses: owned.houses });
          return;
        }
        if (owned && owned.ownerId !== playerId) {
          const rent = (tile.baseRent ?? 30) * (1 + owned.houses * 0.75);
          const finalRent = Math.round(rent);
          const ownerName = activePlayers.find((p) => p.id === owned.ownerId)?.name ?? '';
          const hasAssets = Object.values(propsSnapshot).some((pr) => pr.ownerId === playerId);
          let needsRescue = false;
          GameFX.play('failBuzz');
          const updated = statesSnapshot.map((s) => {
            if (s.playerId === playerId) {
              const nc = s.cash - finalRent;
              if (nc < 0 && hasAssets) {
                needsRescue = true;
                return { ...s, cash: nc };
              }
              return { ...s, cash: nc, bankrupt: nc < 0 };
            }
            if (s.playerId === owned.ownerId) {
              return { ...s, cash: s.cash + finalRent };
            }
            return s;
          });
          setBankStates(updated);
          setEventLog(`🏠 ${pName} دفع ${formatNumber(finalRent)} ج إيجار ${tile.name} لـ ${ownerName}!`);
          if (needsRescue) {
            setPendingAction({
              kind: 'DEBT_RESCUE',
              playerId,
              debtReason: `إيجار ${tile.name} لـ ${ownerName} (${formatNumber(finalRent)} ج)`,
            });
            return;
          }
          const t = window.setTimeout(() => advanceNextTurn(updated, propsSnapshot), 950);
          hopTimersRef.current.push(t);
          return;
        }
      }

      setEventLog(`📍 ${pName} وقف في ${tile.name}`);
      const t = window.setTimeout(() => advanceNextTurn(statesSnapshot, propsSnapshot), 650);
      hopTimersRef.current.push(t);
    },
    [activePlayers, advanceNextTurn]
  );

  const handleRollDice = (payBailFirst = false) => {
    if (isAnimatingMove || pendingAction) return;
    const currentSt = bankStates[turnIdx];
    if (!currentSt || currentSt.bankrupt) return;

    setInspectedTile(null);
    setIsAnimatingMove(true);
    GameFX.play('diceRoll');
    triggerHaptic(20);

    let workingStates = [...bankStates];
    if (currentSt.inJail && payBailFirst) {
      workingStates = workingStates.map((s) =>
        s.playerId === currentSt.playerId ? { ...s, cash: s.cash - 50, inJail: false } : s
      );
      setBankStates(workingStates);
    }

    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    setDice([d1, d2]);

    const afterRoll = workingStates.find((s) => s.playerId === currentSt.playerId)!;
    if (afterRoll.inJail) {
      if (d1 === d2) {
        workingStates = workingStates.map((s) =>
          s.playerId === currentSt.playerId ? { ...s, inJail: false } : s
        );
        setBankStates(workingStates);
        setEventLog(`🎲 جوز (${formatNumber(d1)} و ${formatNumber(d2)})! خرج من السجن!`);
      } else {
        setEventLog(`🔒 للأسف مجتش جوز (${formatNumber(d1)}+${formatNumber(d2)}) — استنى الدور الجاي!`);
        const t = window.setTimeout(() => advanceNextTurn(workingStates, properties), 950);
        hopTimersRef.current.push(t);
        return;
      }
    }

    const totalSteps = d1 + d2;
    const stepPos = afterRoll.pos;
    let latestStates = workingStates;

    for (let step = 1; step <= totalSteps; step++) {
      const t = window.setTimeout(() => {
        const nextPos = (stepPos + step) % 24;
        const passedGo = nextPos === 0;
        latestStates = latestStates.map((s) =>
          s.playerId === currentSt.playerId
            ? { ...s, pos: nextPos, cash: s.cash + (passedGo ? 200 : 0) }
            : s
        );
        setBankStates(latestStates);
        GameFX.play('countdownTick');

        if (step === totalSteps) {
          resolveLandingTile(currentSt.playerId, nextPos, latestStates, properties);
        }
      }, 280 + step * 145);
      hopTimersRef.current.push(t);
    }
  };

  const currentSt = bankStates[turnIdx];
  const currentPlayer = activePlayers[turnIdx];

  return (
    <div className="min-h-[100dvh] w-full flex flex-col">
      <TopBar
        title="بنك الحظ"
        exitLabel="خروج"
        showSettingsButton
        onExit={() => (isRoundInProgress ? setShowExitConfirm(true) : onExitToHub())}
      />

      <main className="flex-1 w-full max-w-xl mx-auto px-2.5 pb-6 pt-1 flex flex-col items-center justify-center">
        {phase === 'READY' && (
          <div className="w-full max-w-md flex flex-col items-center text-center px-2">
            <div className="mb-3 rounded-3xl bg-gradient-to-br from-[#FEF08A] via-[#FACC15] to-[#EAB308] border-2 border-[#1E293B] px-5 py-2.5 shadow-xl">
              <BankElHazzBuildingSvg className="w-40 h-28" />
            </div>

            <h2 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1.5">
              بنك الحظ — طبعة مصر الكلاسيك
            </h2>
            <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-4 leading-relaxed">
              اللوحة الصفراء الكلاسيكية! اشتري أراضي في الزمالك والساحل، ابنِ عمارات، واسحب ٢٥ كارت &quot;حظك اليوم&quot;!
            </p>

            <div className="w-full rounded-3xl qada-card p-4 mb-4 text-right flex flex-col gap-3">
              <div>
                <div className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] mb-2">
                  نظام اللعب:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.play('click');
                      setMatchMode('fast15');
                    }}
                    className={`min-h-[48px] rounded-xl text-xs font-black px-2 ${
                      matchMode === 'fast15'
                        ? 'bakasa-btn-green text-white'
                        : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] border border-[#E7DEC8] dark:border-[#334155]'
                    }`}
                  >
                    ⚡ سهرة سريعة (١٥ لفة)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.play('click');
                      setMatchMode('classic');
                    }}
                    className={`min-h-[48px] rounded-xl text-xs font-black px-2 ${
                      matchMode === 'classic'
                        ? 'qada-btn-amber text-[#1E293B]'
                        : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] border border-[#E7DEC8] dark:border-[#334155]'
                    }`}
                  >
                    🏛️ كلاسيكي للإفلاس
                  </button>
                </div>
              </div>

              {players.length > 4 && (
                <div className="pt-2 border-t border-[#F1E8DA] dark:border-[#334155]">
                  <div className="text-xs font-black flex items-center gap-1.5 mb-2">
                    <Users className="w-4 h-4 text-[#F59E0B]" />
                    <span>اختر ٢–٤ لاعبين ({formatNumber(selectedIds.length)}/4):</span>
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
                              ? 'bg-[#F59E0B] text-[#1E293B] border-[#FDE047]'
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
            </div>

            <button
              type="button"
              onClick={guard(startGame)}
              className="w-full max-w-[280px] min-h-[56px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2"
            >
              <Sparkles className="w-5 h-5" />
              <span>ابدأ بنك الحظ!</span>
            </button>
          </div>
        )}

        {phase === 'PLAYING' && currentPlayer && currentSt && (
          <div className="w-full flex flex-col gap-2">
            {/* Compact Player Cash Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {activePlayers.map((p, idx) => {
                const st = bankStates[idx];
                const isTurn = idx === turnIdx;
                const propCount = Object.values(properties).filter((pr) => pr.ownerId === p.id).length;
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl px-2.5 py-1.5 border-2 transition-all ${
                      isTurn
                        ? 'bg-[#FEF08A] dark:bg-amber-950/70 border-[#CA8A04] scale-[1.02] shadow'
                        : 'bg-white/95 dark:bg-slate-900/85 border-[#E7DEC8] dark:border-slate-700'
                    } ${st?.bankrupt ? 'opacity-45 grayscale' : ''}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <ClassicBoardPawn colorHex={PAWN_HEX[p.color]} sizeClass="w-3.5 h-4 shrink-0" />
                      <span className="text-[11px] font-black truncate text-[#1E293B] dark:text-[#F8FAFC]">
                        {p.name}
                      </span>
                    </div>
                    <div className="text-[11px] font-black text-[#047857] dark:text-emerald-300 tabular-nums flex items-center justify-between mt-0.5">
                      <span>{formatNumber(st?.cash ?? 0)} ج</span>
                      <span className="text-[9px] text-[#475569] dark:text-slate-300">
                        🏠 {formatNumber(propCount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Classic Yellow 7x7 Bank El-Hazz Board */}
            <div
              dir="ltr"
              className="relative w-full max-w-[500px] aspect-square mx-auto grid grid-cols-7 grid-rows-7 gap-[2px] sm:gap-[3px] rounded-2xl bg-[#1E293B] p-[3px] sm:p-1.5 border-[3px] border-[#0F172A] shadow-2xl"
            >
              {BOARD_TILES.map((tile) => {
                const { col, row } = getGridPosition(tile.index);
                const owned = properties[tile.index];
                const ownerPlayer = owned
                  ? activePlayers.find((p) => p.id === owned.ownerId)
                  : null;
                const pawnsHere = bankStates
                  .map((s, idx) => ({ state: s, player: activePlayers[idx] }))
                  .filter((x) => !x.state.bankrupt && x.state.pos === tile.index);

                const isGo = tile.type === 'go';
                const isSpecial = tile.type === 'jail' || tile.type === 'rest' || tile.type === 'gotojail';
                const isLuckOrTax = tile.type === 'luck' || tile.type === 'tax';
                const isActiveTile = tile.index === currentSt.pos;

                return (
                  <button
                    key={tile.index}
                    type="button"
                    data-no-tactile="true"
                    onClick={() => {
                      soundManager.play('click');
                      setInspectedTile(tile);
                    }}
                    style={{ gridColumn: col, gridRow: row }}
                    className={`relative rounded-[5px] sm:rounded-lg overflow-hidden flex flex-col justify-between p-[2px] text-center select-none border transition-transform ${
                      isActiveTile
                        ? 'ring-[3px] ring-[#EF4444] border-[#EF4444] shadow-[0_0_12px_rgba(239,68,68,0.85)] z-10 scale-[1.04]'
                        : 'border-[#1E293B]/60'
                    } ${
                      isGo
                        ? 'bg-[#16A34A] text-white'
                        : isLuckOrTax
                          ? 'bg-[#FDE047] text-[#1E293B]'
                          : isSpecial
                            ? 'bg-[#FEF3C7] text-[#1E293B]'
                            : 'bg-[#FFFBEB] text-[#0F172A]'
                    }`}
                  >
                    {/* Color Header Bar for Properties / Stations */}
                    {tile.colorHex && (
                      <div
                        style={{ backgroundColor: tile.colorHex }}
                        className="w-full h-[6px] sm:h-[9px] rounded-[2px] border-b border-[#1E293B] shrink-0 flex items-center justify-center gap-[1px]"
                      >
                        {owned &&
                          owned.houses > 0 &&
                          Array.from({ length: owned.houses }).map((_, hi) => (
                            <span
                              key={hi}
                              className="w-[4px] h-[4px] sm:w-[5px] sm:h-[5px] bg-[#FEF08A] border border-[#0F172A] rounded-[1px]"
                            />
                          ))}
                      </div>
                    )}

                    {/* Corner/Special Tile Illustration */}
                    {(tile.type === 'go' ||
                      tile.type === 'jail' ||
                      tile.type === 'rest' ||
                      tile.type === 'gotojail' ||
                      tile.type === 'luck' ||
                      tile.type === 'tax') && (
                      <div className="mt-0.5 shrink-0">
                        <TileCornerIllustration type={tile.type} />
                      </div>
                    )}

                    <div
                      dir="rtl"
                      className={`text-[7px] sm:text-[9px] font-black leading-tight line-clamp-2 my-auto px-[1px] ${
                        isGo ? 'text-white' : 'text-[#0F172A]'
                      }`}
                    >
                      {tile.shortName}
                    </div>

                    {tile.price && (
                      <div
                        dir="rtl"
                        className="text-[6px] sm:text-[8px] font-black text-[#475569] tabular-nums leading-none pb-[1px]"
                      >
                        {formatNumber(tile.price)} ج
                      </div>
                    )}

                    {tile.taxAmount && (
                      <div
                        dir="rtl"
                        className="text-[6px] sm:text-[8px] font-black text-[#991B1B] tabular-nums leading-none pb-[1px]"
                      >
                        -{formatNumber(tile.taxAmount)}
                      </div>
                    )}

                    {/* Owner Ribbon Dot */}
                    {ownerPlayer && (
                      <div
                        style={{ backgroundColor: PAWN_HEX[ownerPlayer.color] }}
                        className="absolute bottom-[2px] right-[2px] w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border border-white shadow"
                      />
                    )}

                    {/* Pawns currently standing on this tile */}
                    {pawnsHere.length > 0 && (
                      <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-[1px] bg-[#0F172A]/20 pointer-events-none">
                        {pawnsHere.map(({ player }) => (
                          <div key={player.id} className="animate-bounce">
                            <ClassicBoardPawn colorHex={PAWN_HEX[player.color]} />
                          </div>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}

              {/* Classic Yellow-Gold 5x5 Center Board Hub */}
              <div
                dir="rtl"
                style={{ gridColumn: '2 / 7', gridRow: '2 / 7' }}
                className="relative rounded-xl bg-gradient-to-br from-[#FEF08A] via-[#FACC15] to-[#EAB308] border-2 border-[#1E293B] p-1.5 sm:p-2.5 flex flex-col items-center justify-between text-center text-[#1E293B] overflow-hidden"
              >
                {/* Top Round Status & End Button */}
                <div className="flex items-center justify-between w-full text-[10px] sm:text-xs font-black text-[#78350F] tabular-nums z-10">
                  <span className="bg-white/70 border border-[#1E293B]/25 rounded-lg px-2 py-0.5">
                    {matchMode === 'fast15'
                      ? `لفة ${formatNumber(roundNum)} / ١٥`
                      : `لفة ${formatNumber(roundNum)}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => endBankMatch(bankStates, properties, 'انتهت اللعبة بتوافق الشلة!')}
                    className="px-2 py-0.5 rounded-lg bg-[#991B1B] text-white text-[10px] font-black flex items-center gap-1 shadow"
                  >
                    <Flag className="w-3 h-3" />
                    <span>تصفية الحساب</span>
                  </button>
                </div>

                {/* Classic Bank Building + Flanking Money / Card Stacks */}
                <div className="relative w-full flex items-center justify-center gap-1 my-auto">
                  <div className="hidden sm:block -rotate-12 opacity-90">
                    <BanknoteStackSvg tint="pink" className="w-12 h-8" />
                  </div>
                  <BankElHazzBuildingSvg className="w-28 h-20 sm:w-36 sm:h-24 shrink-0" />
                  <div className="hidden sm:block rotate-12 opacity-90">
                    <BanknoteStackSvg tint="green" className="w-12 h-8" />
                  </div>
                </div>

                {/* Real Dice + Event Banner */}
                <div className="flex items-center justify-center gap-2 z-10">
                  <ClassicDieFace value={dice[0]} rolling={isAnimatingMove} />
                  <ClassicDieFace value={dice[1]} rolling={isAnimatingMove} />
                </div>

                <div className="w-full rounded-lg bg-white/80 border border-[#1E293B]/20 px-2 py-1 text-[10px] sm:text-xs font-black text-[#0F172A] leading-snug line-clamp-2 z-10">
                  {eventLog}
                </div>

                {/* Roll Actions */}
                <div className="w-full flex flex-col gap-1 z-10">
                  {currentSt.inJail && !isAnimatingMove && (
                    <button
                      type="button"
                      disabled={currentSt.cash < 50}
                      onClick={() => handleRollDice(true)}
                      className="w-full min-h-[32px] rounded-lg bg-[#991B1B] text-white text-[11px] font-black disabled:opacity-40"
                    >
                      ادفع ٥٠ ج كفالة وارمي النرد 🔓
                    </button>
                  )}
                  <div className="flex items-center gap-1.5 w-full">
                    {Object.values(properties).some((pr) => pr.ownerId === currentSt.playerId) && (
                      <button
                        type="button"
                        disabled={isAnimatingMove || Boolean(pendingAction)}
                        onClick={() => {
                          soundManager.play('click');
                          setShowPropsModal(true);
                        }}
                        className={`shrink-0 min-h-[40px] sm:min-h-[44px] px-2.5 rounded-xl text-[11px] font-black border-2 disabled:opacity-45 ${
                          currentSt.cash < 200
                            ? 'bg-[#FEF08A] border-[#DC2626] text-[#991B1B] animate-pulse'
                            : 'bg-white/95 border-[#1E293B] text-[#0F172A]'
                        }`}
                      >
                        أملاكي 🏘️
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isAnimatingMove || Boolean(pendingAction)}
                      onClick={() => handleRollDice(false)}
                      className="flex-1 min-h-[40px] sm:min-h-[44px] rounded-xl bakasa-btn-green text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Dice5 className="w-4 h-4 sm:w-5 sm:h-5" />
                      <span>
                        {isAnimatingMove ? 'بيتحرك...' : `ارمي النرد (${currentPlayer.name})`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="text-center text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
              اضغط على أي خانة في اللوحة عشان تشوف صك الملكية والإيجار!
            </div>
          </div>
        )}

        {phase === 'RESULT_SUMMARY' && (
          <div className="w-full max-w-md rounded-3xl qada-card p-5 text-center">
            <Trophy className="w-10 h-10 text-[#F59E0B] mx-auto mb-2" />
            <h2 className="text-lg font-black text-[#1E293B] dark:text-[#F8FAFC] mb-4">
              {roundHeadline}
            </h2>
            <div className="flex flex-col gap-2 mb-5 text-right">
              {activePlayers
                .map((p) => ({
                  p,
                  worth: computeNetWorth(p.id, bankStates, properties),
                  cash: bankStates.find((s) => s.playerId === p.id)?.cash ?? 0,
                  propsCount: Object.values(properties).filter((pr) => pr.ownerId === p.id).length,
                }))
                .sort((a, b) => b.worth - a.worth)
                .map(({ p, worth, cash, propsCount }) => (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-3 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-black text-[#1E293B] dark:text-[#F8FAFC]">
                        {p.name}
                      </div>
                      <div className="text-[11px] font-bold text-[#64748B] tabular-nums">
                        كاش {formatNumber(cash)} ج · ممتلكات {formatNumber(propsCount)}
                      </div>
                    </div>
                    <div className="text-base font-black text-[#059669] tabular-nums">
                      {formatNumber(worth)} ج
                    </div>
                  </div>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setPhase('LEADERBOARD')}
              className="w-full min-h-[54px] rounded-2xl bakasa-btn-green text-white text-lg font-black"
            >
              عرض ترتيب القعدة 🏆
            </button>
          </div>
        )}

        {phase === 'LEADERBOARD' && (
          <LeaderboardScreen
            players={players}
            deltas={roundDeltas}
            summaryHeadline={roundHeadline}
            isTournamentMode={Boolean(onTournamentFinish)}
            onNewRound={startGame}
            onFinishGame={() =>
              onTournamentFinish ? onTournamentFinish(roundDeltas) : onExitToHub()
            }
          />
        )}
      </main>

      {/* Title Deed / Tile Inspector Modal */}
      {inspectedTile && (
        <div
          dir="rtl"
          onClick={() => setInspectedTile(null)}
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#FFFBEB] border-[3px] border-[#1E293B] p-4 text-center shadow-2xl"
          >
            {inspectedTile.colorHex && (
              <div
                style={{ backgroundColor: inspectedTile.colorHex }}
                className="w-full h-4 rounded-lg border border-[#1E293B] mb-3"
              />
            )}
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-black text-[#64748B]">صك الخانة</span>
              <button
                type="button"
                onClick={() => setInspectedTile(null)}
                className="w-8 h-8 rounded-lg bg-slate-200 flex items-center justify-center text-[#0F172A]"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-xl font-black text-[#0F172A] mb-2">{inspectedTile.name}</h3>
            {inspectedTile.price ? (
              <div className="space-y-1 text-sm font-bold text-[#334155] tabular-nums">
                <div>السعر: {formatNumber(inspectedTile.price)} جنيه</div>
                <div>الإيجار الأساسي: {formatNumber(inspectedTile.baseRent ?? 0)} جنيه</div>
                {inspectedTile.houseCost && (
                  <div>تكلفة بناء بيت: {formatNumber(inspectedTile.houseCost)} جنيه</div>
                )}
                <div className="pt-2 border-t border-amber-200 text-xs font-black text-[#047857]">
                  {(() => {
                    const own = properties[inspectedTile.index];
                    if (!own) return 'متاحة للشراء';
                    const ownerName = activePlayers.find((p) => p.id === own.ownerId)?.name ?? '';
                    return `ملك ${ownerName} (${formatNumber(own.houses)} بيوت)`;
                  })()}
                </div>
              </div>
            ) : (
              <p className="text-sm font-bold text-[#475569]">
                {inspectedTile.type === 'go' && 'كل ما تعدي هنا تاخد ٢٠٠ جنيه من البنك!'}
                {inspectedTile.type === 'luck' && 'اسحب كارت حظك اليوم وشوف نصيبك!'}
                {inspectedTile.type === 'tax' &&
                  `ضرائب المحكمة: تدفع ${formatNumber(inspectedTile.taxAmount ?? 100)} جنيه`}
                {inspectedTile.type === 'jail' && 'زيارة عادية للسجن أو كفالة ٥٠ جنيه للخروج!'}
                {inspectedTile.type === 'gotojail' && 'المخالفة بتبعتك مباشرة على السجن!'}
                {inspectedTile.type === 'rest' && 'استراحة آمنة بدون أي رسوم أو ضرائب!'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Buy / Upgrade / Luck Card Modal */}
      {pendingAction && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl qada-card p-5 text-center shadow-2xl animate-splash-pop">
            {pendingAction.kind === 'BUY' && (
              <>
                <div
                  style={{ backgroundColor: pendingAction.tile.colorHex ?? '#0EA5E9' }}
                  className="w-full h-3.5 rounded-full border border-[#1E293B] mb-3"
                />
                <Coins className="w-10 h-10 text-[#F59E0B] mx-auto mb-2" />
                <h3 className="text-xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1">
                  تشتري {pendingAction.tile.name}؟
                </h3>
                <p className="text-sm font-bold text-[#64748B] mb-4 tabular-nums">
                  السعر: {formatNumber(pendingAction.tile.price ?? 0)} جنيه · الإيجار:{' '}
                  {formatNumber(pendingAction.tile.baseRent ?? 0)} ج
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const { tile, playerId } = pendingAction;
                      const price = tile.price ?? 0;
                      const updatedStates = bankStates.map((s) =>
                        s.playerId === playerId ? { ...s, cash: s.cash - price } : s
                      );
                      const updatedProps = { ...properties, [tile.index]: { ownerId: playerId, houses: 0 } };
                      setBankStates(updatedStates);
                      setProperties(updatedProps);
                      GameFX.play('successChime');
                      setEventLog(`🏠 مبروك! اشترى ${tile.name} بـ ${formatNumber(price)} ج!`);
                      advanceNextTurn(updatedStates, updatedProps);
                    }}
                    className="min-h-[48px] rounded-2xl bakasa-btn-green text-white font-black text-base"
                  >
                    اشتري! 💵
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.play('click');
                      advanceNextTurn(bankStates, properties);
                    }}
                    className="min-h-[48px] rounded-2xl bg-slate-200 dark:bg-slate-800 text-[#1E293B] dark:text-white font-black text-base"
                  >
                    تخطي
                  </button>
                </div>
              </>
            )}

            {pendingAction.kind === 'UPGRADE' && (
              <>
                <Home className="w-10 h-10 text-[#10B981] mx-auto mb-2" />
                <h3 className="text-xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1">
                  تبني بيت في {pendingAction.tile.name}؟
                </h3>
                <p className="text-sm font-bold text-[#64748B] mb-4 tabular-nums">
                  التكلفة: {formatNumber(pendingAction.tile.houseCost ?? 0)} جنيه (يزود الإيجار +75%!)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const { tile, playerId, currentHouses } = pendingAction;
                      const cost = tile.houseCost ?? 0;
                      const updatedStates = bankStates.map((s) =>
                        s.playerId === playerId ? { ...s, cash: s.cash - cost } : s
                      );
                      const updatedProps = {
                        ...properties,
                        [tile.index]: { ownerId: playerId, houses: currentHouses + 1 },
                      };
                      setBankStates(updatedStates);
                      setProperties(updatedProps);
                      GameFX.play('successChime');
                      setEventLog(`🏗️ اتبنى بيت جديد في ${tile.name}!`);
                      advanceNextTurn(updatedStates, updatedProps);
                    }}
                    className="min-h-[48px] rounded-2xl bakasa-btn-green text-white font-black text-base"
                  >
                    ابني بيت! 🏗️
                  </button>
                  <button
                    type="button"
                    onClick={() => advanceNextTurn(bankStates, properties)}
                    className="min-h-[48px] rounded-2xl bg-slate-200 dark:bg-slate-800 text-[#1E293B] dark:text-white font-black text-base"
                  >
                    كفاية كده
                  </button>
                </div>
              </>
            )}

            {pendingAction.kind === 'LUCK' && (
              <>
                <div className="mx-auto w-24 h-16 rounded-2xl bg-[#FDE047] border-2 border-[#1E293B] flex items-center justify-center mb-3 shadow">
                  <TileCornerIllustration type="luck" />
                </div>
                <h3 className="text-lg font-black text-[#991B1B] mb-1">كارت حظك اليوم!</h3>
                <p className="text-base font-black text-[#1E293B] dark:text-[#F8FAFC] mb-5 leading-relaxed">
                  {pendingAction.card.text}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const { card, playerId } = pendingAction;
                    let updated = [...bankStates];
                    let rescueNeeded = false;
                    const hasAssets = Object.values(properties).some((pr) => pr.ownerId === playerId);
                    if (card.cashDelta) {
                      if (card.cashDelta > 0) GameFX.play('successChime');
                      else GameFX.play('failBuzz');
                      updated = updated.map((s) => {
                        if (s.playerId !== playerId) return s;
                        const nc = s.cash + card.cashDelta!;
                        if (nc < 0 && hasAssets) {
                          rescueNeeded = true;
                          return { ...s, cash: nc };
                        }
                        return { ...s, cash: nc, bankrupt: nc < 0 };
                      });
                    } else if (card.perPlayerGift) {
                      GameFX.play('successChime');
                      const gift = card.perPlayerGift;
                      const givers = updated.filter((s) => !s.bankrupt && s.playerId !== playerId).length;
                      updated = updated.map((s) => {
                        if (s.bankrupt) return s;
                        if (s.playerId === playerId) return { ...s, cash: s.cash + gift * givers };
                        const nc = s.cash - gift;
                        return { ...s, cash: nc, bankrupt: nc < 0 };
                      });
                    } else if (typeof card.gotoTile === 'number') {
                      const target = card.gotoTile;
                      updated = updated.map((s) =>
                        s.playerId === playerId
                          ? { ...s, pos: target, cash: s.cash + (target === 0 ? 200 : 0) }
                          : s
                      );
                    } else if (typeof card.moveSteps === 'number') {
                      updated = updated.map((s) => {
                        if (s.playerId !== playerId) return s;
                        const np = (s.pos + card.moveSteps!) % 24;
                        return { ...s, pos: np, cash: s.cash + (np < s.pos ? 200 : 0) };
                      });
                    }
                    setBankStates(updated);
                    setEventLog(`🎲 ${card.text}`);
                    if (rescueNeeded) {
                      setPendingAction({
                        kind: 'DEBT_RESCUE',
                        playerId,
                        debtReason: card.text,
                      });
                      return;
                    }
                    advanceNextTurn(updated, properties);
                  }}
                  className="w-full min-h-[50px] rounded-2xl qada-btn-amber text-[#1E293B] font-black text-base"
                >
                  نفّذ الكارت! ✨
                </button>
              </>
            )}

            {pendingAction.kind === 'DEBT_RESCUE' && (() => {
              const debtor = bankStates.find((s) => s.playerId === pendingAction.playerId);
              const debtorPlayer = activePlayers.find((p) => p.id === pendingAction.playerId);
              const ownedTiles = Object.entries(properties)
                .filter(([, pr]) => pr.ownerId === pendingAction.playerId)
                .map(([idxStr, pr]) => ({
                  tile: BOARD_TILES[Number(idxStr)],
                  houses: pr.houses,
                }))
                .filter((item) => Boolean(item.tile));
              const isDebtCleared = (debtor?.cash ?? 0) >= 0;

              return (
                <>
                  <Coins className="w-10 h-10 text-[#DC2626] mx-auto mb-1.5" />
                  <h3 className="text-lg font-black text-[#1E293B] dark:text-[#F8FAFC] mb-1">
                    إدارة الأملاك لتغطية الدين 🏘️
                  </h3>
                  <p className="text-xs font-bold text-[#64748B] mb-2">
                    {debtorPlayer?.name} محتاج سيولة بعد: {pendingAction.debtReason}
                  </p>
                  <div
                    className={`rounded-xl py-2 px-3 mb-3 font-black text-base tabular-nums border ${
                      isDebtCleared
                        ? 'bg-[#ECFDF5] border-[#10B981] text-[#047857]'
                        : 'bg-[#FEF2F2] border-[#EF4444] text-[#B91C1C]'
                    }`}
                  >
                    الرصيد الحالي: {formatNumber(debtor?.cash ?? 0)} ج
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-1.5 mb-3 text-right">
                    {ownedTiles.length === 0 ? (
                      <div className="text-xs font-bold text-[#64748B] py-3 text-center">
                        مفيش أملاك متبقية للبيع أو الرهن!
                      </div>
                    ) : (
                      ownedTiles.map(({ tile, houses }) => {
                        const houseRefund = Math.round((tile.houseCost ?? 50) * 0.7);
                        const propRefund = Math.round((tile.price ?? 100) * 0.75);
                        return (
                          <div
                            key={tile.index}
                            className="rounded-xl bg-[#FFFBEB] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC] truncate">
                                {tile.name}
                              </div>
                              <div className="text-[10px] font-bold text-[#64748B] tabular-nums">
                                {houses > 0 ? `${formatNumber(houses)} بيوت` : 'أرض بدون بيوت'}
                              </div>
                            </div>
                            {houses > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  soundManager.play('click');
                                  setBankStates((prev) =>
                                    prev.map((s) =>
                                      s.playerId === pendingAction.playerId
                                        ? { ...s, cash: s.cash + houseRefund }
                                        : s
                                    )
                                  );
                                  setProperties((prev) => ({
                                    ...prev,
                                    [tile.index]: { ...prev[tile.index], houses: houses - 1 },
                                  }));
                                }}
                                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#F59E0B] text-[#1E293B] text-[10px] font-black tabular-nums"
                              >
                                بيع بيت (+{formatNumber(houseRefund)} ج)
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  soundManager.play('click');
                                  setBankStates((prev) =>
                                    prev.map((s) =>
                                      s.playerId === pendingAction.playerId
                                        ? { ...s, cash: s.cash + propRefund }
                                        : s
                                    )
                                  );
                                  setProperties((prev) => {
                                    const next = { ...prev };
                                    delete next[tile.index];
                                    return next;
                                  });
                                }}
                                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-[10px] font-black tabular-nums"
                              >
                                بيع/رهن (+{formatNumber(propRefund)} ج)
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {isDebtCleared ? (
                    <button
                      type="button"
                      onClick={() => {
                        GameFX.play('successChime');
                        setEventLog(`✅ ${debtorPlayer?.name} سوّى أموره وسدد الدين!`);
                        advanceNextTurn(bankStates, properties);
                      }}
                      className="w-full min-h-[48px] rounded-2xl bakasa-btn-green text-white font-black text-base"
                    >
                      سددت الدين — كمّل اللعب ✅
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        GameFX.play('failBuzz');
                        const nextStates = bankStates.map((s) =>
                          s.playerId === pendingAction.playerId ? { ...s, bankrupt: true } : s
                        );
                        const nextProps: Record<number, OwnedProperty> = {};
                        Object.entries(properties).forEach(([idxStr, pr]) => {
                          if (pr.ownerId !== pendingAction.playerId) {
                            nextProps[Number(idxStr)] = pr;
                          }
                        });
                        setBankStates(nextStates);
                        setProperties(nextProps);
                        setEventLog(`🏳️ ${debtorPlayer?.name} أعلن الإفلاس!`);
                        advanceNextTurn(nextStates, nextProps);
                      }}
                      className="w-full min-h-[48px] rounded-2xl bakasa-btn-red text-white font-black text-base"
                    >
                      إعلان الإفلاس 🏳️
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Voluntary Property Management Modal */}
      {showPropsModal && currentSt && currentPlayer && (
        <div
          dir="rtl"
          onClick={() => setShowPropsModal(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl qada-card p-5 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-black text-[#1E293B] dark:text-[#F8FAFC]">
                إدارة أملاك {currentPlayer.name} 🏘️
              </h3>
              <button
                type="button"
                onClick={() => setShowPropsModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[#0F172A] dark:text-white"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs font-bold text-[#059669] mb-3 tabular-nums">
              الكاش الحالي: {formatNumber(currentSt.cash)} جنيه
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2 text-right mb-4">
              {Object.entries(properties)
                .filter(([, pr]) => pr.ownerId === currentSt.playerId)
                .map(([idxStr, pr]) => {
                  const tile = BOARD_TILES[Number(idxStr)];
                  if (!tile) return null;
                  const houseRefund = Math.round((tile.houseCost ?? 50) * 0.7);
                  const propRefund = Math.round((tile.price ?? 100) * 0.75);
                  return (
                    <div
                      key={tile.index}
                      className="rounded-xl bg-[#FFFBEB] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC] truncate">
                          {tile.name}
                        </div>
                        <div className="text-[10px] font-bold text-[#64748B] tabular-nums">
                          إيجار حالي: {formatNumber(Math.round((tile.baseRent ?? 30) * (1 + pr.houses * 0.75)))} ج · {formatNumber(pr.houses)} بيوت
                        </div>
                      </div>
                      {pr.houses > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            GameFX.play('successChime');
                            setBankStates((prev) =>
                              prev.map((s) =>
                                s.playerId === currentSt.playerId ? { ...s, cash: s.cash + houseRefund } : s
                              )
                            );
                            setProperties((prev) => ({
                              ...prev,
                              [tile.index]: { ...prev[tile.index], houses: pr.houses - 1 },
                            }));
                          }}
                          className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#F59E0B] text-[#1E293B] text-[10px] font-black tabular-nums"
                        >
                          بيع بيت (+{formatNumber(houseRefund)} ج)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            GameFX.play('successChime');
                            setBankStates((prev) =>
                              prev.map((s) =>
                                s.playerId === currentSt.playerId ? { ...s, cash: s.cash + propRefund } : s
                              )
                            );
                            setProperties((prev) => {
                              const next = { ...prev };
                              delete next[tile.index];
                              return next;
                            });
                          }}
                          className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-[10px] font-black tabular-nums"
                        >
                          رهن للبنك (+{formatNumber(propRefund)} ج)
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
            <button
              type="button"
              onClick={() => setShowPropsModal(false)}
              className="w-full min-h-[46px] rounded-2xl bakasa-btn-green text-white font-black text-sm"
            >
              تم — رجوع للوحة
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={showExitConfirm}
        title="متأكد إنك عايز تخرج؟"
        message="جولة بنك الحظ شغالة! لو خرجت الفلوس والممتلكات هتضيع."
        confirmLabel="نعم، اخرج"
        cancelLabel="كمّل لعب"
        onConfirm={() => {
          clearHopTimers();
          setShowExitConfirm(false);
          onExitToHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
