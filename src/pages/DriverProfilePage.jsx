import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart, Area, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts';
import { Trophy, Star, Flag, Medal, ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react';
import GlassCard from '../components/shared/GlassCard';
import { apiUrl } from '../config/api';
import useDriverGrid, {
  driverFullName,
  driverTeamColor,
  driverInitials,
  driverAge,
  formatDob,
  nationalityFlag,
  finishLabel,
} from '../hooks/useDriverGrid';

const isClassified = (row) => /^\d+$/.test(row?.positionText || '');
const isDnf = (row) => row?.positionText === 'R';
const avg = (nums) => (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null);
const shortGp = (name = '') => name.replace(/ Grand Prix$/, ' GP');

const getPositionColor = (pos) => {
  if (pos === 1) return '#FFD700';
  if (pos === 2) return '#C0C0C0';
  if (pos === 3) return '#CD7F32';
  return 'white';
};

const tooltipStyle = {
  contentStyle: { background: '#111111', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', color: 'white' },
  labelStyle: { color: 'white', fontWeight: 700 },
  itemStyle: { color: 'white' },
};

const SectionTitle = ({ children }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
    <div style={{ width: '3px', height: '24px', background: '#E8002D' }} />
    <h3 style={{ color: 'white', fontFamily: 'Titillium Web', fontWeight: 700, fontSize: '18px', textTransform: 'uppercase' }}>{children}</h3>
  </div>
);

const Field = ({ label, value, last }) => (
  <div style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: last ? 'none' : '1px solid rgba(255,255,255,0.1)' }}>
    <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', marginBottom: '6px' }}>{label}</p>
    <p style={{ color: 'white', fontSize: '16px', fontWeight: 600, fontFamily: 'Titillium Web' }}>{value}</p>
  </div>
);

const MetricTile = ({ label, value, hint }) => (
  <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '10px', padding: '16px' }}>
    <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '10px', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '8px' }}>
      {label}
    </p>
    <p style={{ color: 'white', fontSize: '26px', fontWeight: 900, fontFamily: 'Titillium Web', lineHeight: 1 }}>{value}</p>
    {hint && <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: '11px', marginTop: '6px' }}>{hint}</p>}
  </div>
);

