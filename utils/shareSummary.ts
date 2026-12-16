import { SportEvent, SportConfig, SPORT_EMOJI, SportType } from '../types';
import { WeatherData } from '../hooks/useWeather';
import { getWeatherDescription } from './weatherCodes';
import { getJoinedHeadcount } from './pricing';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';

function formatCzechDate(dateStr: string): string {
  try {
    return format(new Date(dateStr + 'T00:00:00'), 'EEE d. M. yyyy', { locale: cs });
  } catch {
    return dateStr;
  }
}

function buildEventUrl(originUrl: string, eventId: string): string {
  const base = originUrl.replace(/\/+$/, '');
  return `${base}/?event=${encodeURIComponent(eventId)}&view=detail`;
}

/**
 * Format a WhatsApp/Messenger-friendly invitation for a sport event.
 */
export function formatEventInvite(
  event: SportEvent,
  sportConfig: SportConfig,
  costPerPerson: number,
  originUrl: string,
  weather?: WeatherData | null,
): string {
  const sportType = (event.sportType ?? 'volejbal') as SportType;
  const emoji = SPORT_EMOJI[sportType] ?? '🏅';
  const joinedCount = getJoinedHeadcount(event);
  const maxPlayers = sportConfig.maxPlayers;
  const spotsLeft = Math.max(0, maxPlayers - joinedCount);

  const lines: string[] = [
    `${emoji} ${event.title}`,
    `📅 ${formatCzechDate(event.date)} v ${event.time}`,
    `📍 ${event.location}`,
    `👥 Přihlášeno: ${joinedCount}/${maxPlayers}${spotsLeft > 0 ? ` (volná místa: ${spotsLeft})` : ' (plno)'}`,
    `💰 Cena: ${joinedCount > 0 ? `${costPerPerson} Kč / os.` : `${event.totalCost} Kč celkem`}`,
  ];

  if (weather) {
    const desc = getWeatherDescription(weather.weatherCode);
    lines.push(`${desc.emoji} Počasí: ${desc.label}, ${Math.round(weather.tempMax)} °C (srážky ${weather.precipChance}%)`);
  }

  if (event.description?.trim()) {
    lines.push(`📝 ${event.description.trim()}`);
  }

  lines.push(`🔗 Přihlásit se: ${buildEventUrl(originUrl, event.id)}`);
  return lines.join('\n');
}

/**
 * Format a payment reminder message listing unpaid joined players (and guests).
 */
export function formatPaymentReminder(
  event: SportEvent,
  costPerPerson: number,
  accountNumber: string,
): string {
  const unpaidParticipants = (event.participants || []).filter(p => p.status === 'joined' && !p.hasPaid);
  const unpaidGuests = (event.guests || []).filter(g => g.status === 'joined' && !g.hasPaid);

  const names: string[] = [
    ...unpaidParticipants.map(p => p.name),
    ...unpaidGuests.map(g => `${g.name} (host – ${g.invitedByName})`),
  ];

  const lines: string[] = [
    `💸 Připomínka platby: ${event.title} (${formatCzechDate(event.date)})`,
    `Částka: ${costPerPerson} Kč / os.`,
  ];

  if (accountNumber.trim()) {
    lines.push(`Číslo účtu: ${accountNumber.trim()}`);
  }

  if (names.length > 0) {
    lines.push(`Nezaplaceno (${names.length}): ${names.join(', ')}`);
  } else {
    lines.push('Všichni účastníci již zaplatili.');
  }

  return lines.join('\n');
}

/**
 * Format generated teams (and score/winner if present) for chat sharing.
 */
export function formatTeamsSummary(event: SportEvent): string {
  if (!event.teams || event.teams.length < 2) {
    return `${event.title} (${formatCzechDate(event.date)}) — týmy zatím nejsou rozlosovány.`;
  }

  const name0 = event.teamNames?.[0] ?? 'Tým 1';
  const name1 = event.teamNames?.[1] ?? 'Tým 2';
  const list0 = event.teams[0].map(m => `• ${m.name}`).join('\n');
  const list1 = event.teams[1].map(m => `• ${m.name}`).join('\n');

  const lines: string[] = [
    `🏐 Rozdělení týmů — ${event.title} (${formatCzechDate(event.date)})`,
    '',
    `🔵 ${name0} (${event.teams[0].length}):`,
    list0 || '• (prázdný)',
    '',
    `🟠 ${name1} (${event.teams[1].length}):`,
    list1 || '• (prázdný)',
  ];

  if (event.score && event.score.length > 0) {
    const scoreStr = event.score.map(([a, b]) => `${a}:${b}`).join(', ');
    lines.push('', `📊 Skóre setů: ${scoreStr}`);
  }

  if (event.winningTeam !== undefined) {
    const winnerName = event.teamNames?.[event.winningTeam] ?? `Tým ${event.winningTeam + 1}`;
    lines.push(`🏆 Výherce: ${winnerName}`);
  }

  return lines.join('\n');
}
