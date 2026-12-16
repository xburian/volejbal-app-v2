import { describe, it, expect } from 'vitest';
import { getWeatherDescription } from './weatherCodes';

describe('getWeatherDescription', () => {
  it('returns Czech label and emoji for known WMO codes', () => {
    expect(getWeatherDescription(0)).toEqual({ label: 'Jasno', emoji: '☀️' });
    expect(getWeatherDescription(1)).toEqual({ label: 'Převážně jasno', emoji: '🌤️' });
    expect(getWeatherDescription(2)).toEqual({ label: 'Polojasno', emoji: '⛅' });
    expect(getWeatherDescription(3)).toEqual({ label: 'Zataženo', emoji: '☁️' });
    expect(getWeatherDescription(45)).toEqual({ label: 'Mlha', emoji: '🌫️' });
    expect(getWeatherDescription(48)).toEqual({ label: 'Mlha s námrazou', emoji: '🌫️' });
    expect(getWeatherDescription(51)).toEqual({ label: 'Mrholení', emoji: '🌦️' });
    expect(getWeatherDescription(55)).toEqual({ label: 'Silné mrholení', emoji: '🌧️' });
    expect(getWeatherDescription(61)).toEqual({ label: 'Slabý déšť', emoji: '🌦️' });
    expect(getWeatherDescription(63)).toEqual({ label: 'Déšť', emoji: '🌧️' });
    expect(getWeatherDescription(65)).toEqual({ label: 'Silný déšť', emoji: '🌧️' });
    expect(getWeatherDescription(73)).toEqual({ label: 'Sněžení', emoji: '🌨️' });
    expect(getWeatherDescription(75)).toEqual({ label: 'Silné sněžení', emoji: '❄️' });
    expect(getWeatherDescription(80)).toEqual({ label: 'Přeháňky', emoji: '🌦️' });
    expect(getWeatherDescription(95)).toEqual({ label: 'Bouřka', emoji: '⛈️' });
    expect(getWeatherDescription(99)).toEqual({ label: 'Bouřka se silnými kroupami', emoji: '⛈️' });
  });

  it('returns fallback description for unknown WMO codes', () => {
    expect(getWeatherDescription(999)).toEqual({ label: 'Neznámé', emoji: '❓' });
    expect(getWeatherDescription(-1)).toEqual({ label: 'Neznámé', emoji: '❓' });
  });
});
