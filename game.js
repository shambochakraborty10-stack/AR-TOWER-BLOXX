// Global Hand State
const handState = {
    x: 0.5,
    y: 0.2,
    isFist: false,
    isOpenPalm: false,
    isVictory: false,
    isVisible: false
};

// HTML elements
const videoElement = document.getElementById('videoElement');
// React UI handles start menu
window.cameraReady = false;

// MediaPipe Setup
const hands = new Hands({
    locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
    }
});

hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

hands.onResults(onResults);

function onResults(results) {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        handState.isVisible = true;
        const landmarks = results.multiHandLandmarks[0];

        // Track Thumb Tip (4)
        handState.x = landmarks[4].x;
        handState.y = landmarks[4].y;

        // (Pinch distance logic removed in favor of Fist)

        const getDist = (p1, p2) => Math.hypot(p1.x - p2.x, p1.y - p2.y);

        // Strict curling check for each finger to eliminate false positives
        // If a finger is curled, its tip is closer to the wrist than its metacarpal joint is (or roughly the same distance).
        const indexCurled = getDist(landmarks[8], landmarks[0]) < getDist(landmarks[5], landmarks[0]) + 0.05;
        const middleCurled = getDist(landmarks[12], landmarks[0]) < getDist(landmarks[9], landmarks[0]) + 0.05;
        const ringCurled = getDist(landmarks[16], landmarks[0]) < getDist(landmarks[13], landmarks[0]) + 0.05;
        const pinkyCurled = getDist(landmarks[20], landmarks[0]) < getDist(landmarks[17], landmarks[0]) + 0.05;
        const othersCurled = indexCurled && middleCurled && ringCurled && pinkyCurled;

        // Thresholds based on tip-to-wrist distance
        handState.isOpenPalm = !othersCurled; // simplified
        handState.isFist = othersCurled && getDist(landmarks[4], landmarks[5]) < 0.1;

        // Victory sign detection: Index and Middle extended, Ring and Pinky curled
        const indexExtended = getDist(landmarks[8], landmarks[0]) > getDist(landmarks[5], landmarks[0]) + 0.1;
        const middleExtended = getDist(landmarks[12], landmarks[0]) > getDist(landmarks[9], landmarks[0]) + 0.1;
        // Ring and Pinky are already checked for curled in ringCurled and pinkyCurled
        handState.isVictory = indexExtended && middleExtended && ringCurled && pinkyCurled;

        // Debugging visually via index.html could be done, but keeping it logic-only
    } else {
        handState.isVisible = false;
        handState.isOpenPalm = false;
        handState.isFist = false;
        handState.isVictory = false;
    }
}

try {
    const camera = new Camera(videoElement, {
        onFrame: async () => {
            await hands.send({ image: videoElement });
        },
        width: 1280,
        height: 720
    });
    camera.start().then(() => {
        window.cameraReady = true;
        window.dispatchEvent(new Event('camera-ready'));
    }).catch(e => {
        console.error("Camera setup failed: " + e.message);
    });
} catch (e) {
    console.error("Camera API unavailable: " + e.message);
}

window.startGame = () => {
    isCountingDown = true;
    countdownToStart = 5;
    timeRemaining = 90;
    score = 0;

    // Clear old blocks
    if (placedBlocks) {
        placedBlocks.forEach(b => { if (b) b.destroy(); });
        placedBlocks = [];
    }
    if (currentBlock) {
        currentBlock.destroy();
        currentBlock = null;
    }

    if (window.scoreText) window.scoreText.setText("SCORE: 0");
    window.gameStarted = false;
    window.isGameOver = false;

    if (window.gameScene) {
        // Reset camera and background positions
        window.gameScene.cameras.main.setScroll(0, 0);
        if (window.gameScene.bg1) window.gameScene.bg1.setPosition(window.gameScene.cameras.main.width / 2, window.gameScene.cameras.main.height / 2);
        if (window.gameScene.bg2) window.gameScene.bg2.setPosition(window.gameScene.cameras.main.width / 2, -window.gameScene.cameras.main.height / 2);
        window.gameScene.bgStage = 0;

        if (timerText) {
            timerText.setText(`STARTS IN: ${countdownToStart}`);
            timerText.setStyle({ fill: '#ffaa00', fontSize: '42px', stroke: '#000000', strokeThickness: 8 });
        }
        spawnNewBlock(window.gameScene); // Spawn early so player can aim
    }
};

