import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import GlassCard from '../shared/GlassCard';
import { apiUrl } from '../../config/api';
import useSeasonOverview, {
  findNextSession,
  findOngoingWeekend,
  isRaceFinished,
  isSessionFinished,
  shortRaceName,
  formatSessionDay,
  formatSessionTime,
  QUALIFYING_DURATION_MS,
  RACE_DURATION_MS,
} from '../../hooks/useSeasonOverview';

const splitCountdown = (ms) => {
  const diff = Math.max(0, ms);
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    minutes: Math.floor((diff / 60000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
};

// Ticks once a second so the countdown and "next session" stay current
// without a reload (e.g. qualifying ends while the page is open).
const useNow = (intervalMs = 1000) => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
};

// Championship leaders, fetched only once the season is over.
const useChampions = (enabled) => {
  const [champions, setChampions] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    Promise.all([
      fetch(apiUrl('/api/standings/drivers'), { signal: controller.signal }).then((r) => (r.ok ? r.json() : null)),
      fetch(apiUrl('/api/standings/constructors'), { signal: controller.signal }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([drivers, constructors]) => {
        setChampions({
          driver: drivers?.drivers?.[0] || null,
          constructor: constructors?.constructors?.[0] || null,
        });
      })
      .catch((err) => {
        if (err.name !== 'AbortError') console.error('Failed to load champions:', err);
      });
    return () => controller.abort();
  }, [enabled]);
  return champions;
};

const CountdownUnit = ({ value, label }) => (
  <GlassCard className="px-6 py-4 min-w-[100px] flex flex-col items-center">
    <span className="font-jetbrains text-5xl font-bold text-white">{String(value).padStart(2, '0')}</span>
    <span className="text-white/60 text-sm uppercase tracking-wider mt-2">{label}</span>
  </GlassCard>
);

const fadeUp = (delay) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, delay },
});

