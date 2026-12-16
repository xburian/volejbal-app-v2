import React, { useState, useMemo } from 'react';
import {
  SportEvent,
  User,
  UserStats,
  Badge,
  DuoStats,
  SportConfig,
  SportType,
  SPORT_EMOJI,
  LeaderboardEntry,
  PlayerFormTrend,
  NemesisData,
  EventHealthMetrics,
  ClutchData,
  MonthlyTrend,
  TimeFilter,
} from '../types';
import { useCompactedStatistics } from '../hooks/useCompactedStatistics';
import {
  ArrowLeft,
  Loader2,
  Trophy,
  Flame,
  Ghost,
  HelpCircle,
  Wallet,
  PartyPopper,
  TrendingUp,
  Calendar,
  Users,
  Target,
  BarChart3,
  Star,
  Swords,
  Zap,
  AlertCircle,
  CheckCircle,
  ChevronDown,
  RefreshCw,
} from 'lucide-react';

interface StatsPageProps {
  events: SportEvent[];
  currentUser: User;
  isLoading: boolean;
  onClose: () => void;
  sportConfigs?: SportConfig[];
}

const badgeIcons: Record<string, React.ReactNode> = {
  Flame: <Flame size={24} />,
  Ghost: <Ghost size={24} />,
  HelpCircle: <HelpCircle size={24} />,
  Wallet: <Wallet size={24} />,
  PartyPopper: <PartyPopper size={24} />,
  Star: <Star size={24} />,
  TrendingUp: <TrendingUp size={24} />,
  Zap: <Zap size={24} />,
  Calendar: <Calendar size={24} />,
  CheckCircle: <CheckCircle size={24} />,
};

const badgeColors: Record<string, string> = {
  ironman: 'bg-orange-50/90 dark:bg-orange-950/50 border-orange-200 dark:border-orange-700/50 text-orange-600 dark:text-orange-300',
  ghost: 'bg-slate-50/90 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300',
  maybeMaster: 'bg-yellow-50/90 dark:bg-yellow-950/50 border-yellow-200 dark:border-yellow-700/50 text-yellow-600 dark:text-yellow-300',
  quickPayer: 'bg-green-50/90 dark:bg-green-950/50 border-green-200 dark:border-green-700/50 text-green-600 dark:text-green-300',
  socialButterfly: 'bg-pink-50/90 dark:bg-pink-950/50 border-pink-200 dark:border-pink-700/50 text-pink-600 dark:text-pink-300',
  luckyPlayer: 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-200 dark:border-amber-700/50 text-amber-600 dark:text-amber-300',
  comebackKing: 'bg-blue-50/90 dark:bg-blue-950/50 border-blue-200 dark:border-blue-700/50 text-blue-600 dark:text-blue-300',
  clutchPlayer: 'bg-purple-50/90 dark:bg-purple-950/50 border-purple-200 dark:border-purple-700/50 text-purple-600 dark:text-purple-300',
  consistent: 'bg-teal-50/90 dark:bg-teal-950/50 border-teal-200 dark:border-teal-700/50 text-teal-600 dark:text-teal-300',
  weekdayWarrior: 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-700/50 text-indigo-600 dark:text-indigo-300',
  teamPillar: 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-700/50 text-emerald-600 dark:text-emerald-300',
};

// ── Shared Components ──

function Avatar({ name, photoUrl, size = 32 }: { name: string; photoUrl?: string; size?: number }) {
  const initials = name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="rounded-full bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-200 font-bold flex items-center justify-center"
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {initials}
    </div>
  );
}

function InsufficientData({ message }: { message: string }) {
  return (
    <div className="glass-surface rounded-3xl p-6 text-center text-slate-400 dark:text-slate-500 border-dashed border-2 border-slate-200/80 dark:border-white/10 h-full flex flex-col items-center justify-center">
      <AlertCircle size={24} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

// ── SVG Sparkline ──

function Sparkline({ results }: { results: boolean[] }) {
  if (results.length < 2) return null;
  const width = 120;
  const height = 30;
  const padding = 2;
  const step = (width - padding * 2) / (results.length - 1);

  let wins = 0;
  const points = results
    .slice()
    .reverse()
    .map((won, i) => {
      if (won) wins++;
      const rate = wins / (i + 1);
      const x = padding + i * step;
      const y = height - padding - rate * (height - padding * 2);
      return { x, y, won };
    });

  const linePoints = points.map(p => `${p.x},${p.y}`).join(' ');
  const areaPoints = `${padding},${height - padding} ${linePoints} ${
    padding + (results.length - 1) * step
  },${height - padding}`;

  const lastRate =
    points.length > 0 ? (height - padding - points[points.length - 1].y) / (height - padding * 2) : 0.5;
  const firstRate =
    points.length > 0 ? (height - padding - points[0].y) / (height - padding * 2) : 0.5;
  const trendColor =
    lastRate > firstRate + 0.05 ? '#22c55e' : lastRate < firstRate - 0.05 ? '#ef4444' : '#3b82f6';

  return (
    <svg width={width} height={height} className="inline-block">
      <polygon points={areaPoints} fill={trendColor} opacity={0.15} />
      <polyline
        points={linePoints}
        fill="none"
        stroke={trendColor}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={2.5} fill={p.won ? '#22c55e' : '#ef4444'} />
      ))}
    </svg>
  );
}