// Phaser Setup
const config = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: window.innerWidth,
    height: window.innerHeight,
    transparent: true,
    physics: {
        default: 'matter',
        matter: {
            gravity: { y: 2 },
            debug: false
        }
    },
    scene: {
        preload: preload,
        create: create,
        update: update
    },
    scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH
    }
};

const game = new Phaser.Game(config);

window.gameStarted = false;
window.gameScene = null;
let craneHook;
let craneLine;
let currentBlock;
let placedBlocks = [];
let placedBlocksGroup;
let ground;
let lastVictoryState = false;
let timerText;
let timeRemaining = 90;
let gameTimerEvent;
let isCountingDown = false;
let countdownToStart = 5;
window.score = 0;
let scoreText;
window.isGameOver = false;

function preload() {
    // Load downscaled block image from the current folder
    this.load.image('block', 'gemini_small.png');
    this.load.image('bg1', 'srm22.png');
    this.load.image('bg2', 'blue bloxx 2.0.jpg');

    // Crane texture
    const craneG = this.add.graphics();
    craneG.fillStyle(0x333333);
    craneG.fillRect(0, 0, 30, 20);
    craneG.fillStyle(0xffaa00);
    craneG.fillCircle(15, 20, 8);
    craneG.generateTexture('crane', 30, 30);
    craneG.destroy();

    // Particles for antigravity removed
}

function create() {
    window.gameScene = this;

    // Backgrounds
    this.bgStage = 0;
    this.bg1 = this.add.image(this.cameras.main.width / 2, this.cameras.main.height / 2, 'bg1').setDepth(-1);
    this.bg1.setScrollFactor(0);
    this.bg2 = this.add.image(this.cameras.main.width / 2, -this.cameras.main.height / 2, 'bg2').setDepth(-1);
    this.bg2.setScrollFactor(0);

    // Scale like CSS cover
    let scaleX1 = this.cameras.main.width / this.bg1.width;
    let scaleY1 = this.cameras.main.height / this.bg1.height;
    this.bg1.setScale(Math.max(scaleX1, scaleY1));

    let scaleX2 = this.cameras.main.width / this.bg2.width;
    let scaleY2 = this.cameras.main.height / this.bg2.height;
    this.bg2.setScale(Math.max(scaleX2, scaleY2));

    // Add timer text
    timerText = this.add.text(20, 20, "READY...", {
        fontFamily: '"Impact", "Arial Black", sans-serif',
        fontSize: '40px',
        fill: '#ffffff',
        stroke: '#000000',
        strokeThickness: 8,
        shadow: { offsetX: 3, offsetY: 3, color: 'rgba(0,0,0,0.5)', blur: 5, fill: true, stroke: true }
    });
    timerText.setDepth(20);
    timerText.setScrollFactor(0);

    // Add Score UI
    this.scoreContainer = this.add.container(this.cameras.main.width / 2, 20);

    let scoreBg = this.add.graphics();
    scoreBg.fillStyle(0x000000, 0.7);
    scoreBg.fillRoundedRect(-90, 0, 180, 50, 15);
    scoreBg.lineStyle(4, 0xffd700, 1);
    scoreBg.strokeRoundedRect(-90, 0, 180, 50, 15);

    scoreText = this.add.text(0, 25, "SCORE: 0", {
        fontFamily: '"Impact", "Arial Black", sans-serif',
        fontSize: '28px',
        fill: '#ffd700',
        stroke: '#000000',
        strokeThickness: 4,
        shadow: { offsetX: 2, offsetY: 2, color: 'rgba(0,0,0,0.8)', blur: 4, fill: true, stroke: true }
    }).setOrigin(0.5);

    this.scoreContainer.add([scoreBg, scoreText]);
    this.scoreContainer.setDepth(20);
    this.scoreContainer.setScrollFactor(0);
    window.scoreText = scoreText; // expose for startGame reset

    // Add Wind Alert Text
    this.windAlertText = this.add.text(this.cameras.main.width / 2, 80, "", {
        fontFamily: '"Impact", "Arial Black", sans-serif',
        fontSize: '48px',
        fill: '#ff0000',
        stroke: '#ffffff',
        strokeThickness: 6,
        shadow: { offsetX: 3, offsetY: 3, color: 'rgba(0,0,0,0.5)', blur: 4, fill: true, stroke: true }
    }).setOrigin(0.5).setDepth(25).setScrollFactor(0).setVisible(false);

    // Phaser timer event
    gameTimerEvent = this.time.addEvent({
        delay: 1000,
        callback: () => {
            if (isCountingDown) {
                countdownToStart--;
                if (countdownToStart > 0) {
                    timerText.setText(`STARTS IN: ${countdownToStart}`);
                } else {
                    isCountingDown = false;
                    window.gameStarted = true;
                    // Initial update for real timer
                    let mins = Math.floor(timeRemaining / 60);
                    let secs = timeRemaining % 60;
                    timerText.setText(`Time: ${mins}:${secs < 10 ? '0' : ''}${secs}`);
                    timerText.setStyle({ fill: '#ffffff', fontSize: '40px' });
                }
                return;
            }

            if (!window.gameStarted || timeRemaining <= 0) return;
            timeRemaining--;
            let mins = Math.floor(timeRemaining / 60);
            let secs = timeRemaining % 60;
            timerText.setText(`Time: ${mins}:${secs < 10 ? '0' : ''}${secs}`);

            if (timeRemaining <= 0) {
                // Time's up
                timerText.setText("TIME UP!");
                timerText.setStyle({ fill: '#ff0000', fontSize: '48px' });
                this.matter.world.pause();
                window.gameStarted = false; // Stop further interaction
                window.isGameOver = true;
            }
        },
        callbackScope: this,
        loop: true
    });

    // Ground setup
    createGround(this);

    // Crane Line
    craneLine = this.add.graphics();

    // Crane hook
    craneHook = this.add.image(this.cameras.main.width / 2, 100, 'crane');
    craneHook.setDepth(10);
    craneHook.setVisible(false);

    // Initial block will be spawned when START button is clicked
}