const HeroSection = () => {
  const { overview, loading, error } = useSeasonOverview();
  const now = useNow();

  const races = overview?.races || [];
  const season = overview?.season;
  const podiums = overview?.podiums || {};

  const nextSession = useMemo(() => findNextSession(overview, now), [overview, now]);
  const ongoing = useMemo(() => findOngoingWeekend(overview, now), [overview, now]);
  const seasonOver = races.length > 0 && races.every((race) => isRaceFinished(race, now));
  const champions = useChampions(seasonOver);

  const finale = races[races.length - 1] || null;
  const finaleWinner = finale ? podiums[finale.round]?.[0] : null;

  // Which weekend the card under the hero describes.
  let weekend = null;
  let weekendLabel = 'RACE WEEKEND';
  if (ongoing) {
    weekend = ongoing;
  } else if (nextSession) {
    weekend = nextSession.race;
    if (nextSession.isNextSeason) weekendLabel = `${nextSession.race.season} SEASON OPENER`;
  } else if (seasonOver && finale) {
    weekend = finale;
    weekendLabel = 'SEASON FINALE';
  }

  const timeLeft = splitCountdown(nextSession ? nextSession.date - now : 0);
  const nextRound = !nextSession?.isNextSeason ? nextSession?.race?.round : null;

  const heroStyle = {
    minHeight: '100vh',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#0a0a0a',
    overflow: 'hidden',
    paddingBottom: '60px',
  };

  const renderCenter = () => {
    if (loading && !overview) {
      return (
        <motion.p {...fadeUp(0.2)} className="text-white/50 font-titillium uppercase tracking-[0.3em] text-sm">
          Loading the calendar…
        </motion.p>
      );
    }

    if (!overview || (races.length === 0 && !nextSession)) {
      return (
        <>
          <motion.h1
            {...fadeUp(0.2)}
            className="font-titillium font-black text-white mb-4"
            style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', textTransform: 'uppercase' }}
          >
            Calendar unavailable
          </motion.h1>
          <motion.p {...fadeUp(0.3)} className="text-white/60 text-lg">
            {error ? "We couldn't reach the schedule service. Try again in a minute." : 'No races are scheduled yet.'}
          </motion.p>
        </>
      );
    }

    // Season over and next calendar not published: celebrate the champions.
    if (!nextSession && !ongoing) {
      const driver = champions?.driver;
      const team = champions?.constructor;
      return (
        <>
          <motion.div {...fadeUp(0.2)} className="mb-4">
            <span className="text-[#E8002D] font-titillium font-bold text-sm uppercase tracking-[0.3em]">
              {season} Season Complete
            </span>
          </motion.div>
          <motion.h1
            {...fadeUp(0.3)}
            className="font-titillium font-black text-white mb-4 tracking-tight"
            style={{
              fontSize: 'clamp(2.5rem, 7vw, 6rem)',
              textTransform: 'uppercase',
              letterSpacing: '-0.02em',
              textShadow: '0 0 80px rgba(232, 0, 45, 0.3)',
            }}
          >
            {driver ? `${driver.givenName} ${driver.familyName}` : `${season} World Championship`}
          </motion.h1>
          {driver && (
            <motion.p {...fadeUp(0.4)} className="text-white/60 text-lg md:text-xl mb-10">
              World Champion · {driver.constructorName} · {driver.points} pts · {driver.wins} wins
            </motion.p>
          )}
          <motion.div {...fadeUp(0.5)} className="flex gap-4 justify-center flex-wrap mb-10">
            {team && (
              <GlassCard className="px-6 py-4 min-w-[220px] text-left">
                <p className="text-white/50 text-xs uppercase tracking-wider mb-1">Constructors' Champion</p>
                <p className="text-white font-titillium font-bold text-xl">{team.constructorName}</p>
                <p className="text-white/60 text-sm font-jetbrains">{team.points} pts · {team.wins} wins</p>
              </GlassCard>
            )}
            {finale && finaleWinner && (
              <GlassCard className="px-6 py-4 min-w-[220px] text-left">
                <p className="text-white/50 text-xs uppercase tracking-wider mb-1">Finale Winner · {shortRaceName(finale.raceName)}</p>
                <p className="text-white font-titillium font-bold text-xl">
                  {finaleWinner.givenName} {finaleWinner.familyName}
                </p>
                <p className="text-white/60 text-sm">{finaleWinner.constructorName}</p>
              </GlassCard>
            )}
          </motion.div>
          <motion.p {...fadeUp(0.6)} className="text-white/50 text-sm">
            The {season + 1} calendar hasn't been published yet. The countdown returns as soon as it is.
          </motion.p>
        </>
      );
    }

    const race = ongoing || nextSession.race;
    // Countdown only while the next session belongs to the weekend in focus.
    const countdownSession =
      nextSession && !nextSession.isNextSeason && nextSession.race.round === race.round ? nextSession
        : !ongoing ? nextSession : null;
    const label = ongoing
      ? 'Race Weekend Underway'
      : nextSession.isNextSeason
        ? `${race.season} Season Opener`
        : 'Next Race';

    return (
      <>
        <motion.div {...fadeUp(0.2)} className="mb-4">
          <span className="text-[#E8002D] font-titillium font-bold text-sm uppercase tracking-[0.3em]">{label}</span>
        </motion.div>
        <motion.h1
          {...fadeUp(0.3)}
          className="font-titillium font-black text-white mb-4 tracking-tight"
          style={{
            fontSize: 'clamp(3rem, 8vw, 7rem)',
            textTransform: 'uppercase',
            letterSpacing: '-0.02em',
            textShadow: '0 0 80px rgba(232, 0, 45, 0.3)',
          }}
        >
          {shortRaceName(race.raceName)}
        </motion.h1>
        <motion.p {...fadeUp(0.4)} className="text-white/60 text-lg md:text-xl mb-12">
          <span className="mr-2 text-2xl">{race.flag}</span>
          {race.circuit}
        </motion.p>
        {!countdownSession ? (
          <motion.div {...fadeUp(0.45)} className="mt-6">
            <Link
              to="/live"
              className="inline-block px-6 py-3 rounded-lg bg-[#E8002D] text-white font-titillium font-bold uppercase tracking-wider"
            >
              Session underway · Follow it live
            </Link>
          </motion.div>
        ) : (
        <>
        <motion.p
          {...fadeUp(0.45)}
          className="text-[#E8002D] font-titillium font-semibold text-sm uppercase tracking-wider mb-6"
        >
          {countdownSession.name} starts in
        </motion.p>
        <motion.div
          {...fadeUp(0.5)}
          className="flex gap-4 justify-center flex-wrap"
          style={{ marginTop: '60px', marginBottom: '40px' }}
        >
          <CountdownUnit value={timeLeft.days} label="Days" />
          <CountdownUnit value={timeLeft.hours} label="Hours" />
          <CountdownUnit value={timeLeft.minutes} label="Minutes" />
          <CountdownUnit value={timeLeft.seconds} label="Seconds" />
        </motion.div>
        </>
        )}
      </>
    );
  };

  return (
    <div>
      <section style={heroStyle}>
        {/* Red glow */}
        <div
          style={{
            position: 'absolute', inset: 0, zIndex: 0,
            background: 'radial-gradient(ellipse 120% 60% at 50% 20%, rgba(232,0,45,0.18) 0%, transparent 65%)',
          }}
        />
        {/* Grid */}
        <div
          style={{
            position: 'absolute', inset: 0, zIndex: 0, opacity: 0.07,
            backgroundImage: `
              linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)
            `,
            backgroundSize: '60px 60px',
          }}
        />
        {/* Bottom fade */}
        <div
          style={{
            position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', zIndex: 0,
            background: 'linear-gradient(to bottom, transparent, #0a0a0a)',
          }}
        />
        {/* PITWALL watermark */}
        <div
          style={{
            position: 'absolute', inset: 0, zIndex: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 'clamp(100px, 20vw, 280px)',
            fontFamily: 'Titillium Web', fontWeight: 900,
            color: 'rgba(232,0,45,0.04)',
            letterSpacing: '-0.05em',
            userSelect: 'none', pointerEvents: 'none',
          }}
        >
          PITWALL
        </div>

        <div style={{ position: 'relative', zIndex: 1, height: '100%', width: '100%', display: 'flex', flexDirection: 'column' }}>
          <div className="flex-1 flex items-center justify-center px-4" style={{ position: 'relative', zIndex: 1 }}>
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="text-center"
            >
              {renderCenter()}
            </motion.div>
          </div>

          {/* Season strip */}
          {races.length > 0 && (
            <motion.div
              {...fadeUp(0.7)}
              className="pb-8 px-4 md:px-8"
              style={{ position: 'relative', zIndex: 1, paddingTop: '32px', borderTop: '1px solid rgba(255,255,255,0.06)' }}
            >
              <div className="relative">
                <div className="overflow-x-auto scrollbar-hide">
                  <div className="flex gap-4 min-w-max pb-2">
                    {races.map((race) => (
                      <SimpleRaceCard
                        key={race.round}
                        race={race}
                        isNext={race.round === nextRound}
                        isDone={isRaceFinished(race, now)}
                        winner={podiums[race.round]?.[0]}
                      />
                    ))}
                  </div>
                </div>
                <div className="absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-[#0a0a0a] to-transparent pointer-events-none" />
              </div>
            </motion.div>
          )}
        </div>

        <style>{`
          .scrollbar-hide::-webkit-scrollbar { display: none; }
          .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        `}</style>
      </section>

      {weekend && <RaceWeekendCard race={weekend} label={weekendLabel} now={now} />}
    </div>
  );
};

