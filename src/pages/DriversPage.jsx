import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import useDriverGrid, {
  driverFullName,
  driverTeamColor,
  driverInitials,
  driverAge,
  nationalityFlag,
} from '../hooks/useDriverGrid';

const label = { color: 'rgba(255, 255, 255, 0.5)', fontSize: '10px', marginBottom: '4px', textTransform: 'uppercase' };

const DriversPage = () => {
  const { grid, drivers, loading, error } = useDriverGrid();

  if (loading) {
    return (
      <div style={{ background: '#0a0a0a', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'white', fontSize: '20px' }}>Loading drivers...</p>
      </div>
    );
  }

  return (
    <div style={{ background: '#0a0a0a', minHeight: '100vh', paddingTop: '120px', paddingBottom: '80px' }}>
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 5%' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '60px' }}>
          <div style={{ width: '4px', height: '56px', background: '#E8002D', borderRadius: '2px' }} />
          <div>
            <h1
              style={{
                color: 'white',
                fontSize: '48px',
                fontWeight: 900,
                fontFamily: 'Titillium Web',
                textTransform: 'uppercase',
                letterSpacing: '0.02em',
                lineHeight: 1,
              }}
            >
              {grid?.season ? `${grid.season} Drivers` : 'Drivers'}
            </h1>
            {grid?.round ? (
              <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '12px', fontFamily: 'JetBrains Mono', letterSpacing: '0.1em', marginTop: '8px' }}>
                CHAMPIONSHIP ORDER AFTER ROUND {grid.round}
              </p>
            ) : null}
          </div>
        </div>

        {drivers.length === 0 ? (
          <p style={{ color: 'rgba(255,255,255,0.5)', textAlign: 'center', padding: '60px 0' }}>
            {error ? "Couldn't load drivers. Try again in a minute." : 'No drivers listed for this season yet.'}
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '24px' }}>
            {drivers.map((driver, index) => {
              const teamColor = driverTeamColor(driver);
              const name = driverFullName(driver);
              const age = driverAge(driver.dateOfBirth);
              const flag = nationalityFlag(driver.nationality);

              return (
                <Link key={driver.driverId} to={`/driver/${driver.driverId}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                  <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.03, duration: 0.5 }}
                    whileHover={{ y: -8, transition: { duration: 0.2 } }}
                    style={{
                      background: 'rgba(26, 26, 26, 0.8)',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                      cursor: 'pointer',
                      height: '100%',
                      position: 'relative',
                    }}
                  >
                    <div style={{ height: '4px', background: teamColor }} />

                    {/* Championship position */}
                    <div
                      style={{
                        position: 'absolute',
                        top: '12px',
                        left: '12px',
                        zIndex: 3,
                        padding: '6px 10px',
                        borderRadius: '999px',
                        border: '1px solid rgba(255, 255, 255, 0.16)',
                        background: 'rgba(0, 0, 0, 0.65)',
                        color: 'white',
                        fontSize: '11px',
                        fontWeight: 800,
                        fontFamily: 'JetBrains Mono',
                        letterSpacing: '0.08em',
                      }}
                    >
                      P{driver.position} · {driver.points} PTS
                    </div>

                    {/* Car number watermark */}
                    <div
                      style={{
                        position: 'absolute',
                        top: '20%',
                        right: '-10%',
                        fontSize: '160px',
                        fontWeight: 900,
                        fontFamily: 'Titillium Web',
                        color: teamColor,
                        opacity: 0.08,
                        lineHeight: 1,
                        userSelect: 'none',
                        pointerEvents: 'none',
                      }}
                    >
                      {driver.number}
                    </div>

                    <div style={{ padding: '24px', position: 'relative', zIndex: 1 }}>
                      <div
                        style={{
                          width: '100%',
                          height: '240px',
                          marginBottom: '20px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}
                      >
                        {driver.headshotUrl ? (
                          <img
                            src={driver.headshotUrl}
                            alt={name}
                            style={{ height: '100%', width: '100%', objectFit: 'contain', objectPosition: 'center top' }}
                          />
                        ) : (
                          <div
                            style={{
                              width: '140px',
                              height: '140px',
                              borderRadius: '50%',
                              background: `${teamColor}33`,
                              border: `2px solid ${teamColor}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'white',
                              fontSize: '44px',
                              fontWeight: 900,
                              fontFamily: 'Titillium Web',
                            }}
                          >
                            {driverInitials(driver)}
                          </div>
                        )}
                      </div>

                      <h2 style={{ color: 'white', fontSize: '24px', fontWeight: 900, fontFamily: 'Titillium Web', marginBottom: '8px', lineHeight: 1.2 }}>
                        {name}
                      </h2>

                      <p
                        style={{
                          color: teamColor,
                          fontSize: '14px',
                          fontWeight: 700,
                          fontFamily: 'Titillium Web',
                          marginBottom: '16px',
                          textTransform: 'uppercase',
                        }}
                      >
                        {driver.constructorName}
                      </p>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr 1fr',
                          gap: '12px',
                          paddingTop: '16px',
                          borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                        }}
                      >
                        <div>
                          <p style={label}>Number</p>
                          <p style={{ color: 'white', fontSize: '20px', fontWeight: 900, fontFamily: 'JetBrains Mono' }}>#{driver.number}</p>
                        </div>
                        <div>
                          <p style={label}>Wins</p>
                          <p style={{ color: 'white', fontSize: '20px', fontWeight: 900, fontFamily: 'JetBrains Mono' }}>{driver.wins}</p>
                        </div>
                        <div>
                          <p style={label}>Age</p>
                          <p style={{ color: 'white', fontSize: '20px', fontWeight: 900, fontFamily: 'JetBrains Mono' }}>{age ?? '—'}</p>
                        </div>
                      </div>

                      <div style={{ marginTop: '12px' }}>
                        <p style={label}>Nationality</p>
                        <p style={{ color: 'white', fontSize: '13px', fontWeight: 700 }}>
                          {flag ? `${flag} ` : ''}
                          {driver.nationality || '—'}
                        </p>
                      </div>

                      {driver.code && (
                        <div style={{ marginTop: '16px', padding: '12px', background: 'rgba(232, 0, 45, 0.1)', borderRadius: '6px', textAlign: 'center' }}>
                          <p style={{ color: '#E8002D', fontSize: '12px', fontWeight: 700, letterSpacing: '0.15em' }}>{driver.code}</p>
                        </div>
                      )}
                    </div>

                    <motion.div
                      initial={{ opacity: 0 }}
                      whileHover={{ opacity: 1 }}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: `linear-gradient(to top, ${teamColor}15, transparent)`,
                        pointerEvents: 'none',
                      }}
                    />
                  </motion.div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default DriversPage;
