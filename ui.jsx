const { useState, useEffect } = React;

const FloatingBackground = () => {
    return (
        <div className="floating-bg">
            <div className="float-item icon-1">🏢</div>
            <div className="float-item icon-2">🏗️</div>
            <div className="float-item icon-3">🏙️</div>
            <div className="float-item icon-4">🏗️</div>
            <div className="float-item icon-5">🗼</div>
            <div className="float-item icon-6">🏨</div>
        </div>
    );
};

const ShootingStars = ({ count = 1, global = false }) => {
    const [stars, setStars] = useState([]);

    useEffect(() => {
        const spawnStars = () => {
            const newStars = Array.from({ length: count }).map((_, i) => ({
                id: Date.now() + i,
                top: Math.random() * (global ? 80 : 40) + (global ? 5 : 10), // span screen
                delay: Math.random() * 2.5, // stagger spawns up to 2.5s
            }));
            
            setStars(newStars);
            
            // clear stars before the next 5s interval
            setTimeout(() => {
                setStars([]);
            }, 4500);
        };

        // Initial delay before spawning first star
        const interval = setInterval(spawnStars, 5000);
        return () => clearInterval(interval);
    }, [count, global]);

    if (stars.length === 0) return null;

    return (
        <React.Fragment>
            {stars.map((star) => (
                <div 
                    key={star.id}
                    className={`shooting-star-wrapper ${global ? 'global-star' : ''}`} 
                    style={{ 
                        top: `${star.top}%`,
                        animationDelay: `${star.delay}s`
                    }}
                >
                    <div className="shooting-star"></div>
                </div>
            ))}
        </React.Fragment>
    );
};

const TowerCrane = () => {
    const [hookX, setHookX] = useState(window.innerWidth / 2);
    const [hookY, setHookY] = useState(100);

    useEffect(() => {
        let animationFrameId;
        const updateHook = () => {
            if (window.craneHookState) {
                setHookX(window.craneHookState.x);
                setHookY(window.craneHookState.y);
            }
            animationFrameId = requestAnimationFrame(updateHook);
        };
        updateHook();
        return () => cancelAnimationFrame(animationFrameId);
    }, []);

    return (
        <div className="crane-wrapper">
            <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 1, overflow: 'visible' }}>
                {/* Backstay: Peak to Counter-jib */}
                <line x1="calc(100vw - 110px)" y1="-40" x2="calc(100vw - 10px)" y2="100" stroke="#333" strokeWidth="4" />
                {/* Forestay: Peak to Jib front */}
                <line x1="calc(100vw - 110px)" y1="-40" x2="80" y2="100" stroke="#333" strokeWidth="4" />
                {/* Mid forestay */}
                <line x1="calc(100vw - 110px)" y1="-40" x2="calc(100vw - 400px)" y2="100" stroke="#555" strokeWidth="2" />
                {/* Hoist cable */}
                <line x1={hookX} y1="110" x2={hookX} y2={hookY + 30} stroke="#111" strokeWidth="3" />
            </svg>

            <div className="crane-mast"></div>
            
            <div className="crane-counter-jib">
                <div className="crane-weight"></div>
            </div>

            <div className="crane-jib"></div>
            
            <div className="crane-top-pyramid"></div>

            <div className="crane-trolley" style={{ left: `${hookX}px` }}></div>
            
            <div className="crane-hook-block" style={{ left: `${hookX}px`, top: `${hookY + 50}px` }}>
                <div className="hook-curve"></div>
            </div>
        </div>
    );
};

const StormEffect = () => {
    const [isStorming, setIsStorming] = useState(false);
    const [lightning, setLightning] = useState(false);

    useEffect(() => {
        const checkStorm = () => {
            setIsStorming(!!window.isStorming);
        };
        const interval = setInterval(checkStorm, 200);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (!isStorming) {
            setLightning(false);
            return;
        }

        let lightningTimeout;
        const triggerLightning = () => {
            if (Math.random() > 0.6) {
                setLightning(true);
                setTimeout(() => setLightning(false), 50 + Math.random() * 150);
            }
            const nextFlash = 1000 + Math.random() * 4000;
            lightningTimeout = setTimeout(triggerLightning, nextFlash);
        };

        triggerLightning();
        return () => clearTimeout(lightningTimeout);
    }, [isStorming]);

    if (!isStorming) return null;

    return (
        <div className={`storm-overlay ${lightning ? 'lightning-flash' : ''}`}>
            <div className="rain-container">
                {Array.from({ length: 60 }).map((_, i) => (
                    <div 
                        key={i} 
                        className="raindrop" 
                        style={{ 
                            left: `${Math.random() * 100}%`, 
                            animationDelay: `${Math.random() * 2}s`,
                            animationDuration: `${0.4 + Math.random() * 0.3}s`,
                            opacity: 0.3 + Math.random() * 0.4
                        }}
                    ></div>
                ))}
            </div>
        </div>
    );
};

const GameOverPanel = ({ onRetry }) => {
    return (
        <div className="game-over-overlay">
            <div className="game-over-panel">
                <div className="game-over-bar"></div>
                <div className="space-background"></div>
                <ShootingStars count={3} />
                <h2 className="game-over-title">GAME OVER</h2>
                <p className="game-over-score">FINAL SCORE: {window.score || 0}</p>
                <div className="space-decoration">
                    <div className="planet"></div>
                    <div className="stars-layer"></div>
                </div>
                <button className="retry-btn" onClick={onRetry}>
                    <span className="retry-text">RETRY GAME</span>
                    <div className="btn-glow"></div>
                </button>
            </div>
        </div>
    );
};
// --- App ---
function App() {
    const [isCameraReady, setIsCameraReady] = useState(window.cameraReady || false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isGameOver, setIsGameOver] = useState(false);

    useEffect(() => {
        const checkGameOver = () => {
            if (window.isGameOver && !isGameOver) {
                setIsGameOver(true);
            } else if (!window.isGameOver && isGameOver) {
                setIsGameOver(false);
            }
        };
        const interval = setInterval(checkGameOver, 500);
        return () => clearInterval(interval);
    }, [isGameOver]);

    useEffect(() => {
        const handleCameraReady = () => setIsCameraReady(true);
        window.addEventListener('camera-ready', handleCameraReady);
        return () => window.removeEventListener('camera-ready', handleCameraReady);
    }, []);

    const handleStart = () => {
        setIsPlaying(true);
        if (window.startGame) window.startGame();
    };

    if (isPlaying) {
        return (
            <React.Fragment>
                <TowerCrane />
                <StormEffect />
                {isGameOver && <GameOverPanel onRetry={handleStart} />}
            </React.Fragment>
        );
    }

    return (
        <div className="react-overlay light-blue-bg">
            <FloatingBackground />
            <ShootingStars count={5} global={true} />
            <div className="react-panel">
                <div className="panel-stars"></div>
                <ShootingStars />
                <h1 className="react-title">AR TOWER DROP</h1>
                <div className="react-bubbles-container">
                    <div className="bubble">
                        <div className="bubble-icon">↔️</div>
                        <div className="bubble-text">Move hand side-to-side for the Crane</div>
                    </div>
                    <div className="bubble">
                        <div className="bubble-icon">✌️</div>
                        <div className="bubble-text">Victory sign to drop block</div>
                    </div>
                </div>
                <button 
                    className="react-start-btn" 
                    onClick={handleStart} 
                    disabled={!isCameraReady}
                >
                    {isCameraReady ? 'START GAME' : 'LOADING CAMERA...'}
                </button>
            </div>
        </div>
    );
}

const root = ReactDOM.createRoot(document.getElementById('react-root'));
root.render(<App />);