const SimpleRaceCard = ({ race, isNext, isDone, winner }) => (
  <GlassCard
    className={`px-6 py-4 transition-all duration-300 min-w-[200px] ${
      isNext ? 'border-[#E8002D] border-2 shadow-lg shadow-[#E8002D]/20' : 'hover:border-white/20'
    } ${isDone ? 'opacity-60' : ''}`}
  >
    <div className="flex items-start gap-3">
      <span className="text-3xl">{race.flag}</span>
      <div className="flex-1">
        <div className="flex items-center gap-2 mb-1">
          <span className="font-jetbrains text-xs text-white/50">R{race.round}</span>
          {isNext && (
            <span className="px-2 py-0.5 bg-[#E8002D] text-white text-[10px] font-bold rounded uppercase">Next</span>
          )}
          {race.sprint && (
            <span className="px-2 py-0.5 bg-orange-500 text-white text-[10px] font-bold rounded uppercase">Sprint</span>
          )}
        </div>
        <h3 className="font-titillium font-semibold text-white text-sm mb-1">{shortRaceName(race.raceName)}</h3>
        <p className="text-white/60 text-xs">
          {isDone && winner ? `🏆 ${winner.code || winner.familyName}` : formatSessionDay(race.raceUTC)}
        </p>
      </div>
    </div>
  </GlassCard>
);