// ── Section Cards ──

function LeaderboardCard({
  entries,
  currentUserId,
}: {
  entries: LeaderboardEntry[];
  currentUserId: string;
}) {
  const [showInactive, setShowInactive] = useState(false);
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  if (entries.length === 0) {
    return (
      <InsufficientData message="Nedostatek dat pro žebříček (min. 3 události a 5 zápasů na hráče)" />
    );
  }

  const activeEntries = entries.filter(e => e.activityStatus !== 'inactive');
  const inactiveEntries = entries.filter(e => e.activityStatus === 'inactive');

  const toggleExpand = (userId: string) => {
    setExpandedUserId(prev => (prev === userId ? null : userId));
  };

  const renderTableRows = (list: LeaderboardEntry[], isInactiveGroup = false) =>
    list.map(entry => {
      const isExpanded = expandedUserId === entry.userId;
      return (
        <React.Fragment key={entry.userId}>
          <tr
            onClick={() => toggleExpand(entry.userId)}
            className={`border-b border-slate-100/70 dark:border-white/5 transition-colors cursor-pointer sm:cursor-default ${
              entry.userId === currentUserId
                ? 'bg-blue-50/75 dark:bg-blue-950/45'
                : isInactiveGroup
                  ? 'hover:bg-slate-50/50 dark:hover:bg-white/5'
                  : 'hover:bg-slate-50/70 dark:hover:bg-white/5'
            }`}
          >
            <td className="py-2.5 pr-2 font-bold text-slate-400 dark:text-slate-500">
              {!isInactiveGroup && entry.rank <= 3
                ? ['🥇', '🥈', '🥉'][entry.rank - 1]
                : `${entry.rank}.`}
            </td>
            <td className="py-2.5">
              <div className="flex items-center gap-2">
                <Avatar name={entry.name} photoUrl={entry.photoUrl} size={26} />
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  <span
                    className={`font-medium truncate max-w-[120px] sm:max-w-[180px] ${
                      entry.userId === currentUserId
                        ? 'text-blue-700 dark:text-blue-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {entry.name}
                  </span>
                  {entry.currentStreak && entry.currentStreak >= 2 ? (
                    <span
                      className="inline-flex items-center text-[10px] font-bold text-orange-600 dark:text-orange-300 bg-orange-100/80 dark:bg-orange-950/60 px-1.5 py-0.5 rounded-full"
                      title={`Aktuální série: ${entry.currentStreak} účastí v řadě`}
                    >
                      🔥 {entry.currentStreak}
                    </span>
                  ) : null}
                  {entry.activityStatus === 'lapsing' && !isInactiveGroup && (
                    <span
                      className="inline-flex items-center text-[10px] font-medium text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/60 px-1.5 py-0.5 rounded"
                      title="Hráč vynechal několik posledních událostí"
                    >
                      Pauza
                    </span>
                  )}
                </div>
              </div>
            </td>
            <td className="py-2.5 px-2 hidden sm:table-cell">
              {entry.recentResults && entry.recentResults.length > 0 ? (
                <div className="flex items-center gap-1" title="Poslední zápasy (od nejnovějšího)">
                  {entry.recentResults.map((won, i) => (
                    <span
                      key={i}
                      className={`w-2 h-2 rounded-full inline-block ${
                        won ? 'bg-green-500' : 'bg-red-400'
                      }`}
                    />
                  ))}
                </div>
              ) : (
                <span className="text-slate-300 dark:text-slate-600 text-xs">—</span>
              )}
            </td>
            <td className="text-right py-2.5 px-2 font-bold text-slate-800 dark:text-slate-100">
              <span>{entry.compositeScore}</span>
              <span className="text-xs font-normal text-slate-400 dark:text-slate-500 ml-1">
                ({entry.eloRating})
              </span>
            </td>
            <td className="text-right py-2.5 px-2 text-slate-600 dark:text-slate-300 font-medium">
              {Math.round(entry.winRate * 100)}%
            </td>
            <td className="text-right py-2.5 px-2 text-slate-500 dark:text-slate-400 hidden sm:table-cell">
              {entry.gamesPlayed}
            </td>
            <td className="text-right py-2.5 pl-2 text-slate-500 dark:text-slate-400 hidden sm:table-cell">
              {entry.reliabilityScore}%
            </td>
            <td className="py-2.5 pl-1 sm:hidden text-right text-slate-400">
              <ChevronDown
                size={14}
                className={`inline transition-transform ${isExpanded ? 'rotate-180' : ''}`}
              />
            </td>
          </tr>

          {/* Mobile expandable detail row */}
          {isExpanded && (
            <tr className="sm:hidden bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-100/70 dark:border-white/5">
              <td colSpan={5} className="px-3 py-2.5">
                <div className="flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">Forma:</span>
                    {entry.recentResults && entry.recentResults.length > 0 ? (
                      <div className="flex items-center gap-1">
                        {entry.recentResults.map((won, i) => (
                          <span
                            key={i}
                            className={`w-2 h-2 rounded-full inline-block ${
                              won ? 'bg-green-500' : 'bg-red-400'
                            }`}
                          />
                        ))}
                      </div>
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400">Zápasy: </span>
                    <strong className="text-slate-800 dark:text-slate-100">{entry.gamesPlayed}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Spolehl.: </span>
                    <strong className="text-slate-800 dark:text-slate-100">
                      {entry.reliabilityScore}%
                    </strong>
                  </div>
                </div>
              </td>
            </tr>
          )}
        </React.Fragment>
      );
    });

  return (
    <div className="glass-surface rounded-3xl p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Trophy size={18} className="text-yellow-500" />
            Žebříček
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Klubový index výkonnosti (CPI) — zohledňuje herní sílu, pravidelnost a spolehlivost
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-white/10">
              <th className="text-left py-2 pr-2">#</th>
              <th className="text-left py-2">Hráč</th>
              <th className="text-left py-2 px-2 hidden sm:table-cell">Forma</th>
              <th
                className="text-right py-2 px-2"
                title="Klubový index výkonnosti (CPI): ELO + win rate + docházka + spolehlivost."
              >
                CPI (ELO)
              </th>
              <th className="text-right py-2 px-2">Výhry</th>
              <th className="text-right py-2 px-2 hidden sm:table-cell">Zápasy</th>
              <th
                className="text-right py-2 pl-2 hidden sm:table-cell"
                title="Spolehlivost: 60% docházka + 40% platební morálka"
              >
                Spolehl.
              </th>
              <th className="w-5 sm:hidden" />
            </tr>
          </thead>
          <tbody>{renderTableRows(activeEntries)}</tbody>
        </table>
      </div>

      {inactiveEntries.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/10">
          <button
            type="button"
            onClick={() => setShowInactive(prev => !prev)}
            className="w-full min-h-[40px] flex items-center justify-between py-2 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 glass-pill-control hover:bg-white/70 dark:hover:bg-slate-800/70 rounded-xl transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <span>Neaktivní hráči ({inactiveEntries.length})</span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-normal">
                • delší neúčast
              </span>
            </span>
            <ChevronDown
              size={15}
              className={`transform transition-transform ${showInactive ? 'rotate-180' : ''}`}
            />
          </button>

          {showInactive && (
            <div className="mt-3 overflow-x-auto opacity-80">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-slate-400 dark:text-slate-500 border-b border-slate-200/60 dark:border-white/10">
                    <th className="text-left py-2 pr-2">#</th>
                    <th className="text-left py-2">Hráč</th>
                    <th className="text-left py-2 px-2 hidden sm:table-cell">Forma</th>
                    <th className="text-right py-2 px-2">CPI (ELO)</th>
                    <th className="text-right py-2 px-2">Výhry</th>
                    <th className="text-right py-2 px-2 hidden sm:table-cell">Zápasy</th>
                    <th className="text-right py-2 pl-2 hidden sm:table-cell">Spolehl.</th>
                    <th className="w-5 sm:hidden" />
                  </tr>
                </thead>
                <tbody>{renderTableRows(inactiveEntries, true)}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FormCard({ formTrend }: { formTrend: PlayerFormTrend }) {
  const trendArrow = formTrend.trend === 'up' ? '↑' : formTrend.trend === 'down' ? '↓' : '→';
  const trendColor =
    formTrend.trend === 'up'
      ? 'text-green-600 dark:text-green-400'
      : formTrend.trend === 'down'
        ? 'text-red-600 dark:text-red-400'
        : 'text-slate-500 dark:text-slate-400';

  return (
    <div className="glass-surface rounded-3xl p-5 h-full flex flex-col justify-between">
      <div>
        <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2">
          <TrendingUp size={18} className="text-blue-500 dark:text-blue-400" />
          Moje forma
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Porovnání posledních zápasů s celkovým průměrem
        </p>
      </div>
      <div className="flex items-center gap-4 flex-wrap">
        <Sparkline results={formTrend.recentResults} />
        <div className="flex gap-4">
          {formTrend.last5WinRate !== null && (
            <div className="text-center">
              <div className={`text-lg font-bold ${trendColor}`}>
                {Math.round(formTrend.last5WinRate * 100)}%
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Posledních 5</div>
            </div>
          )}
          <div className="text-center">
            <div className="text-lg font-bold text-slate-700 dark:text-slate-200">
              {Math.round(formTrend.allTimeWinRate * 100)}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Celkově</div>
          </div>
          <div className={`text-2xl font-bold ${trendColor} flex items-center`}>{trendArrow}</div>
        </div>
      </div>
      {formTrend.recentResults.length > 0 && (
        <div className="mt-3 flex gap-1.5 flex-wrap">
          {[...formTrend.recentResults].reverse().map((won, i) => (
            <div
              key={i}
              className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                won
                  ? 'bg-green-100 dark:bg-green-950/70 text-green-700 dark:text-green-300'
                  : 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300'
              }`}
            >
              {won ? 'V' : 'P'}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const DAY_LABELS = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];

function DayHeatmapCard({ heatmap }: { heatmap: number[] }) {
  const max = Math.max(...heatmap, 1);
  return (
    <div className="glass-surface rounded-3xl p-5 h-full">
      <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2">
        <Calendar size={18} className="text-indigo-500 dark:text-indigo-400" />
        Denní rozložení
      </h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
        Ve které dny nejčastěji hrajete
      </p>
      <div className="space-y-2">
        {heatmap.map((count, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 w-6">
              {DAY_LABELS[i]}
            </span>
            <div className="flex-1 bg-slate-200/60 dark:bg-slate-800/70 rounded-full h-5 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-500 transition-all"
                style={{
                  width: `${max > 0 ? (count / max) * 100 : 0}%`,
                  opacity: count > 0 ? 0.45 + (count / max) * 0.55 : 0.1,
                }}
              />
            </div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 w-6 text-right">
              {count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function NemesisCard({ nemesis }: { nemesis: NemesisData }) {
  if (!nemesis.nemesis && !nemesis.favorite) {
    return (
      <InsufficientData message="Nedostatek dat o soupeřích (min. 3 zápasy proti jednomu hráči)" />
    );
  }
  return (
    <div className="glass-surface rounded-3xl p-5 h-full">
      <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2">
        <Swords size={18} className="text-red-500" />
        Soupeři
      </h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
        Hráči, proti kterým máte nejlepší a nejhorší bilanci (min. 3 zápasy)
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {nemesis.favorite && (
          <div className="bg-green-50/90 dark:bg-green-950/45 rounded-2xl p-3 border border-green-200 dark:border-green-700/50">
            <div className="text-xs font-semibold text-green-700 dark:text-green-300 mb-2">
              Oblíbenec 😊
            </div>
            <div className="flex items-center gap-2">
              <Avatar
                name={nemesis.favorite.name}
                photoUrl={nemesis.favorite.photoUrl}
                size={28}
              />
              <div>
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {nemesis.favorite.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Máte {Math.round(nemesis.favorite.winRate * 100)}% výher z{' '}
                  {nemesis.favorite.gamesAgainst} zápasů
                </div>
              </div>
            </div>
          </div>
        )}
        {nemesis.nemesis && (
          <div className="bg-red-50/90 dark:bg-red-950/45 rounded-2xl p-3 border border-red-200 dark:border-red-700/50">
            <div className="text-xs font-semibold text-red-700 dark:text-red-300 mb-2">
              Nemesis 😈
            </div>
            <div className="flex items-center gap-2">
              <Avatar name={nemesis.nemesis.name} photoUrl={nemesis.nemesis.photoUrl} size={28} />
              <div>
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {nemesis.nemesis.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Máte jen {Math.round(nemesis.nemesis.winRate * 100)}% výher z{' '}
                  {nemesis.nemesis.gamesAgainst} zápasů
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ClutchCard({ clutchData }: { clutchData: ClutchData }) {
  if (clutchData.clutchWinRate === null) {
    return (
      <InsufficientData message="Nedostatek těsných setů pro clutch statistiku (min. 5 setů s rozdílem ≤2)" />
    );
  }
  return (
    <div className="glass-surface rounded-3xl p-5 h-full">
      <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2">
        <Zap size={18} className="text-purple-500" />
        Clutch faktor
      </h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
        Výhry v těsných setech (≤2 body rozdíl) vs. jasných setech
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-purple-50/90 dark:bg-purple-950/45 rounded-2xl p-3 text-center border border-purple-200/70 dark:border-purple-700/40">
          <div className="text-lg font-bold text-purple-700 dark:text-purple-300">
            {Math.round(clutchData.clutchWinRate * 100)}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Těsné sety (≤2b)</div>
        </div>
        {clutchData.blowoutWinRate !== null && (
          <div className="bg-slate-50/90 dark:bg-slate-800/70 rounded-2xl p-3 text-center border border-slate-200/70 dark:border-white/10">
            <div className="text-lg font-bold text-slate-700 dark:text-slate-200">
              {Math.round(clutchData.blowoutWinRate * 100)}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Jasné sety (&gt;2b)</div>
          </div>
        )}
      </div>
      <div className="mt-2.5 text-xs text-slate-400 dark:text-slate-500 text-center">
        {clutchData.clutchSetsPlayed} těsných setů odehráno
      </div>
    </div>
  );
}

function PersonalStatsCard({
  stats,
  totalEventsCount,
}: {
  stats: UserStats;
  totalEventsCount: number;
}) {
  const attendanceVsAll =
    totalEventsCount > 0 ? Math.round((stats.eventsJoined / totalEventsCount) * 100) : 0;

  const tiles: {
    icon: React.ReactNode;
    label: string;
    value: string;
    color: string;
    tooltip: string;
  }[] = [
    {
      icon: <Calendar size={18} />,
      label: 'Odehráno',
      value: `${stats.eventsJoined}`,
      color: 'text-blue-600 dark:text-blue-400',
      tooltip: 'Počet událostí, kterých jste se zúčastnili',
    },
    {
      icon: <Target size={18} />,
      label: 'Docházka',
      value: `${attendanceVsAll}%`,
      color: 'text-emerald-600 dark:text-emerald-400',
      tooltip: `Účast na ${stats.eventsJoined} z ${totalEventsCount} všech událostí`,
    },
    ...(stats.gamesPlayed > 0
      ? [
          {
            icon: <Trophy size={18} />,
            label: 'Výhry',
            value: `${stats.gamesWon}/${stats.gamesPlayed} (${Math.round(stats.winRate * 100)}%)`,
            color: 'text-indigo-600 dark:text-indigo-400',
            tooltip: 'Počet vyhraných zápasů / celkem odehraných',
          },
        ]
      : []),
    ...(stats.setsWon + stats.setsLost > 0
      ? [
          {
            icon: <Swords size={18} />,
            label: 'Sety',
            value: `${stats.setsWon}:${stats.setsLost} (${Math.round(stats.setWinRate * 100)}%)`,
            color: 'text-purple-600 dark:text-purple-400',
            tooltip: 'Poměr vyhraných a prohraných setů',
          },
        ]
      : []),
    ...(stats.eloRating
      ? [
          {
            icon: <Star size={18} />,
            label: 'ELO',
            value: `${stats.eloRating}`,
            color: 'text-yellow-600 dark:text-yellow-400',
            tooltip: 'Hodnocení síly hráče. Start 1000, roste s výhrami proti silným soupeřům.',
          },
        ]
      : []),
  ];

  return (
    <div className="glass-surface rounded-3xl p-5 h-full">
      <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
        <Users size={18} className="text-blue-500 dark:text-blue-400" />
        Přehled
      </h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {tiles.map(tile => (
          <div
            key={tile.label}
            className="bg-white/75 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 rounded-2xl p-3 flex flex-col gap-1"
            title={tile.tooltip}
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className={tile.color}>{tile.icon}</span>
              {tile.label}
            </div>
            <div className={`text-lg font-bold ${tile.color} truncate`}>{tile.value}</div>
          </div>
        ))}
      </div>
      {stats.currentStreak > 1 && (
        <div className="mt-3 text-sm text-orange-600 dark:text-orange-300 font-medium flex items-center gap-1.5 bg-orange-50/90 dark:bg-orange-950/50 border border-orange-200/70 dark:border-orange-700/40 px-3 py-1.5 rounded-xl">
          <Flame size={14} />
          Aktuální série: {stats.currentStreak} událostí v řadě
        </div>
      )}
    </div>
  );
}

function BadgesRow({ badges, currentUserId }: { badges: Badge[]; currentUserId: string }) {
  if (badges.length === 0) return null;
  return (
    <div className="glass-surface rounded-3xl p-5">
      <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2">
        <Trophy size={18} className="text-yellow-500" />
        Ocenění
      </h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
        Nejlepší hráč v každé kategorii
      </p>
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 custom-scrollbar">
        {badges.map(badge => (
          <div
            key={badge.type}
            className={`flex-shrink-0 w-40 rounded-2xl border-2 p-4 flex flex-col items-center text-center gap-2 ${
              badgeColors[badge.type] || 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
            } ${badge.userId === currentUserId ? 'ring-2 ring-blue-400 ring-offset-1 dark:ring-offset-slate-900' : ''}`}
          >
            <div className="text-2xl">{badgeIcons[badge.iconName]}</div>
            <div className="font-bold text-sm">{badge.label}</div>
            <Avatar name={badge.userName} photoUrl={badge.photoUrl} size={28} />
            <div className="text-xs font-medium truncate max-w-full">{badge.userName}</div>
            <div className="text-xs opacity-75">{badge.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BestDuos({ duos }: { duos: DuoStats[] }) {
  if (duos.length === 0) return null;
  return (
    <div className="glass-surface rounded-3xl p-5 h-full">
      <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
        <Swords size={18} className="text-indigo-500 dark:text-indigo-400" />
        Nejlepší dvojice
      </h3>
      <div className="space-y-2.5">
        {duos.map((duo, i) => (
          <div
            key={i}
            className={`flex items-center gap-3 p-3 rounded-2xl border ${
              i === 0
                ? 'bg-yellow-50/90 dark:bg-yellow-950/40 border-yellow-200 dark:border-yellow-700/50'
                : 'bg-white/75 dark:bg-slate-800/70 border-slate-200/60 dark:border-white/10'
            }`}
          >
            <span
              className={`w-6 text-right text-sm font-bold ${
                i === 0 ? 'text-yellow-600 dark:text-yellow-400' : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {i === 0 ? '🏆' : `${i + 1}.`}
            </span>
            <div className="flex -space-x-2">
              <Avatar name={duo.players[0].name} photoUrl={duo.players[0].photoUrl} size={28} />
              <Avatar name={duo.players[1].name} photoUrl={duo.players[1].photoUrl} size={28} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                {duo.players[0].name} & {duo.players[1].name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {duo.gamesWon} výher z {duo.gamesPlayed} zápasů ({Math.round(duo.winRate * 100)}%)
                {duo.setsWon + duo.setsLost > 0 && (
                  <span className="ml-1">
                    · sety {duo.setsWon}:{duo.setsLost} ({Math.round(duo.setWinRate * 100)}%)
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EventHealthCard({ health }: { health: EventHealthMetrics }) {
  return (
    <div className="glass-surface rounded-3xl p-5 h-full">
      <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
        <BarChart3 size={18} className="text-emerald-500" />
        Zdraví událostí
      </h3>
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div className="bg-emerald-50/90 dark:bg-emerald-950/45 rounded-2xl p-3 text-center border border-emerald-200/70 dark:border-emerald-700/40">
          <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
            {Math.round(health.avgFillRate * 100)}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Průměrná naplněnost</div>
        </div>
        <div className="bg-slate-50/90 dark:bg-slate-800/70 rounded-2xl p-3 text-center border border-slate-200/70 dark:border-white/10">
          <div className="text-lg font-bold text-slate-700 dark:text-slate-200">
            {health.avgSetMargin}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Průměrný rozdíl setů</div>
        </div>
      </div>
      {health.mostCompetitiveGames.length > 0 && (
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Nejvyrovnanější zápasy
          </div>
          {health.mostCompetitiveGames.map(g => (
            <div
              key={g.eventId}
              className="text-xs text-slate-600 dark:text-slate-300 py-1 border-b border-slate-200/50 dark:border-white/5 last:border-0"
            >
              <span className="font-semibold">{g.eventTitle}</span> ({g.date}) — průměrný rozdíl{' '}
              {g.avgMargin.toFixed(1)} bodů
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MonthlyTrendsCard({ trends }: { trends: MonthlyTrend[] }) {
  if (trends.length < 2) return null;
  const maxEvents = Math.max(...trends.map(t => t.eventCount), 1);
  return (
    <div className="glass-surface rounded-3xl p-5 h-full">
      <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2">
        <BarChart3 size={18} className="text-blue-500 dark:text-blue-400" />
        Měsíční přehled
      </h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
        Počet událostí a průměrná účast v čase
      </p>
      <div className="space-y-2">
        {trends.map(trend => (
          <div key={trend.month} className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 w-16 shrink-0">
              {trend.label}
            </span>
            <div className="flex-1 bg-slate-200/60 dark:bg-slate-800/70 rounded-full h-5 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-500 transition-all"
                style={{
                  width: `${(trend.eventCount / maxEvents) * 100}%`,
                  opacity: 0.45 + (trend.eventCount / maxEvents) * 0.55,
                }}
              />
            </div>
            <span
              className="text-xs text-slate-600 dark:text-slate-300 w-20 text-right shrink-0"
              title={`${trend.eventCount} událostí, ø ${trend.averageAttendance} hráčů`}
            >
              {trend.eventCount}× / ø {trend.averageAttendance}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main Page ──

export const StatsPage: React.FC<StatsPageProps> = ({
  events,
  currentUser,
  isLoading,
  onClose,
  sportConfigs = [],
}) => {
  const [sportFilter, setSportFilter] = useState<SportType | null>(null);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('last3months');

  const filteredEvents = useMemo(
    () => (sportFilter ? events.filter(e => (e.sportType ?? 'volejbal') === sportFilter) : events),
    [events, sportFilter]
  );

  const {
    personalStats,
    monthlyTrends,
    badges,
    duoStats,
    leaderboard,
    formTrend,
    nemesis,
    eventHealth,
    clutchData,
    dayHeatmap,
    isCompacted,
    updatedAt,
    isRecomputing,
    recomputeError,
    recompute,
  } = useCompactedStatistics(events, currentUser, false, sportConfigs, timeFilter, sportFilter);

  const hasEnoughData = filteredEvents.length >= 3;

  const activeSports = useMemo(() => {
    const types = new Set(events.map(e => e.sportType ?? 'volejbal'));
    return sportConfigs.filter(c => types.has(c.type));
  }, [events, sportConfigs]);

  return (
    <div className="relative max-w-5xl mx-auto w-full">
      {isLoading && (
        <div className="absolute inset-0 bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm z-20 flex items-center justify-center rounded-3xl">
          <Loader2 className="animate-spin text-blue-600 dark:text-blue-400" size={36} />
        </div>
      )}

      <div className="hidden md:flex items-center gap-3 mb-6">
        <button
          type="button"
          onClick={onClose}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white glass-pill-control rounded-xl transition-colors cursor-pointer"
          title="Zpět"
        >
          <ArrowLeft size={20} />
        </button>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <BarChart3 size={24} className="text-blue-600 dark:text-blue-400" />
          Statistiky
        </h2>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        {/* Time horizon filter */}
        <div
          className="inline-flex p-1 glass-pill-control rounded-2xl gap-1"
          data-testid="stats-time-filter"
        >
          <button
            type="button"
            onClick={() => setTimeFilter('last3months')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              timeFilter === 'last3months'
                ? 'glass-pill-active text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Poslední 3 měsíce
          </button>
          <button
            type="button"
            onClick={() => setTimeFilter('year')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              timeFilter === 'year'
                ? 'glass-pill-active text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Tento rok
          </button>
          <button
            type="button"
            onClick={() => setTimeFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              timeFilter === 'all'
                ? 'glass-pill-active text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Celá historie
          </button>
        </div>

        {/* Sport filters */}
        {activeSports.length > 1 && (
          <div className="flex flex-wrap gap-1.5" data-testid="stats-sport-filter">
            <button
              type="button"
              onClick={() => setSportFilter(null)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border cursor-pointer ${
                sportFilter === null
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'glass-pill-control text-slate-600 dark:text-slate-300 hover:border-blue-300 dark:hover:border-blue-500/50'
              }`}
            >
              Všechny sporty
            </button>
            {activeSports.map(config => (
              <button
                type="button"
                key={config.type}
                onClick={() => setSportFilter(sportFilter === config.type ? null : config.type)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border flex items-center gap-1 cursor-pointer ${
                  sportFilter === config.type
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'glass-pill-control text-slate-600 dark:text-slate-300 hover:border-blue-300 dark:hover:border-blue-500/50'
                }`}
              >
                <span>{SPORT_EMOJI[config.type] ?? '🏅'}</span>
                {config.label}
              </button>
            ))}
          </div>
        )}

        {/* Compaction status & manual refresh */}
        {timeFilter === 'all' && (
          <div className="w-full flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 glass-surface px-3.5 py-2 rounded-2xl">
            {isCompacted && updatedAt ? (
              <span>
                ⚡ Předpočteno ze serveru (
                {new Date(updatedAt).toLocaleDateString('cs-CZ', {
                  day: 'numeric',
                  month: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                )
              </span>
            ) : (
              <span>📊 Výpočet v reálném čase</span>
            )}
            <button
              type="button"
              onClick={() => recompute()}
              disabled={isRecomputing}
              className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 disabled:opacity-50 font-semibold cursor-pointer"
              title="Přepočítat statistiky na serveru"
            >
              <RefreshCw size={12} className={isRecomputing ? 'animate-spin' : ''} />
              <span>{isRecomputing ? 'Přepočítávám...' : 'Přepočítat'}</span>
            </button>
          </div>
        )}
        {recomputeError && (
          <div className="w-full text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-700/50 px-3 py-1.5 rounded-xl">
            {recomputeError}
          </div>
        )}
      </div>

      {!hasEnoughData ? (
        <div className="text-center py-16 text-slate-400 dark:text-slate-500 glass-surface border-2 border-dashed border-slate-200 dark:border-white/10 rounded-3xl">
          <BarChart3 size={48} className="mx-auto mb-4 text-slate-300 dark:text-slate-600" />
          <p className="text-lg font-medium text-slate-600 dark:text-slate-300">
            Zatím není dostatek dat
          </p>
          <p className="text-sm mt-1">
            {sportFilter
              ? 'Pro tento sport nemáte dostatek událostí.'
              : 'Vytvořte více událostí pro zobrazení statistik.'}
          </p>
        </div>
      ) : (
        /* 12-Column Responsive Bento Grid */
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5" data-testid="stats-bento-grid">
          {/* Row 1: Personal Stats + Form */}
          {personalStats && (
            <div className={formTrend && formTrend.recentResults.length >= 2 ? 'md:col-span-7' : 'md:col-span-12'}>
              <PersonalStatsCard stats={personalStats} totalEventsCount={filteredEvents.length} />
            </div>
          )}
          {formTrend && formTrend.recentResults.length >= 2 && (
            <div className={personalStats ? 'md:col-span-5' : 'md:col-span-12'}>
              <FormCard formTrend={formTrend} />
            </div>
          )}

          {/* Row 2: Full-width Leaderboard */}
          <div className="md:col-span-12">
            <LeaderboardCard entries={leaderboard} currentUserId={currentUser.id} />
          </div>

          {/* Row 3: Day Heatmap + Monthly Trends */}
          {dayHeatmap && (
            <div className={monthlyTrends.length >= 2 ? 'md:col-span-6' : 'md:col-span-12'}>
              <DayHeatmapCard heatmap={dayHeatmap} />
            </div>
          )}
          {monthlyTrends.length >= 2 && (
            <div className={dayHeatmap ? 'md:col-span-6' : 'md:col-span-12'}>
              <MonthlyTrendsCard trends={monthlyTrends} />
            </div>
          )}

          {/* Row 4: Nemesis + Clutch */}
          {nemesis && (
            <div className={clutchData ? 'md:col-span-6' : 'md:col-span-12'}>
              <NemesisCard nemesis={nemesis} />
            </div>
          )}
          {clutchData && (
            <div className={nemesis ? 'md:col-span-6' : 'md:col-span-12'}>
              <ClutchCard clutchData={clutchData} />
            </div>
          )}

          {/* Row 5: Badges */}
          {badges.length > 0 && (
            <div className="md:col-span-12">
              <BadgesRow badges={badges} currentUserId={currentUser.id} />
            </div>
          )}

          {/* Row 6: Best Duos + Event Health */}
          {duoStats.length > 0 && (
            <div className={eventHealth ? 'md:col-span-7' : 'md:col-span-12'}>
              <BestDuos duos={duoStats} />
            </div>
          )}
          {eventHealth && (
            <div className={duoStats.length > 0 ? 'md:col-span-5' : 'md:col-span-12'}>
              <EventHealthCard health={eventHealth} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
