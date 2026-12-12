import { useEffect, useState } from 'react';
import { apiUrl } from '../config/api';
import { colorForConstructorId } from '../config/teamColors';

/**
 * Current driver grid from the backend (/api/drivers):
 * { season, round, drivers: [...] } in championship order. Nothing is hardcoded.
 */
const useDriverGrid = () => {
  const [grid, setGrid] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(apiUrl('/api/drivers'), { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Drivers API error: ${res.status}`);
        return res.json();
      })
      .then((data) => setGrid(data))
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('Failed to load drivers:', err);
          setError(err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return { grid, drivers: grid?.drivers || [], loading, error };
};

export const driverFullName = (d) => [d?.givenName, d?.familyName].filter(Boolean).join(' ');

/** Live team colour from OpenF1, else the constructor's palette colour. */
export const driverTeamColor = (d) => d?.teamColour || colorForConstructorId(d?.constructorId);

export const driverInitials = (d) =>
  [d?.givenName, d?.familyName].filter(Boolean).map((p) => p[0]).join('').toUpperCase() || '--';

export const driverAge = (dateOfBirth, now = new Date()) => {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
};

export const formatDob = (dateOfBirth) =>
  dateOfBirth
    ? new Date(`${dateOfBirth}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    : null;

// Demonym -> ISO 3166 code, only to draw a flag next to the nationality the API returns.
const NATIONALITY_TO_ISO = {
  american: 'US', argentine: 'AR', argentinian: 'AR', australian: 'AU', austrian: 'AT', belgian: 'BE',
  brazilian: 'BR', british: 'GB', canadian: 'CA', chinese: 'CN', colombian: 'CO', danish: 'DK',
  dutch: 'NL', estonian: 'EE', finnish: 'FI', french: 'FR', german: 'DE', indian: 'IN',
  indonesian: 'ID', irish: 'IE', italian: 'IT', japanese: 'JP', mexican: 'MX', monegasque: 'MC',
  'new zealander': 'NZ', polish: 'PL', portuguese: 'PT', russian: 'RU', spanish: 'ES', swedish: 'SE',
  swiss: 'CH', thai: 'TH', venezuelan: 'VE',
};

export const nationalityFlag = (nationality = '') => {
  const iso = NATIONALITY_TO_ISO[nationality.trim().toLowerCase()];
  return iso ? String.fromCodePoint(...[...iso].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '';
};

// Ergast positionText codes for unclassified finishes.
const POSITION_TEXT = { R: 'DNF', D: 'DSQ', W: 'DNS', N: 'NC', E: 'EXC', F: 'DNQ' };

/** "P5", "DNF", "DNS"… for a race result row. */
export const finishLabel = (row) => {
  if (!row) return '—';
  if (/^\d+$/.test(row.positionText || '')) return `P${row.positionText}`;
  return POSITION_TEXT[row.positionText] || row.status || '—';
};

export default useDriverGrid;