const SessionColumn = ({ title, color, glow, utc, durationMs, now }) => {
  const done = isSessionFinished(utc, durationMs, now);
  const started = utc && now >= new Date(utc);
  const diff = utc ? new Date(utc) - now : 0;
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const away = days > 0 ? `${days}d ${hours}h away` : hours > 0 ? `${hours}h ${mins}m away` : `${mins}m away`;

  return (
    <div style={{ background: '#141414', padding: '28px 32px', position: 'relative', overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          background: `radial-gradient(ellipse at top left, ${glow} 0%, transparent 60%)`,
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', position: 'relative' }}>
        <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: color, boxShadow: `0 0 12px ${color}` }} />
        <span style={{ color, fontWeight: 700, fontSize: '13px', letterSpacing: '0.12em' }}>{title}</span>
        {done ? (
          <span
            style={{
              marginLeft: 'auto', background: 'rgba(57,255,20,0.1)', color: '#39FF14',
              fontSize: '11px', fontWeight: 700, padding: '2px 10px', borderRadius: '20px',
              border: '1px solid rgba(57,255,20,0.3)',
            }}
          >
            ✓ DONE
          </span>
        ) : started ? (
          <span
            style={{
              marginLeft: 'auto', background: 'rgba(232,0,45,0.15)', color: '#FF4D6A',
              fontSize: '11px', fontWeight: 700, padding: '2px 10px', borderRadius: '20px',
              border: '1px solid rgba(232,0,45,0.4)',
            }}
          >
            ● LIVE
          </span>
        ) : null}
      </div>
      <p style={{ color: 'white', fontSize: '26px', fontWeight: 800, fontFamily: 'Titillium Web', marginBottom: '6px', position: 'relative' }}>
        {formatSessionDay(utc)}
      </p>
      <p style={{ color, fontSize: '20px', fontWeight: 700, fontFamily: 'JetBrains Mono', marginBottom: '12px', position: 'relative' }}>
        {formatSessionTime(utc)}
      </p>
      {utc && !started && (
        <p style={{ color, opacity: 0.7, fontSize: '13px', position: 'relative' }}>⏱ {away}</p>
      )}
    </div>
  );
};

// Race weekend card: the ongoing/next weekend, or the finale once the season is over.
const RaceWeekendCard = ({ race, label, now }) => (
  <motion.div
    initial={{ opacity: 0, y: 40 }}
    whileInView={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.6, ease: 'easeOut' }}
    viewport={{ once: true }}
  >
    <div
      style={{
        margin: '0 5%',
        background: 'linear-gradient(135deg, #141414 0%, #1a1a1a 100%)',
        border: '1px solid rgba(255,255,255,0.06)',
        borderRadius: '16px',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <div
        style={{
          height: '3px',
          background: 'linear-gradient(90deg, #E8002D, #BF5FFF, #E8002D)',
          backgroundSize: '200% 100%',
          animation: 'gradientShift 3s ease infinite',
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '24px 32px 20px' }}>
        <div>
          <p style={{ color: '#E8002D', fontSize: '11px', letterSpacing: '0.15em', fontWeight: 700, marginBottom: '4px' }}>
            {label} · ROUND {race.round}
          </p>
          <h3 style={{ color: 'white', fontSize: '20px', fontWeight: 800, fontFamily: 'Titillium Web' }}>
            {shortRaceName(race.raceName)} · {race.circuit}
          </h3>
        </div>
        <div style={{ fontSize: '48px', opacity: 0.9, filter: 'drop-shadow(0 0 20px rgba(255,255,255,0.3))' }}>
          {race.flag}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1px', background: 'rgba(255,255,255,0.06)' }}>
        <SessionColumn
          title="QUALIFYING"
          color="#BF5FFF"
          glow="rgba(191,95,255,0.08)"
          utc={race.qualifyingUTC}
          durationMs={QUALIFYING_DURATION_MS}
          now={now}
        />
        <SessionColumn
          title="RACE"
          color="#E8002D"
          glow="rgba(232,0,45,0.08)"
          utc={race.raceUTC}
          durationMs={RACE_DURATION_MS}
          now={now}
        />
      </div>
    </div>
  </motion.div>
);

export default HeroSection;
