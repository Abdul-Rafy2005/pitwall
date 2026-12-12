import { useEffect, useState } from 'react';
import { apiUrl } from '../config/api';

// A race is treated as finished this long after lights out.
export const RACE_DURATION_MS = 3 * 60 * 60 * 1000;
// Qualifying sessions run about an hour.
export const QUALIFYING_DURATION_MS = 60 * 60 * 1000;

/**
 * Season calendar from the backend (/api/schedule/overview):
 * { season, races, podiums: {round: [P1,P2,P3]}, seasonComplete, nextSeason: {season, races} | null }
 * Nothing about the calendar is hardcoded in the frontend.
 */
const useSeasonOverview = () => {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(apiUrl('/api/schedule/overview'));
        if (!res.ok) throw new Error(`Schedule API error: ${res.status}`);
        const data = await res.json();
        if (!cancelled) {
          setOverview(data);
          setError(null);
        }
      } catch (err) {
        console.error('Failed to load season overview:', err);
        // Keep the last good data on a failed refresh.
        if (!cancelled) setError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    const interval = setInterval(load, 10 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return { overview, loading, error };
};

export const isRaceFinished = (race, now = new Date()) =>
  Boolean(race?.raceUTC) && now.getTime() >= new Date(race.raceUTC).getTime() + RACE_DURATION_MS;

export const isSessionFinished = (utc, durationMs, now = new Date()) =>
  Boolean(utc) && now.getTime() >= new Date(utc).getTime() + durationMs;

/**
 * The next qualifying or race session that has not started yet, searching the
 * current season first and then next season's calendar. Null if none is known.
 */
export const findNextSession = (overview, now = new Date()) => {
  const seasons = [
    { races: overview?.races || [], isNextSeason: false },
    { races: overview?.nextSeason?.races || [], isNextSeason: true },
  ];

  for (const { races, isNextSeason } of seasons) {
    const sessions = races
      .flatMap((race) => [
        { race, key: 'qualifying', name: 'Qualifying', utc: race.qualifyingUTC },
        { race, key: 'race', name: 'Race', utc: race.raceUTC },
      ])
      .filter((s) => s.utc)
      .map((s) => ({ ...s, date: new Date(s.utc), isNextSeason }))
      .sort((a, b) => a.date - b.date);

    const next = sessions.find((s) => s.date > now);
    if (next) return next;
  }
  return null;
};

/** The race weekend that is underway now (qualifying started, race not finished). */
export const findOngoingWeekend = (overview, now = new Date()) =>
  (overview?.races || []).find((race) => {
    const start = race.qualifyingUTC || race.raceUTC;
    return start && now >= new Date(start) && !isRaceFinished(race, now);
  }) || null;

export const shortRaceName = (raceName = '') => raceName.replace(/ Grand Prix$/, ' GP');

/** "Sat, Dec 5" in the viewer's own time zone. */
export const formatSessionDay = (utc) =>
  utc
    ? new Date(utc).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
    : 'TBD';

/** "18:00 GMT+5" in the viewer's own time zone. */
export const formatSessionTime = (utc) =>
  utc
    ? new Date(utc).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
    : '--:--';

export default useSeasonOverview;
