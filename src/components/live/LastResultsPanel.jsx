import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { apiUrl } from '../../config/api';

const toNumber = (value) => {
  // Number(null) is 0, which would turn a DNF's missing position into "P0".
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** 83.456 -> "1:23.456"; 5256.635 -> "1:27:36.635" */
const formatDuration = (seconds) => {
  if (!Number.isFinite(seconds)) return null;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = (seconds % 60).toFixed(3).padStart(6, '0');
  return hrs > 0 ? `${hrs}:${String(mins).padStart(2, '0')}:${secs}` : `${mins}:${secs}`;
};

/** Numbers become "+1.672s"; OpenF1 strings such as "+1 LAP" pass through. */
const formatGap = (gap) => {
  if (gap === null || gap === undefined) return null;
  if (typeof gap === 'string') return gap;
  return gap <= 0 ? null : `+${gap.toFixed(3)}s`;
};

/**
 * Session kind decides the layout: a race is classified by finishing order,
 * qualifying by the segment (Q1/Q2/Q3) each driver reached, practice by best lap.
 */
const getSessionKind = (session) => {
  const type = (session?.session_type || '').toLowerCase();
  const name = (session?.session_name || '').toLowerCase();
  if (type === 'qualifying' || name.includes('qualifying') || name.includes('shootout')) return 'qualifying';
  if (type === 'race' || name === 'race' || name === 'sprint') return 'race';
  return 'practice';
};

const lastValue = (arr) => {
  if (!Array.isArray(arr)) return { value: arr ?? null, index: -1 };
  for (let i = arr.length - 1; i >= 0; i -= 1) {
    if (arr[i] !== null && arr[i] !== undefined) return { value: arr[i], index: i };
  }
  return { value: null, index: -1 };
};

const statusOf = (r) => (r.dsq ? 'DSQ' : r.dns ? 'DNS' : r.dnf ? 'DNF' : null);

/** Rows from OpenF1 /session_result (the official classification). */
const rowsFromSessionResult = (results, driverMap, kind, isSprintQuali) => {
  const prefix = isSprintQuali ? 'SQ' : 'Q';
  return results
    .map((r) => {
      const key = String(r.driver_number);
      const driver = driverMap[key] || { number: r.driver_number, name: `Driver #${r.driver_number}`, team: '', teamColor: '#777777', headshot: '' };
      const base = { ...driver, number: r.driver_number, pos: toNumber(r.position), status: statusOf(r) };

      if (kind === 'race') {
        const isWinner = base.pos === 1;
        return {
          ...base,
          laps: r.number_of_laps,
          timeText: isWinner ? formatDuration(toNumber(r.duration)) : formatGap(r.gap_to_leader),
          points: toNumber(r.points),
        };
      }

      if (kind === 'qualifying') {
        // duration/gap are [Q1, Q2, Q3]; the last set time is the one that counts.
        const { value: best, index } = lastValue(r.duration);
        const gap = Array.isArray(r.gap_to_leader) ? r.gap_to_leader[index] : r.gap_to_leader;
        return {
          ...base,
          section: index >= 0 ? `${prefix}${index + 1}` : `${prefix}1`,
          timeText: formatDuration(toNumber(best)),
          gapText: formatGap(toNumber(gap) ?? gap) || (base.pos === 1 ? 'POLE' : null),
        };
      }

      return {
        ...base,
        laps: r.number_of_laps,
        timeText: formatDuration(toNumber(lastValue(r.duration).value)),
        gapText: formatGap(toNumber(r.gap_to_leader) ?? r.gap_to_leader) || (base.pos === 1 ? 'FASTEST' : null),
      };
    })
    .sort((a, b) => {
      if (!Number.isFinite(a.pos)) return 1;
      if (!Number.isFinite(b.pos)) return -1;
      return a.pos - b.pos;
    });
};

/** Fallback when no official classification exists yet: last position + best lap. */
const rowsFromPositionsAndLaps = (positions, laps, driverMap) => {
  const latestPositions = {};
  positions.forEach((p) => {
    const key = String(p.driver_number);
    if (!latestPositions[key] || new Date(p.date) > new Date(latestPositions[key].date)) {
      latestPositions[key] = p;
    }
  });

  const bestLapByDriver = {};
  laps.forEach((lap) => {
    const key = String(lap.driver_number);
    const d = toNumber(lap.lap_duration);
    if (Number.isFinite(d) && d > 0 && (!Number.isFinite(bestLapByDriver[key]) || d < bestLapByDriver[key])) {
      bestLapByDriver[key] = d;
    }
  });

  return Object.values(latestPositions)
    .map((p) => {
      const key = String(p.driver_number);
      const driver = driverMap[key] || { name: `Driver #${p.driver_number}`, team: '', teamColor: '#777777', headshot: '' };
      return {
        ...driver,
        number: p.driver_number,
        pos: toNumber(p.position),
        timeText: formatDuration(bestLapByDriver[key]),
        status: null,
      };
    })
    .filter((row) => Number.isFinite(row.pos))
    .sort((a, b) => a.pos - b.pos);
};

const COLUMNS = {
  race: { template: '54px 70px 4px 78px 1fr 70px 150px 70px', headers: ['', 'POS', '', 'NO', 'DRIVER', 'LAPS', 'TIME / GAP', 'PTS'] },
  qualifying: { template: '54px 70px 4px 78px 1fr 150px 130px', headers: ['', 'POS', '', 'NO', 'DRIVER', 'BEST', 'GAP'] },
  practice: { template: '54px 70px 4px 78px 1fr 70px 150px 130px', headers: ['', 'POS', '', 'NO', 'DRIVER', 'LAPS', 'BEST LAP', 'GAP'] },
};

const StatusPill = ({ label }) => (
  <span
    style={{
      background: 'rgba(255,58,58,0.2)',
      border: '1px solid rgba(255,58,58,0.4)',
      color: '#FF6B6B',
      borderRadius: '999px',
      padding: '4px 10px',
      fontSize: '11px',
      fontWeight: 700,
      fontFamily: 'JetBrains Mono',
    }}
  >
    {label}
  </span>
);

const mono = { fontFamily: 'JetBrains Mono', fontSize: '14px', fontWeight: 700 };

const LastResultsPanel = () => {
  const [results, setResults] = useState([]);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    const load = async () => {
      try {
        const res = await fetch(apiUrl('/api/timing/results/latest'), { signal });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.message || 'Failed to load latest results');

        const latestSession = data.session || null;
        setSession(latestSession);
        const kind = getSessionKind(latestSession);
        const isSprintQuali = /sprint/i.test(latestSession?.session_name || '');

        const driverMap = {};
        (data.drivers || []).forEach((d) => {
          driverMap[String(d.driver_number)] = {
            number: d.driver_number,
            name: d.full_name || d.name_acronym || `Driver #${d.driver_number}`,
            team: d.team_name || '',
            teamColor: d.team_colour ? `#${d.team_colour}` : '#777777',
            headshot: d.headshot_url || '',
          };
        });

        if (Array.isArray(data.results) && data.results.length > 0) {
          setResults(rowsFromSessionResult(data.results, driverMap, kind, isSprintQuali));
          return;
        }

        // No official classification yet: derive from position stream and laps.
        let laps = [];
        if (latestSession?.session_key) {
          const lapsRes = await fetch(apiUrl(`/api/timing/laps/${latestSession.session_key}`), { signal });
          if (lapsRes.ok) laps = await lapsRes.json();
        }
        setResults(rowsFromPositionsAndLaps(data.positions || [], laps, driverMap));
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.error('Results fetch failed:', err);
        setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };

    load();
    return () => controller.abort();
  }, []);

  const kind = getSessionKind(session);
  const columns = COLUMNS[kind];

  // Section headers only make sense for qualifying (Q3 / Q2 / Q1).
  const rows = useMemo(() => {
    let prev = null;
    return results.map((driver) => {
      const section = kind === 'qualifying' ? driver.section || null : null;
      const showSection = section !== null && section !== prev;
      prev = section;
      return { driver, section, showSection };
    });
  }, [results, kind]);

  if (loading) {
    return (
      <div style={{ padding: '40px 5%' }}>
        {[...Array(10)].map((_, i) => (
          <div
            key={i}
            style={{
              height: '64px',
              marginBottom: '8px',
              borderRadius: '8px',
              background: 'linear-gradient(90deg, #1a1a1a 25%, #222 50%, #1a1a1a 75%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 1.5s infinite',
            }}
          />
        ))}
      </div>
    );
  }

  const sessionDate = session?.date_start
    ? new Date(session.date_start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  return (
    <div style={{ padding: '40px 5%', background: '#0a0a0a', minHeight: '100vh' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '28px' }}>
        <div style={{ width: '4px', height: '48px', background: '#E8002D', borderRadius: '2px' }} />
        <div>
          <p style={{ color: '#E8002D', fontSize: '11px', letterSpacing: '0.15em', fontWeight: 700 }}>
            NO SESSION LIVE · LAST SESSION{sessionDate ? ` · ${sessionDate.toUpperCase()}` : ''}
          </p>
          <h2 style={{ color: 'white', fontSize: '24px', fontWeight: 900, fontFamily: 'Titillium Web' }}>
            {session ? `${session.country_name} — ${(session.session_name || '').toUpperCase()}` : 'Latest results'}
          </h2>
          {session?.circuit_short_name && (
            <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '13px', marginTop: '2px' }}>
              {session.circuit_short_name}
              {session.year ? ` · ${session.year}` : ''}
            </p>
          )}
        </div>
      </div>

      {failed || results.length === 0 ? (
        <div
          style={{
            background: '#111',
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.06)',
            padding: '40px',
            textAlign: 'center',
            color: 'rgba(255,255,255,0.5)',
          }}
        >
          {failed ? "Couldn't load the latest results. Try again in a minute." : 'Results for this session are not published yet.'}
        </div>
      ) : (
        <div style={{ background: '#111', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.06)' }}>
          {/* Column headers */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: columns.template,
              gap: '12px',
              padding: '10px 20px',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
              color: 'rgba(255,255,255,0.4)',
              fontSize: '10px',
              letterSpacing: '0.12em',
              fontFamily: 'JetBrains Mono',
            }}
          >
            {columns.headers.map((h, i) => (
              <span key={i} style={{ textAlign: i === columns.headers.length - 1 ? 'right' : 'left' }}>{h}</span>
            ))}
          </div>

          {rows.map(({ driver, section, showSection }, i) => (
            <React.Fragment key={driver.number}>
              {showSection && (
                <div
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    borderTop: '1px solid rgba(255,255,255,0.06)',
                    borderBottom: '1px solid rgba(255,255,255,0.06)',
                    padding: '8px 24px',
                    color: '#BF5FFF',
                    fontSize: '12px',
                    letterSpacing: '0.12em',
                    fontWeight: 700,
                    fontFamily: 'JetBrains Mono',
                  }}
                >
                  {section}
                </div>
              )}

              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.03 }}
                style={{
                  display: 'grid',
                  gridTemplateColumns: columns.template,
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 20px',
                  borderBottom: '1px solid rgba(255,255,255,0.04)',
                  background: driver.pos === 1 ? 'rgba(255,215,0,0.05)' : 'transparent',
                  opacity: driver.status ? 0.7 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  {driver.headshot ? (
                    <img src={driver.headshot} alt={driver.name} style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#2a2a2a' }} />
                  )}
                </div>

                <span
                  style={{
                    fontSize: '20px',
                    fontWeight: 900,
                    fontFamily: 'Titillium Web',
                    color:
                      driver.pos === 1 ? '#FFD700'
                        : driver.pos === 2 ? '#C0C0C0'
                          : driver.pos === 3 ? '#CD7F32'
                            : 'rgba(255,255,255,0.7)',
                  }}
                >
                  {Number.isFinite(driver.pos) ? `P${driver.pos}` : '--'}
                </span>

                <div style={{ height: '40px', borderRadius: '2px', background: driver.teamColor || '#666' }} />

                <span style={{ color: 'white', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: '18px' }}>#{driver.number}</span>

                <div>
                  <p style={{ color: 'white', fontWeight: 700, fontSize: '16px', fontFamily: 'Titillium Web' }}>{driver.name}</p>
                  <p style={{ color: driver.teamColor || '#888', fontSize: '12px', marginTop: '2px' }}>{driver.team}</p>
                </div>

                {kind === 'race' && (
                  <>
                    <span style={{ ...mono, color: 'rgba(255,255,255,0.6)' }}>{driver.laps ?? '--'}</span>
                    <span style={{ ...mono, color: 'white' }}>
                      {driver.status ? <StatusPill label={driver.status} /> : driver.timeText || '--'}
                    </span>
                    <span style={{ ...mono, color: driver.points ? '#39FF14' : 'rgba(255,255,255,0.35)', textAlign: 'right' }}>
                      {driver.points ? `+${driver.points}` : '0'}
                    </span>
                  </>
                )}

                {kind === 'qualifying' && (
                  <>
                    <span style={{ ...mono, color: 'white' }}>{driver.timeText || '--:--.---'}</span>
                    <span style={{ ...mono, fontSize: '13px', color: 'rgba(255,255,255,0.6)', textAlign: 'right' }}>
                      {driver.status ? <StatusPill label={driver.status} /> : driver.gapText || '--'}
                    </span>
                  </>
                )}

                {kind === 'practice' && (
                  <>
                    <span style={{ ...mono, color: 'rgba(255,255,255,0.6)' }}>{driver.laps ?? '--'}</span>
                    <span style={{ ...mono, color: 'white' }}>{driver.timeText || '--:--.---'}</span>
                    <span style={{ ...mono, fontSize: '13px', color: 'rgba(255,255,255,0.6)', textAlign: 'right' }}>
                      {driver.status ? <StatusPill label={driver.status} /> : driver.gapText || '--'}
                    </span>
                  </>
                )}
              </motion.div>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};

export default LastResultsPanel;