const NavCard = ({ driver, direction, onClick }) => {
  const color = driverTeamColor(driver);
  const isNext = direction === 'next';
  return (
    <motion.div
      whileHover={{ scale: 1.02, boxShadow: `0 18px 40px ${color}66` }}
      transition={{ duration: 0.2 }}
      onClick={onClick}
      style={{
        cursor: 'pointer',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.12)',
        borderTop: `3px solid ${color}`,
        background: `linear-gradient(145deg, ${color}18 0%, rgba(18,18,18,0.86) 55%, rgba(12,12,12,0.9) 100%)`,
        padding: '20px',
        boxShadow: '0 8px 20px rgba(0,0,0,0.3)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: isNext ? 'space-between' : 'flex-start', gap: '12px', flexDirection: isNext ? 'row' : 'row' }}>
        {!isNext && <ArrowLeft size={18} color="rgba(255,255,255,0.9)" />}
        <div style={{ textAlign: isNext ? 'right' : 'left', flex: isNext ? 1 : 'none' }}>
          <p style={{ color: 'rgba(232,0,45,0.8)', fontSize: '11px', fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '6px' }}>
            {isNext ? 'Next' : 'Previous'} · P{driver.position}
          </p>
          <p style={{ color: 'white', fontSize: '24px', fontWeight: 900, fontFamily: 'Titillium Web', lineHeight: 1.1 }}>{driverFullName(driver)}</p>
          <p style={{ color, fontSize: '14px', fontWeight: 700, marginTop: '6px' }}>{driver.constructorName}</p>
        </div>
        {isNext && <ArrowRight size={18} color="rgba(255,255,255,0.9)" />}
      </div>
    </motion.div>
  );
};

const DriverProfilePage = () => {
  const { driverKey } = useParams();
  const navigate = useNavigate();
  const { drivers: grid } = useDriverGrid();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [activeTab, setActiveTab] = useState('OVERVIEW');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setFailed(false);
    fetch(apiUrl(`/api/drivers/${encodeURIComponent(driverKey)}`), { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        if (!res.ok) throw new Error(`Driver API error: ${res.status}`);
        setProfile(await res.json());
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('Failed to load driver:', err);
          setFailed(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [driverKey]);

  const results = profile?.results || [];

  // Everything below is derived from the season's real results.
  const analytics = useMemo(() => {
    const raced = results.filter((r) => r.positionText);
    const classified = raced.filter(isClassified);
    const quali = results.map((r) => r.qualifying).filter(Number.isFinite);
    const gained = raced
      .filter((r) => isClassified(r) && Number.isFinite(r.grid) && r.grid > 0)
      .reduce((sum, r) => sum + (r.grid - r.position), 0);
    const best = classified.reduce((min, r) => (min === null || r.position < min ? r.position : min), null);
    return {
      starts: raced.filter((r) => r.positionText !== 'W').length,
      wins: classified.filter((r) => r.position === 1).length,
      podiums: classified.filter((r) => r.position <= 3).length,
      poles: quali.filter((q) => q === 1).length,
      avgQuali: avg(quali),
      avgFinish: avg(classified.map((r) => r.position)),
      best,
      bestCount: classified.filter((r) => r.position === best).length,
      pointsFinishes: raced.filter((r) => r.points > 0).length,
      dnfs: raced.filter(isDnf).length,
      gained,
      sprintPoints: results.reduce((sum, r) => sum + (r.sprintPoints || 0), 0),
      fastestLaps: raced.filter((r) => r.fastestLapRank === 1).length,
    };
  }, [results]);

  const pointsData = useMemo(() => {
    let total = 0;
    return results.map((r) => {
      total += (r.points || 0) + (r.sprintPoints || 0);
      return { label: `R${r.round}`, race: shortGp(r.raceName), points: total };
    });
  }, [results]);

  const gridVsFinish = useMemo(
    () =>
      results.map((r) => ({
        label: `R${r.round}`,
        race: shortGp(r.raceName),
        Grid: Number.isFinite(r.grid) && r.grid > 0 ? r.grid : null,
        Finish: isClassified(r) ? r.position : null,
      })),
    [results]
  );

  if (loading) {
    return (
      <div style={{ background: '#0a0a0a', minHeight: '100vh' }}>
        <div style={{ height: '100vh', background: 'linear-gradient(90deg, #1a1a1a 25%, #222 50%, #1a1a1a 75%)', backgroundSize: '200% 100%', animation: 'shimmer 1.5s infinite' }} />
      </div>
    );
  }

  if (notFound || failed || !profile) {
    return (
      <div style={{ background: '#0a0a0a', minHeight: '100vh', paddingTop: '160px', textAlign: 'center', color: 'rgba(255,255,255,0.6)' }}>
        <p style={{ fontSize: '20px', marginBottom: '20px' }}>
          {notFound ? "This driver isn't on the current grid." : "Couldn't load this driver. Try again in a minute."}
        </p>
        <button
          onClick={() => navigate('/drivers')}
          style={{ background: '#E8002D', color: 'white', border: 'none', borderRadius: '8px', padding: '12px 20px', fontWeight: 700, cursor: 'pointer' }}
        >
          All drivers
        </button>
      </div>
    );
  }

  const { driver, career = {}, bio = {}, season, round } = profile;
  const teamColor = driverTeamColor(driver);
  const name = driverFullName(driver);
  const age = driverAge(driver.dateOfBirth);
  const flag = nationalityFlag(driver.nationality);
  const lastRace = [...results].reverse().find((r) => r.positionText);
  const seasons = career.seasons || [];

  const currentIndex = grid.findIndex((d) => d.driverId === driver.driverId);
  const prevDriver = currentIndex > 0 ? grid[currentIndex - 1] : null;
  const nextDriver = currentIndex >= 0 && currentIndex < grid.length - 1 ? grid[currentIndex + 1] : null;

  const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : '—');
  const fmt1 = (n) => (n === null ? '—' : n.toFixed(1));

  return (
    <div style={{ background: '#0a0a0a', minHeight: '100vh', paddingBottom: '80px' }}>
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        style={{
          height: '100vh',
          position: 'relative',
          background: `radial-gradient(ellipse at top right, ${teamColor} 0%, rgba(0,0,0,0.95) 60%, #0a0a0a 100%)`,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute', top: '20%', right: '5%', fontSize: '320px', fontWeight: 900,
            fontFamily: 'Titillium Web', color: teamColor, opacity: 0.06, lineHeight: 1, userSelect: 'none',
          }}
        >
          {driver.number}
        </div>

        <div style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center', padding: '0 8%' }}>
          <motion.div initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2, duration: 0.8 }} style={{ flex: 1, zIndex: 2 }}>
            <p style={{ color: '#E8002D', fontSize: '11px', fontWeight: 700, letterSpacing: '0.2em', marginBottom: '12px' }}>
              {driver.code} · #{driver.number}
              {flag ? ` · ${flag}` : ''}
            </p>
            <h1
              style={{
                color: 'white', fontSize: '84px', fontWeight: 900, fontFamily: 'Titillium Web',
                lineHeight: 0.95, marginBottom: '20px', textTransform: 'uppercase',
              }}
            >
              {name}
            </h1>
            <p style={{ color: teamColor, fontSize: '28px', fontWeight: 700, fontFamily: 'Titillium Web', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {driver.constructorName}
            </p>
          </motion.div>

          <motion.div
            initial={{ x: 200, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.8 }}
            style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', alignItems: driver.headshotUrl ? 'flex-end' : 'center', height: '100%', overflow: 'hidden' }}
          >
            {driver.headshotUrl ? (
              <img src={driver.headshotUrl} alt={name} style={{ height: '80%', width: '100%', objectFit: 'contain', objectPosition: 'right bottom' }} />
            ) : (
              <div
                style={{
                  width: '260px', height: '260px', borderRadius: '50%', background: `${teamColor}33`, border: `3px solid ${teamColor}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '96px', fontWeight: 900, fontFamily: 'Titillium Web',
                }}
              >
                {driverInitials(driver)}
              </div>
            )}
          </motion.div>
        </div>

        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '200px', background: 'linear-gradient(to bottom, transparent 0%, #0a0a0a 100%)' }} />
      </motion.div>

      {/* Stat cards */}
      <div
        style={{
          padding: '60px 8%', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '24px', alignItems: 'stretch', marginTop: '-100px', position: 'relative', zIndex: 3,
        }}
      >
        {[
          { label: `${season} Championship`, value: `P${driver.position}`, Icon: Trophy },
          { label: 'Points', value: String(driver.points), Icon: Star },
          { label: 'Wins · Podiums', value: `${analytics.wins} · ${analytics.podiums}`, Icon: Medal },
          { label: 'Races Started', value: `${analytics.starts}${round ? ` / ${round}` : ''}`, Icon: Flag },
        ].map((stat, i) => (
          <motion.div key={stat.label} initial={{ y: 50, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.1 }} viewport={{ once: true }} style={{ height: '100%' }}>
            <GlassCard style={{ padding: '24px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
              <stat.Icon size={32} color={teamColor} style={{ marginBottom: '12px' }} />
              <p style={{ color: 'rgba(255,255,255,0.52)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '8px' }}>
                {stat.label}
              </p>
              <p style={{ color: 'white', fontSize: '28px', fontWeight: 900, fontFamily: 'Titillium Web' }}>{stat.value}</p>
            </GlassCard>
          </motion.div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ padding: '0 8%', marginTop: '40px' }}>
        <div style={{ display: 'flex', gap: '40px', borderBottom: '1px solid rgba(255,255,255,0.1)', marginBottom: '40px' }}>
          {['OVERVIEW', 'THIS SEASON', 'CAREER'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                background: activeTab === tab ? 'rgba(232,0,45,0.12)' : 'transparent',
                border: activeTab === tab ? '1px solid rgba(232,0,45,0.45)' : '1px solid transparent',
                color: activeTab === tab ? 'white' : 'rgba(255,255,255,0.4)',
                fontSize: '14px', fontWeight: 700, fontFamily: 'Titillium Web', letterSpacing: '0.1em',
                padding: '10px 16px', cursor: 'pointer',
                borderBottom: activeTab === tab ? '3px solid #E8002D' : '3px solid transparent',
                transition: 'all 0.3s ease', position: 'relative', top: '1px', borderRadius: '999px',
                boxShadow: activeTab === tab ? '0 0 20px rgba(232,0,45,0.2)' : 'none',
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3 }}>
            {activeTab === 'OVERVIEW' && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', marginBottom: '24px' }}>
                  {/* Biography */}
                  <GlassCard style={{ padding: '32px' }}>
                    <SectionTitle>Biography</SectionTitle>
                    <Field label="Nationality" value={`${flag ? `${flag} ` : ''}${driver.nationality || '—'}`} />
                    <Field label="Date of Birth" value={driver.dateOfBirth ? `${formatDob(driver.dateOfBirth)}${age !== null ? ` (age ${age})` : ''}` : '—'} />
                    <Field
                      label="Race Number"
                      value={driver.permanentNumber && driver.permanentNumber !== driver.number
                        ? `#${driver.number} (permanent #${driver.permanentNumber})`
                        : `#${driver.number}`}
                      last
                    />
                    {bio.extract && <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: '14px', lineHeight: 1.6, marginTop: '8px' }}>{bio.extract}</p>}
                    {bio.url && (
                      <a href={bio.url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#E8002D', fontSize: '13px', fontWeight: 700, marginTop: '12px' }}>
                        Read more on Wikipedia <ExternalLink size={14} />
                      </a>
                    )}
                  </GlassCard>

                  {/* Latest race */}
                  <GlassCard style={{ padding: '32px' }}>
                    <SectionTitle>Latest Race</SectionTitle>
                    {lastRace ? (
                      <div style={{ textAlign: 'center', padding: '12px 0' }}>
                        <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '14px', marginBottom: '12px' }}>
                          Round {lastRace.round} · {shortGp(lastRace.raceName)}
                        </p>
                        <div style={{ fontSize: '72px', fontWeight: 900, fontFamily: 'Titillium Web', color: getPositionColor(lastRace.position), marginBottom: '8px' }}>
                          {finishLabel(lastRace)}
                        </div>
                        <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '14px', marginBottom: '20px' }}>
                          {isClassified(lastRace) ? 'Finish' : lastRace.status}
                        </p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                          <MetricTile label="Qualified" value={Number.isFinite(lastRace.qualifying) ? `P${lastRace.qualifying}` : '—'} />
                          <MetricTile label="Grid" value={lastRace.grid > 0 ? `P${lastRace.grid}` : 'PIT'} />
                          <MetricTile label="Points" value={`+${(lastRace.points || 0) + (lastRace.sprintPoints || 0)}`} />
                        </div>
                      </div>
                    ) : (
                      <p style={{ color: 'rgba(255,255,255,0.5)' }}>No races this season yet.</p>
                    )}
                  </GlassCard>
                </div>

                {/* Season analytics */}
                <GlassCard style={{ padding: '32px', marginBottom: '24px' }}>
                  <SectionTitle>{season} Season Analytics</SectionTitle>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
                    <MetricTile label="Avg Qualifying" value={analytics.avgQuali === null ? '—' : `P${fmt1(analytics.avgQuali)}`} hint={`${analytics.poles} pole${analytics.poles === 1 ? '' : 's'}`} />
                    <MetricTile label="Avg Finish" value={analytics.avgFinish === null ? '—' : `P${fmt1(analytics.avgFinish)}`} hint="classified races" />
                    <MetricTile label="Best Result" value={analytics.best ? `P${analytics.best}` : '—'} hint={analytics.best ? `${analytics.bestCount}×` : null} />
                    <MetricTile label="Points Finishes" value={`${analytics.pointsFinishes}/${analytics.starts}`} hint={pct(analytics.pointsFinishes, analytics.starts)} />
                    <MetricTile label="DNFs" value={analytics.dnfs} />
                    <MetricTile label="Places Gained" value={analytics.gained > 0 ? `+${analytics.gained}` : analytics.gained} hint="grid → finish" />
                    <MetricTile label="Sprint Points" value={analytics.sprintPoints} />
                    <MetricTile label="Fastest Laps" value={analytics.fastestLaps} />
                  </div>
                </GlassCard>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px' }}>
                  <GlassCard style={{ padding: '32px' }}>
                    <SectionTitle>Points Progression</SectionTitle>
                    <ResponsiveContainer width="100%" height={280}>
                      <AreaChart data={pointsData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                        <XAxis dataKey="label" stroke="rgba(255,255,255,0.65)" tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 11 }} />
                        <YAxis stroke="rgba(255,255,255,0.65)" tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 12 }} />
                        <Tooltip {...tooltipStyle} labelFormatter={(l, p) => p?.[0]?.payload?.race || l} />
                        <Area type="monotone" dataKey="points" name="Points" stroke={teamColor} strokeWidth={3} fill={teamColor} fillOpacity={0.3} dot={{ r: 3, fill: teamColor }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </GlassCard>

                  <GlassCard style={{ padding: '32px' }}>
                    <SectionTitle>Grid vs Finish</SectionTitle>
                    <ResponsiveContainer width="100%" height={280}>
                      <LineChart data={gridVsFinish} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                        <XAxis dataKey="label" stroke="rgba(255,255,255,0.65)" tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 11 }} />
                        <YAxis reversed domain={[1, 'dataMax']} allowDecimals={false} stroke="rgba(255,255,255,0.65)" tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 12 }} />
                        <Tooltip {...tooltipStyle} labelFormatter={(l, p) => p?.[0]?.payload?.race || l} formatter={(v) => (v ? `P${v}` : '—')} />
                        <Legend wrapperStyle={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }} />
                        <Line type="monotone" dataKey="Grid" stroke="rgba(255,255,255,0.45)" strokeDasharray="4 4" dot={{ r: 2 }} connectNulls={false} />
                        <Line type="monotone" dataKey="Finish" stroke={teamColor} strokeWidth={3} dot={{ r: 3, fill: teamColor }} connectNulls={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </GlassCard>
                </div>
              </div>
            )}

            {activeTab === 'THIS SEASON' && (
              <GlassCard style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '32px 32px 8px' }}>
                  <SectionTitle>{season} Season Results</SectionTitle>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                        {['Round', 'Grand Prix', 'Qualifying', 'Grid', 'Sprint', 'Race', 'Points'].map((h) => (
                          <th key={h} style={{ padding: '16px 24px', textAlign: 'left', color: 'rgba(255,255,255,0.5)', fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {results.map((r) => (
                        <tr key={r.round} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          <td style={{ padding: '16px 24px', color: 'white', fontWeight: 700 }}>{r.round}</td>
                          <td style={{ padding: '16px 24px', color: 'white', fontWeight: 600 }}>{shortGp(r.raceName)}</td>
                          <td style={{ padding: '16px 24px', color: getPositionColor(r.qualifying), fontWeight: 700, fontFamily: 'Titillium Web' }}>
                            {Number.isFinite(r.qualifying) ? `P${r.qualifying}` : '—'}
                          </td>
                          <td style={{ padding: '16px 24px', color: 'rgba(255,255,255,0.7)', fontWeight: 700 }}>
                            {r.grid > 0 ? `P${r.grid}` : r.grid === 0 ? 'PIT' : '—'}
                          </td>
                          <td style={{ padding: '16px 24px', color: 'rgba(255,255,255,0.7)', fontWeight: 700 }}>
                            {Number.isFinite(r.sprintPosition) ? `P${r.sprintPosition}` : '—'}
                          </td>
                          <td style={{ padding: '16px 24px', color: isClassified(r) ? getPositionColor(r.position) : '#FF6B6B', fontWeight: 800, fontFamily: 'Titillium Web' }}>
                            {finishLabel(r)}
                            {r.fastestLapRank === 1 ? ' ⏱' : ''}
                          </td>
                          <td style={{ padding: '16px 24px', color: 'white', fontWeight: 700 }}>{(r.points || 0) + (r.sprintPoints || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassCard>
            )}

            {activeTab === 'CAREER' && (
              <div style={{ display: 'grid', gap: '24px' }}>
                <GlassCard style={{ padding: '32px' }}>
                  <SectionTitle>Career in Formula 1</SectionTitle>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
                    <MetricTile label="Starts" value={career.starts ?? '—'} />
                    <MetricTile label="Wins" value={career.wins ?? '—'} hint={career.starts ? `${pct(career.wins, career.starts)} win rate` : null} />
                    <MetricTile label="Podiums" value={career.podiums ?? '—'} hint={career.starts ? `${pct(career.podiums, career.starts)} of starts` : null} />
                    <MetricTile label="Pole Positions" value={career.poles ?? '—'} />
                    <MetricTile label="Seasons" value={seasons.length || '—'} hint={seasons.length ? `${seasons[0]}–${seasons[seasons.length - 1]}` : null} />
                  </div>
                </GlassCard>

                <GlassCard style={{ padding: '32px' }}>
                  <SectionTitle>Teams</SectionTitle>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {(career.teams || []).map((team) => (
                      <span
                        key={team}
                        style={{
                          padding: '8px 14px', borderRadius: '999px', fontSize: '13px', fontWeight: 700,
                          background: team === driver.constructorName ? `${teamColor}26` : 'rgba(255,255,255,0.05)',
                          border: `1px solid ${team === driver.constructorName ? teamColor : 'rgba(255,255,255,0.12)'}`,
                          color: 'white',
                        }}
                      >
                        {team}
                      </span>
                    ))}
                    {!career.teams?.length && <p style={{ color: 'rgba(255,255,255,0.5)' }}>Career data unavailable right now.</p>}
                  </div>
                </GlassCard>

                {bio.description && (
                  <GlassCard style={{ padding: '32px' }}>
                    <SectionTitle>In Brief</SectionTitle>
                    <p style={{ color: 'white', fontSize: '16px', lineHeight: 1.7 }}>{bio.extract || bio.description}</p>
                  </GlassCard>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Prev / next in championship order */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', marginTop: '60px' }}>
          {prevDriver ? <NavCard driver={prevDriver} direction="prev" onClick={() => navigate(`/driver/${prevDriver.driverId}`)} /> : <div />}
          {nextDriver ? <NavCard driver={nextDriver} direction="next" onClick={() => navigate(`/driver/${nextDriver.driverId}`)} /> : <div />}
        </div>
      </div>
    </div>
  );
};

export default DriverProfilePage;