function createGround(scene) {
    if (scene.groundObj) scene.groundObj.destroy();
    scene.groundObj = scene.add.rectangle(scene.cameras.main.width / 2, scene.cameras.main.height - 25, scene.cameras.main.width, 50, 0x553311);
    scene.matter.add.gameObject(scene.groundObj, { isStatic: true });
}

function spawnNewBlock(scene) {
    if (currentBlock) return;

    currentBlock = scene.matter.add.sprite(craneHook.x, craneHook.y + 60, 'block');
    let scaleF = 80 / currentBlock.width;
    currentBlock.setScale(scaleF);

    currentBlock.isDropped = false;
    currentBlock.setIgnoreGravity(true);
    currentBlock.setDepth(5);
    currentBlock.setFriction(0.9);
    currentBlock.setDensity(0.05); // Give blocks some weight for stability
}

function update(time, delta) {
    // 1. Determine Target X from Hand Tracking
    let targetX = (craneHook.baseX !== undefined) ? craneHook.baseX : craneHook.x;
    if (handState.isVisible) {
        targetX = (1 - handState.x) * this.sys.game.config.width;
    }

    // 2. Smoothly move the "Base" position towards the Target
    if (craneHook.baseX === undefined) craneHook.baseX = craneHook.x;
    craneHook.baseX = Phaser.Math.Linear(craneHook.baseX, targetX, 0.3); // Smooth movement base

    // 3. Calculate Wind Physics (20s final rush)
    let windOffsetX = 0;
    let windAngle = 0;
    if (window.gameStarted && timeRemaining > 0) {
        if (timeRemaining <= 20) {
            // Intense wind - faster oscillation and wider sway
            windOffsetX = Math.sin(time / 400) * 85;
            windAngle = Math.sin(time / 400) * 0.18;

            if (this.windAlertText) {
                this.windAlertText.setText("⚠️ STORM INCOMING! ⚠️");
                this.windAlertText.setVisible(true);
                this.windAlertText.setScale(1 + Math.sin(time / 200) * 0.1); // Pulse size
                window.isStorming = true;

                // Pulsing red/yellow timer
                if (Math.floor(time / 250) % 2 === 0) {
                    timerText.setStyle({ fill: '#ff0000' });
                } else {
                    timerText.setStyle({ fill: '#ffff00' });
                }
            }
        } else {
            if (this.windAlertText) this.windAlertText.setVisible(false);
            if (timerText) timerText.setStyle({ fill: '#ffffff' });
            window.isStorming = false;
        }
    } else {
        window.isStorming = false;
    }

    // 4. Combine Base + Wind for Final Visual Position
    let finalHookX = craneHook.baseX + windOffsetX;
    let finalHookY = this.cameras.main.scrollY + 100;

    // Sync state with React UI
    window.craneHookState = { x: finalHookX, y: finalHookY };

    // Update Phaser Hook Sprite
    craneHook.setPosition(finalHookX, finalHookY);

    // Apply to Block attached to crane
    if (currentBlock && !currentBlock.isDropped) {
        currentBlock.setPosition(finalHookX, finalHookY + 65);
        currentBlock.setRotation(windAngle);
        currentBlock.setVelocity(0, 0);

        if (window.gameStarted) {
            let isVictory = handState.isVictory;
            if (isVictory && !lastVictoryState && handState.isVisible) {
                dropBlock(this);
            }
            lastVictoryState = isVictory;
        }
    }

    // Anchor ANY block that has landed close to the ground, to prevent the base from sliding when later blocks hit it
    for (let i = 0; i < placedBlocks.length; i++) {
        let b = placedBlocks[i];
        if (b && !b.isStatic()) {
            if (b.y > this.cameras.main.height - 150 && Math.abs(b.body.velocity.y) < 0.2 && Math.abs(b.body.velocity.x) < 0.2) {
                b.setStatic(true);
                b.setAngle(0);
                b.setVelocity(0, 0);
                b.setAngularVelocity(0);
            }
        }
    }
}

