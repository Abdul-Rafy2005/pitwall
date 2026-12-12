import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { colorForConstructorId } from '../config/teamColors';
import useSeasonOverview, {
  isRaceFinished,
  isSessionFinished,
  formatSessionDay,
  formatSessionTime,
  QUALIFYING_DURATION_MS,
} from '../hooks/useSeasonOverview';

const SchedulePage = () => {
  const [filter, setFilter] = useState('ALL');
  const nextRaceRef = useRef(null);
  const { overview, loading: loadingSchedule, error: scheduleError } = useSeasonOverview();
  const now = new Date();

  const races = overview?.races || [];
  const podiums = overview?.podiums || {};
  const season = overview?.season;

  const racesWithStatus = races.map((race) => ({
    ...race,
    status: isRaceFinished(race, now) ? 'completed' : 'upcoming',
  }));

  const isQualifyingPast = (race) => isSessionFinished(race.qualifyingUTC, QUALIFYING_DURATION_MS, now);

  const toPodiumChips = (round) =>
    (podiums[round] || []).map((p) => ({
      position: p.position,
      driver: p.code || p.familyName,
      color: colorForConstructorId(p.constructorId),
    }));

  // Filter races
  const filteredRaces = racesWithStatus.filter((race) => {
    if (filter === 'COMPLETED') return race.status === 'completed';
    if (filter === 'UPCOMING') return race.status === 'upcoming';
    return true;
  });

  // Season progress
  const completedRaces = racesWithStatus.filter((r) => r.status === 'completed').length;
  const progressPercentage = racesWithStatus.length
    ? Math.round((completedRaces / racesWithStatus.length) * 100)
    : 0;
  const seasonState =
    racesWithStatus.length === 0
      ? 'NO RACES SCHEDULED'
      : completedRaces === racesWithStatus.length
        ? 'SEASON COMPLETE'
        : completedRaces === 0
          ? 'SEASON STARTS SOON'
          : 'SEASON IN PROGRESS';
  const nextSeason = overview?.nextSeason;
  const nextSeasonNote =
    completedRaces > 0 && completedRaces === racesWithStatus.length && nextSeason?.season
      ? nextSeason.races?.length
        ? `${nextSeason.season} season opens with the ${nextSeason.races[0].raceName} on ${formatSessionDay(nextSeason.races[0].raceUTC)}`
        : `${nextSeason.season} calendar not published yet`
      : null;

  // The first race that hasn't started yet
  const nextRaceIndex = racesWithStatus.findIndex((r) => r.raceUTC && new Date(r.raceUTC) > now);

  // Auto scroll to next race once the schedule has loaded
  useEffect(() => {
    if (nextRaceRef.current && filter === 'ALL') {
      const timer = setTimeout(() => {
        nextRaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [filter, races.length]);


  return (
    <div style={{ background: '#0a0a0a', minHeight: '100vh', paddingTop: '80px', paddingBottom: '80px' }}>
      {/* Hero Header - Redesigned */}
      <div style={{ 
        maxWidth: '1400px', 
        margin: '0 auto', 
        padding: '80px 5% 50px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Background grid effect */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '400px',
          background: 'radial-gradient(circle at 50% 0%, rgba(232, 0, 45, 0.2), transparent 70%)',
          opacity: 0.8,
          pointerEvents: 'none'
        }} />

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
          style={{ position: 'relative', zIndex: 1 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
            {/* F1 Chevron */}
            <div style={{ display: 'flex', gap: '4px' }}>
              <div style={{ width: '3px', height: '32px', background: '#E8002D', transform: 'skewX(-20deg)' }} />
              <div style={{ width: '3px', height: '32px', background: '#E8002D', transform: 'skewX(-20deg)' }} />
            </div>
            <p style={{
              color: 'rgba(255, 255, 255, 0.6)',
              fontSize: '13px',
              fontWeight: 700,
              letterSpacing: '0.15em',
              fontFamily: 'Titillium Web'
            }}>
              {season ? `${season} SEASON CALENDAR` : 'SEASON CALENDAR'}
            </p>
          </div>

          <h1 style={{
            fontFamily: 'Titillium Web',
            fontWeight: 900,
            lineHeight: 0.95,
            marginBottom: '32px',
            letterSpacing: '-0.03em'
          }}>
            <div style={{ color: '#E8002D', fontSize: '72px', marginBottom: '8px' }}>
              FORMULA 1
            </div>
            <div style={{ color: 'white', fontSize: '56px' }}>
              WORLD CHAMPIONSHIP
            </div>
          </h1>

          {/* Animated underline */}
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: '200px' }}
            transition={{ duration: 1.2, delay: 0.5, ease: 'easeOut' }}
            style={{
              height: '4px',
              background: 'linear-gradient(90deg, #E8002D, transparent)',
              marginBottom: '40px'
            }}
          />

          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
            <div style={{
              background: 'rgba(26, 26, 26, 0.6)',
              backdropFilter: 'blur(20px)',
              border: '1px solid rgba(232, 0, 45, 0.2)',
              borderRadius: '12px',
              padding: '20px 32px'
            }}>
              <p style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '11px', marginBottom: '6px', letterSpacing: '0.12em', fontFamily: 'JetBrains Mono' }}>
                TOTAL ROUNDS
              </p>
              <p style={{ color: 'white', fontSize: '36px', fontWeight: 900, fontFamily: 'Titillium Web' }}>
                {racesWithStatus.length}
              </p>
            </div>

            <div style={{
              background: 'rgba(26, 26, 26, 0.6)',
              backdropFilter: 'blur(20px)',
              border: '1px solid rgba(255, 107, 0, 0.2)',
              borderRadius: '12px',
              padding: '20px 32px'
            }}>
              <p style={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '11px', marginBottom: '6px', letterSpacing: '0.12em', fontFamily: 'JetBrains Mono' }}>
                SPRINT WEEKENDS
              </p>
              <p style={{ color: '#FF6B00', fontSize: '36px', fontWeight: 900, fontFamily: 'Titillium Web' }}>
                {racesWithStatus.filter(r => r.sprint).length}
              </p>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Season Progress Bar */}
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 5%', marginBottom: '48px' }}>
        <div style={{ textAlign: 'center', marginBottom: '12px' }}>
          <p style={{
            color: '#E8002D',
            fontSize: '13px',
            fontWeight: 700,
            letterSpacing: '0.1em',
            fontFamily: 'JetBrains Mono'
          }}>
            {progressPercentage}% COMPLETE • {seasonState}
          </p>
        </div>

        <div style={{ position: 'relative' }}>
          <div style={{
            height: '8px',
            background: 'rgba(255, 255, 255, 0.05)',
            borderRadius: '4px',
            overflow: 'hidden',
            border: '1px solid rgba(255, 255, 255, 0.08)'
          }}>
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPercentage}%` }}
              transition={{ duration: 1.5, ease: 'easeOut', delay: 0.3 }}
              style={{
                height: '100%',
                background: 'linear-gradient(90deg, #E8002D, #FF4D6A)',
                borderRadius: '4px'
              }}
            />
          </div>

          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            marginTop: '10px',
            fontFamily: 'JetBrains Mono',
            fontSize: '10px',
            color: 'rgba(255, 255, 255, 0.4)',
            letterSpacing: '0.08em'
          }}>
            <span>ROUND 1</span>
            <span>ROUND {racesWithStatus.length || '-'}</span>
          </div>
          {nextSeasonNote && (
            <p style={{
              textAlign: 'center',
              marginTop: '16px',
              color: 'rgba(255, 255, 255, 0.55)',
              fontSize: '12px',
              letterSpacing: '0.08em',
              fontFamily: 'JetBrains Mono',
              textTransform: 'uppercase'
            }}>
              {nextSeasonNote}
            </p>
          )}
        </div>
      </div>

      {racesWithStatus.length === 0 && (
        <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '40px 5%', textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>
          {loadingSchedule
            ? 'Loading the calendar…'
            : scheduleError
              ? "Couldn't reach the schedule service. Try again in a minute."
              : 'No races scheduled yet.'}
        </div>
      )}

      {/* Filter Tabs */}
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 5%', marginBottom: '40px' }}>
        <div style={{ display: 'flex', gap: '10px' }}>
          {['ALL RACES', 'UPCOMING', 'COMPLETED'].map(tab => (
            <button
              key={tab}
              onClick={() => setFilter(tab.split(' ')[0])}
              style={{
                background: filter === tab.split(' ')[0] ? '#E8002D' : 'rgba(255, 255, 255, 0.03)',
                color: filter === tab.split(' ')[0] ? 'white' : 'rgba(255, 255, 255, 0.5)',
                border: filter === tab.split(' ')[0] ? 'none' : '1px solid rgba(255, 255, 255, 0.08)',
                padding: '14px 28px',
                borderRadius: '8px',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.12em',
                fontFamily: 'Titillium Web',
                cursor: 'pointer',
                transition: 'all 0.3s',
                boxShadow: filter === tab.split(' ')[0] ? '0 4px 16px rgba(232, 0, 45, 0.3)' : 'none'
              }}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Race Cards - Premium Redesign */}
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 5%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredRaces.map((race, index) => {
            const isNext = race.round === racesWithStatus[nextRaceIndex]?.round;
            const qualFormatted = { date: formatSessionDay(race.qualifyingUTC), time: formatSessionTime(race.qualifyingUTC) };
            const raceFormatted = { date: formatSessionDay(race.raceUTC), time: formatSessionTime(race.raceUTC) };

            // Get card background
            let cardBackground = 'linear-gradient(to right, #1a1a1a 0%, #111111 40%, #0d0d0d 100%)';
            if (isNext) cardBackground = 'linear-gradient(to right, rgba(232,0,45,0.08) 0%, #111111 50%, #0d0d0d 100%)';
            if (race.status === 'completed') cardBackground = 'linear-gradient(to right, rgba(57,255,20,0.04) 0%, #111111 50%, #0d0d0d 100%)';

            return (
              <motion.div
                key={race.round}
                ref={isNext ? nextRaceRef : null}
                initial={{ opacity: 0, x: -30 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.06, duration: 0.5 }}
                whileHover={{ 
                  y: -4,
                  transition: { duration: 0.2 }
                }}
                style={{
                  background: cardBackground,
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  borderLeft: '4px solid transparent',
                  borderRadius: '16px',
                  padding: '28px 32px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '32px',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'border-left-color 0.3s, box-shadow 0.3s',
                  boxShadow: '0 4px 24px rgba(0, 0, 0, 0.3)'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderLeftColor = '#E8002D';
                  const watermark = e.currentTarget.querySelector('.country-watermark');
                  if (watermark) watermark.style.opacity = '0.08';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderLeftColor = 'transparent';
                  const watermark = e.currentTarget.querySelector('.country-watermark');
                  if (watermark) watermark.style.opacity = race.status === 'completed' ? '0.04' : '0.035';
                }}
              >
                {/* Country Name Watermark */}
                <div
                  className="country-watermark"
                  style={{
                    position: 'absolute',
                    right: '-50px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    fontSize: '90px',
                    fontWeight: 900,
                    fontFamily: 'Titillium Web',
                    color: 'white',
                    opacity: race.status === 'completed' ? '0.04' : '0.035',
                    letterSpacing: '-0.02em',
                    textTransform: 'uppercase',
                    pointerEvents: 'none',
                    transition: 'opacity 0.3s',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {race.country.toUpperCase()}
                </div>

                {/* Round Number Badge */}
                <div style={{
                  position: 'absolute',
                  top: '16px',
                  left: '16px',
                  background: 'rgba(0, 0, 0, 0.4)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  borderRadius: '20px',
                  padding: '6px 14px',
                  zIndex: 2
                }}>
                  <p style={{
                    color: 'rgba(255, 255, 255, 0.5)',
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    fontFamily: 'JetBrains Mono',
                    margin: 0
                  }}>
                    RD {race.round.toString().padStart(2, '0')}
                  </p>
                </div>

                {/* Large Flag */}
                <div style={{
                  fontSize: '80px',
                  lineHeight: 1,
                  flexShrink: 0,
                  zIndex: 1
                }}>
                  {race.flag}
                </div>

                {/* Race Info */}
                <div style={{ flex: 1, zIndex: 1, minWidth: 0 }}>
                  <div style={{
                    borderLeft: '3px solid #E8002D',
                    paddingLeft: '20px',
                    marginBottom: '12px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '10px' }}>
                      <h2 style={{
                        color: 'white',
                        fontSize: '32px',
                        fontWeight: 900,
                        fontFamily: 'Titillium Web',
                        margin: 0,
                        textTransform: 'uppercase',
                        letterSpacing: '-0.01em'
                      }}>
                        {race.raceName.replace(' Grand Prix', '')}
                      </h2>

                      {/* Sprint Badge */}
                      {race.sprint && (
                        <span style={{
                          background: 'rgba(255, 107, 0, 0.15)',
                          color: '#FF6B00',
                          border: '1px solid rgba(255, 107, 0, 0.3)',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          fontSize: '10px',
                          fontWeight: 700,
                          letterSpacing: '0.1em',
                          fontFamily: 'JetBrains Mono',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}>
                          ⚡ SPRINT
                        </span>
                      )}

                      {/* Next Badge with Pulse */}
                      {isNext && (
                        <motion.span
                          animate={{ 
                            opacity: [1, 0.7, 1],
                            boxShadow: [
                              '0 0 0px rgba(232, 0, 45, 0)',
                              '0 0 20px rgba(232, 0, 45, 0.5)',
                              '0 0 0px rgba(232, 0, 45, 0)'
                            ]
                          }}
                          transition={{ duration: 1.5, repeat: Infinity }}
                          style={{
                            background: '#E8002D',
                            color: 'white',
                            padding: '6px 12px',
                            borderRadius: '6px',
                            fontSize: '10px',
                            fontWeight: 700,
                            letterSpacing: '0.1em',
                            fontFamily: 'JetBrains Mono'
                          }}
                        >
                          NEXT
                        </motion.span>
                      )}

                      {/* Completed Badge */}
                      {race.status === 'completed' && (
                        <span style={{
                          background: 'rgba(57, 255, 20, 0.1)',
                          color: '#39FF14',
                          border: '1px solid rgba(57, 255, 20, 0.3)',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          fontSize: '10px',
                          fontWeight: 700,
                          letterSpacing: '0.1em',
                          fontFamily: 'JetBrains Mono',
                          boxShadow: '0 0 10px rgba(57, 255, 20, 0.15)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}>
                          ✓ COMPLETED
                        </span>
                      )}
                    </div>

                    <p style={{
                      color: 'rgba(255, 255, 255, 0.5)',
                      fontSize: '14px',
                      margin: 0,
                      marginBottom: '6px',
                      fontWeight: 600
                    }}>
                      {race.circuit}
                    </p>
                    <p style={{
                      color: 'rgba(255, 255, 255, 0.35)',
                      fontSize: '12px',
                      margin: 0
                    }}>
                      {race.city}, {race.country}
                    </p>
                  </div>

                  {/* Top 3 Results - Premium Chips (only for completed races) */}
                  {race.status === 'completed' && (
                    <div style={{
                      marginTop: '20px',
                      padding: '16px 20px',
                      background: 'rgba(57, 255, 20, 0.03)',
                      borderRadius: '10px',
                      border: '1px solid rgba(57, 255, 20, 0.1)'
                    }}>
                      <p style={{
                        color: 'rgba(255, 255, 255, 0.4)',
                        fontSize: '9px',
                        marginBottom: '12px',
                        letterSpacing: '0.12em',
                        fontFamily: 'JetBrains Mono',
                        textTransform: 'uppercase'
                      }}>
                        Podium
                      </p>
                      {(() => {
                        const topThreeData = toPodiumChips(race.round);

                        if (!topThreeData || topThreeData.length === 0) {
                          return (
                            <div style={{
                              color: 'rgba(255, 255, 255, 0.3)',
                              fontSize: '12px',
                              fontStyle: 'italic',
                              textAlign: 'center',
                              padding: '10px'
                            }}>
                              {loadingSchedule ? 'Loading results…' : 'Results not published yet'}
                            </div>
                          );
                        }

                        return (
                          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                            {topThreeData.map(result => {
                              const positionColors = {
                                1: '#FFD700',
                                2: '#C0C0C0',
                                3: '#CD7F32'
                              };
                              return (
                                <div key={result.position} style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '10px',
                                  background: 'rgba(0, 0, 0, 0.3)',
                                  backdropFilter: 'blur(10px)',
                                  border: '1px solid rgba(255, 255, 255, 0.08)',
                                  borderRadius: '8px',
                                  padding: '8px 14px'
                                }}>
                                  <div style={{
                                    width: '24px',
                                    height: '24px',
                                    borderRadius: '50%',
                                    background: positionColors[result.position],
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontFamily: 'JetBrains Mono',
                                    fontSize: '11px',
                                    fontWeight: 900,
                                    color: '#000',
                                    flexShrink: 0
                                  }}>
                                    {result.position}
                                  </div>
                                  <span style={{
                                    color: 'white',
                                    fontSize: '14px',
                                    fontWeight: 700,
                                    fontFamily: 'Titillium Web'
                                  }}>
                                    {result.driver}
                                  </span>
                                  <div style={{
                                    width: '8px',
                                    height: '8px',
                                    borderRadius: '50%',
                                    background: result.color,
                                    flexShrink: 0
                                  }} />
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* Session Boxes - Minimal Premium Design */}
                <div style={{ display: 'flex', gap: '14px', flexShrink: 0, zIndex: 1 }}>
                  {/* Qualifying */}
                  <div style={{
                    background: 'rgba(0, 0, 0, 0.3)',
                    backdropFilter: 'blur(10px)',
                    borderTop: `3px solid ${isQualifyingPast(race) ? 'rgba(191, 95, 255, 0.3)' : '#BF5FFF'}`,
                    borderRadius: '10px',
                    padding: '20px 20px',
                    minWidth: '140px',
                    opacity: isQualifyingPast(race) ? 0.5 : 1,
                    position: 'relative'
                  }}>
                    {isQualifyingPast(race) && (
                      <div style={{
                        position: 'absolute',
                        top: '8px',
                        right: '8px',
                        color: 'rgba(255, 255, 255, 0.4)',
                        fontSize: '9px',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        fontFamily: 'JetBrains Mono'
                      }}>
                        ✓ DONE
                      </div>
                    )}
                    <p style={{
                      color: isQualifyingPast(race) ? 'rgba(191, 95, 255, 0.5)' : '#BF5FFF',
                      fontSize: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      marginBottom: '10px',
                      fontFamily: 'JetBrains Mono',
                      textTransform: 'uppercase'
                    }}>
                      Qualifying
                    </p>
                    <p style={{ 
                      color: isQualifyingPast(race) ? 'rgba(255, 255, 255, 0.4)' : 'white',
                      fontSize: '16px', 
                      fontWeight: 700, 
                      marginBottom: '6px',
                      fontFamily: 'Titillium Web'
                    }}>
                      {qualFormatted.date}
                    </p>
                    <p style={{ 
                      color: isQualifyingPast(race) ? 'rgba(191, 95, 255, 0.4)' : '#BF5FFF',
                      fontSize: '13px', 
                      fontFamily: 'JetBrains Mono',
                      fontWeight: 600
                    }}>
                      {qualFormatted.time}
                    </p>
                  </div>

                  {/* Race */}
                  <div style={{
                    background: 'rgba(0, 0, 0, 0.3)',
                    backdropFilter: 'blur(10px)',
                    borderTop: `3px solid ${race.status === 'completed' ? 'rgba(232, 0, 45, 0.3)' : '#E8002D'}`,
                    borderRadius: '10px',
                    padding: '20px 20px',
                    minWidth: '140px',
                    opacity: race.status === 'completed' ? 0.5 : 1,
                    position: 'relative'
                  }}>
                    {race.status === 'completed' && (
                      <div style={{
                        position: 'absolute',
                        top: '8px',
                        right: '8px',
                        color: 'rgba(255, 255, 255, 0.4)',
                        fontSize: '9px',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        fontFamily: 'JetBrains Mono'
                      }}>
                        ✓ DONE
                      </div>
                    )}
                    <p style={{
                      color: race.status === 'completed' ? 'rgba(232, 0, 45, 0.5)' : '#E8002D',
                      fontSize: '10px',
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      marginBottom: '10px',
                      fontFamily: 'JetBrains Mono',
                      textTransform: 'uppercase'
                    }}>
                      Race
                    </p>
                    <p style={{ 
                      color: race.status === 'completed' ? 'rgba(255, 255, 255, 0.4)' : 'white',
                      fontSize: '16px', 
                      fontWeight: 700, 
                      marginBottom: '6px',
                      fontFamily: 'Titillium Web'
                    }}>
                      {raceFormatted.date}
                    </p>
                    <p style={{ 
                      color: race.status === 'completed' ? 'rgba(232, 0, 45, 0.4)' : '#E8002D',
                      fontSize: '13px', 
                      fontFamily: 'JetBrains Mono',
                      fontWeight: 600
                    }}>
                      {raceFormatted.time}
                    </p>
                  </div>
                </div>

                {/* Circuit Info - only when the data source provides it */}
                {(race.circuitLength || race.lapRecord) && (
                <div style={{
                  background: 'rgba(0, 0, 0, 0.2)',
                  borderTop: '2px solid rgba(255, 255, 255, 0.1)',
                  borderLeft: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: '10px',
                  padding: '20px 20px',
                  minWidth: '160px',
                  flexShrink: 0,
                  zIndex: 1
                }}>
                  <div style={{ marginBottom: race.lapRecord ? '16px' : 0 }}>
                    <p style={{
                      color: 'rgba(255, 255, 255, 0.4)',
                      fontSize: '9px',
                      marginBottom: '6px',
                      letterSpacing: '0.12em',
                      fontFamily: 'JetBrains Mono',
                      textTransform: 'uppercase'
                    }}>
                      Circuit Length
                    </p>
                    <p style={{
                      color: 'white',
                      fontSize: '18px',
                      fontWeight: 700,
                      fontFamily: 'JetBrains Mono',
                      margin: 0
                    }}>
                      {race.circuitLength}
                    </p>
                  </div>

                  {race.lapRecord && (
                    <div>
                      <p style={{
                        color: 'rgba(255, 255, 255, 0.4)',
                        fontSize: '9px',
                        marginBottom: '6px',
                        letterSpacing: '0.12em',
                        fontFamily: 'JetBrains Mono',
                        textTransform: 'uppercase'
                      }}>
                        Lap Record
                      </p>
                      <p style={{
                        color: '#E8002D',
                        fontSize: '15px',
                        fontWeight: 700,
                        fontFamily: 'JetBrains Mono',
                        margin: 0
                      }}>
                        {race.lapRecord}
                      </p>
                    </div>
                  )}
                </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default SchedulePage;