function dropBlock(scene) {
    if (!currentBlock) return;
    let droppedBlock = currentBlock;
    droppedBlock.isDropped = true;
    droppedBlock.setIgnoreGravity(false);
    droppedBlock.setBounce(0.1);

    placedBlocks.push(droppedBlock);
    currentBlock = null;

    scene.time.delayedCall(1200, () => {
        checkScoreForBlock(droppedBlock, scene);
        spawnNewBlock(scene);
    }, [], scene);
}

function checkScoreForBlock(block, scene) {
    if (!block || block.scored) return;

    // If it fell way off screen down
    if (block.y > scene.cameras.main.scrollY + scene.cameras.main.height + 100) {
        block.scored = true;
        return;
    }

    let blockBelow = null;
    let minDiffY = 150;
    let diffXBelow = 1000;

    // Find the block genuinely below it out of all placed blocks
    for (let i = 0; i < placedBlocks.length; i++) {
        let other = placedBlocks[i];
        if (other === block) continue;

        let diffX = Math.abs(block.x - other.x);
        let diffY = other.y - block.y;

        // Check if other is physically below and horizontally overlapping
        if (diffX < 50 && diffY > 50 && diffY < minDiffY) {
            blockBelow = other;
            minDiffY = diffY;
            diffXBelow = diffX;
        }
    }

    let properAlignmentForScore = false;

    if (blockBelow) {
        // "make sure the if the blocks are alligned or not aligned by a little bit"
        // "still the lower block in the screen should not move and stand as a piller"
        if (diffXBelow < 12) { // 85% alignment threshold (12px offset from 80px block)
            blockBelow.setStatic(true);
            blockBelow.setAngle(0); // straighten the lower block slightly if it was tipping
            blockBelow.setVelocity(0, 0);
            blockBelow.setAngularVelocity(0);

            // Only if aligned with a block below do we score
            properAlignmentForScore = true;
        }
    } else {
        // First block on ground - no point, but make it static for stability
        if (block.y > scene.cameras.main.height - 150) {
            block.setStatic(true);
            block.setAngle(0);
            block.setVelocity(0, 0);
        }
    }

    if (properAlignmentForScore && blockBelow) {
        window.score++;
        if (scoreText) scoreText.setText("SCORE: " + window.score);
        showFloatingScore(block.x, block.y - 50, scene);

        // Infinite tower camera pan: trigger on every 4 aligned blocks
        if (window.score % 4 === 0) {
            let targetScrollY = scene.cameras.main.scrollY - 320; // 80px per block * 4
            scene.tweens.add({
                targets: scene.cameras.main,
                scrollY: targetScrollY,
                duration: 1200,
                ease: 'Sine.easeInOut'
            });

            // Background parallax: move slightly downwards every 4 blocks
            scene.tweens.add({
                targets: [scene.bg1, scene.bg2],
                y: '+= 160', // 40px * 4 moving downwards visually 
                duration: 1200,
                ease: 'Sine.easeInOut'
            });
        }


        // Stabilize perfectly aligned blocks to reduce tower movement
        // Only set X to align geometrically perfectly without clipping their Y !
        if (diffXBelow < 15) {
            block.setX(blockBelow.x);
        }
        block.setAngle(0);
        block.setVelocity(0, 0);
        block.setAngularVelocity(0);

        // Increase mass and friction so they act as a solid base
        block.setDensity(0.2); // normal blocks spawn with 0.05
        block.setFriction(0.9);
        block.setBounce(0);
    }
    block.scored = true;
}

function showFloatingScore(x, y, scene) {
    let floatText = scene.add.text(x, y, "+1", {
        fontFamily: '"Impact", "Arial Black", sans-serif',
        fontSize: '48px',
        fill: '#00ff00',
        stroke: '#ffffff',
        strokeThickness: 5,
        shadow: { offsetX: 3, offsetY: 3, color: 'rgba(0,0,0,0.5)', blur: 4, fill: true, stroke: true }
    }).setOrigin(0.5).setDepth(30);

    scene.tweens.add({
        targets: floatText,
        y: y - 120,
        alpha: 0,
        scaleX: 1.5,
        scaleY: 1.5,
        duration: 1200,
        ease: 'Cubic.easeOut',
        onComplete: () => { floatText.destroy(); }
    });
}

// Anti-gravity function removed

window.addEventListener('resize', () => {
    game.scale.resize(window.innerWidth, window.innerHeight);
    if (window.game && window.game.scene.scenes[0]) {
        let sc = window.game.scene.scenes[0];
        if (sc.groundObj) {
            createGround(sc);
        }
        if (sc.scoreContainer) {
            sc.scoreContainer.setPosition(sc.cameras.main.width / 2, 20);
        }
        if (sc.windAlertText) {
            sc.windAlertText.setPosition(sc.cameras.main.width / 2, 80);
        }
        if (sc.bg1 && sc.bg2) {
            let scaleX1 = sc.cameras.main.width / sc.bg1.width;
            let scaleY1 = sc.cameras.main.height / sc.bg1.height;
            sc.bg1.setScale(Math.max(scaleX1, scaleY1));

            let scaleX2 = sc.cameras.main.width / sc.bg2.width;
            let scaleY2 = sc.cameras.main.height / sc.bg2.height;
            sc.bg2.setScale(Math.max(scaleX2, scaleY2));

            if (sc.bgStage === 0) {
                sc.bg1.setPosition(sc.cameras.main.width / 2, sc.cameras.main.height / 2);
                sc.bg2.setPosition(sc.cameras.main.width / 2, -sc.cameras.main.height / 2);
            } else if (sc.bgStage === 1) {
                sc.bg1.setPosition(sc.cameras.main.width / 2, sc.cameras.main.height);
                sc.bg2.setPosition(sc.cameras.main.width / 2, 0);
            } else if (sc.bgStage === 2) {
                sc.bg1.setPosition(sc.cameras.main.width / 2, sc.cameras.main.height * 1.5);
                sc.bg2.setPosition(sc.cameras.main.width / 2, sc.cameras.main.height / 2);
            }
        }
    }
});
