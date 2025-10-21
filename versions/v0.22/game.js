// ============================================================
// シンプル版フェーズシフトアクション v0.22
// コア: 2つの次元を切り替えて進む横スクロールアクション
// ============================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// ============================================================
// 定数
// ============================================================
const GRAVITY = 0.5;
const JUMP_STRENGTH = -12;
const MOVE_SPEED = 5;
const PHASE_MAX_ENERGY = 3; // シンプルに3つ
const PHASE_COOLDOWN = 30; // 0.5秒
const INVINCIBLE_FRAMES = 90;
const ENERGY_REGEN_RATE = 180; // 3秒で1回復

// ============================================================
// ステージ定義（3ステージに削減）
// ============================================================
const stages = [
    {
        id: 1,
        name: 'Aurora Steppe',
        width: 3200,
        goalX: 3000,
        timeLimit: 120,
        bgGradient: {
            solid: ['#7cd4ff', '#d8fbff'],
            ether: ['#102b63', '#2b56a9']
        }
    },
    {
        id: 2,
        name: 'Crystal Expanse',
        width: 4000,
        goalX: 3800,
        timeLimit: 150,
        bgGradient: {
            solid: ['#3d1d5a', '#8143b0'],
            ether: ['#0e1d3d', '#334a80']
        }
    },
    {
        id: 3,
        name: 'Volcanic Rift',
        width: 5000,
        goalX: 4800,
        timeLimit: 180,
        bgGradient: {
            solid: ['#2f0909', '#641b1b'],
            ether: ['#25052f', '#551063']
        }
    }
];

// ============================================================
// ゲーム状態
// ============================================================
let gameState = 'ready'; // ready, playing, gameover, stageclear, allclear
let currentStageIndex = 0;
let currentStage = stages[0];

let player = {
    x: 100,
    y: 0,
    vx: 0,
    vy: 0,
    width: 32,
    height: 32,
    phase: 'SOLID', // SOLID or ETHER
    phaseEnergy: 3,
    phaseEnergyCooldown: 0,
    phaseRegenTimer: 0,
    onGround: false,
    invincible: 0,
    lives: 3,
    score: 0
};

let camera = { x: 0, y: 0 };
let keys = {};
let platforms = { SOLID: [], ETHER: [] };
let enemies = [];
let orbs = [];
let frameCount = 0;
let stageStartTime = 0;
let elapsedTime = 0;

// ============================================================
// 初期化
// ============================================================
function init() {
    loadStage(0);
    gameState = 'ready';

    document.addEventListener('keydown', (e) => {
        keys[e.key] = true;

        if (gameState === 'ready' && e.key === ' ') {
            gameState = 'playing';
            stageStartTime = Date.now();
        }
        if (gameState === 'gameover' && e.key === 'r') {
            restartStage();
        }
        if (gameState === 'stageclear' && e.key === 'n') {
            nextStage();
        }
        if (gameState === 'allclear' && e.key === 'r') {
            restartGame();
        }
    });

    document.addEventListener('keyup', (e) => {
        keys[e.key] = false;
    });

    gameLoop();
}

function loadStage(index) {
    currentStageIndex = index;
    currentStage = stages[index];

    // プレイヤーリセット（スコアとライフは維持）
    player.x = 100;
    player.y = 100;
    player.vx = 0;
    player.vy = 0;
    player.phase = 'SOLID';
    player.phaseEnergy = 3;
    player.onGround = false;

    // カメラリセット
    camera.x = 0;

    // フレームカウント
    frameCount = 0;
    elapsedTime = 0;

    // プラットフォーム生成
    generatePlatforms();

    // 敵・オーブ生成
    generateEnemies();
    generateOrbs();
}

function generatePlatforms() {
    platforms.SOLID = [];
    platforms.ETHER = [];

    const stageWidth = currentStage.width;
    const groundY = 550;

    // 地面（両フェーズ共通）
    platforms.SOLID.push({ x: 0, y: groundY, width: stageWidth, height: 50 });
    platforms.ETHER.push({ x: 0, y: groundY, width: stageWidth, height: 50 });

    // SOLID専用足場（低めの段差）
    for (let x = 400; x < stageWidth - 200; x += 500) {
        platforms.SOLID.push({
            x: x,
            y: 450 - Math.random() * 100,
            width: 150,
            height: 20
        });
    }

    // ETHER専用足場（高めの浮遊足場）
    for (let x = 600; x < stageWidth - 200; x += 450) {
        platforms.ETHER.push({
            x: x,
            y: 300 - Math.random() * 150,
            width: 120,
            height: 20
        });
    }
}

function generateEnemies() {
    enemies = [];
    const stageWidth = currentStage.width;

    for (let i = 0; i < 8; i++) {
        const phase = Math.random() < 0.5 ? 'SOLID' : 'ETHER';
        enemies.push({
            x: 600 + i * (stageWidth - 1000) / 8,
            y: 400,
            vx: 2,
            vy: 0,
            width: 28,
            height: 28,
            phase: phase,
            active: true
        });
    }
}

function generateOrbs() {
    orbs = [];
    const stageWidth = currentStage.width;

    for (let i = 0; i < 15; i++) {
        const phase = Math.random() < 0.5 ? 'SOLID' : 'ETHER';
        orbs.push({
            x: 300 + i * (stageWidth - 600) / 15,
            y: 200 + Math.random() * 200,
            phase: phase,
            active: true,
            radius: 12
        });
    }
}

// ============================================================
// ゲームループ
// ============================================================
function gameLoop() {
    update();
    render();
    requestAnimationFrame(gameLoop);
}

function update() {
    if (gameState !== 'playing') return;

    frameCount++;
    elapsedTime = Math.floor((Date.now() - stageStartTime) / 1000);

    // タイムオーバー判定
    if (elapsedTime >= currentStage.timeLimit) {
        gameOver();
        return;
    }

    updatePlayer();
    updateEnemies();
    updateCamera();
    checkCollisions();

    // エネルギー自動回復
    if (player.phaseEnergy < PHASE_MAX_ENERGY) {
        player.phaseRegenTimer++;
        if (player.phaseRegenTimer >= ENERGY_REGEN_RATE) {
            player.phaseEnergy = Math.min(PHASE_MAX_ENERGY, player.phaseEnergy + 1);
            player.phaseRegenTimer = 0;
        }
    }

    // ゴール判定
    if (player.x >= currentStage.goalX) {
        stageClear();
    }
}

function updatePlayer() {
    // 移動
    if (keys['ArrowLeft']) player.vx = -MOVE_SPEED;
    else if (keys['ArrowRight']) player.vx = MOVE_SPEED;
    else player.vx *= 0.8;

    // ジャンプ
    if (keys[' '] && player.onGround) {
        player.vy = JUMP_STRENGTH;
        player.onGround = false;
    }

    // フェーズシフト
    if (player.phaseEnergyCooldown > 0) {
        player.phaseEnergyCooldown--;
    }

    if (keys['Shift'] && player.phaseEnergyCooldown === 0 && player.phaseEnergy > 0) {
        player.phase = player.phase === 'SOLID' ? 'ETHER' : 'SOLID';
        player.phaseEnergy--;
        player.phaseEnergyCooldown = PHASE_COOLDOWN;
        player.phaseRegenTimer = 0; // リセット
    }

    // 重力
    player.vy += GRAVITY;

    // 位置更新
    player.x += player.vx;
    player.y += player.vy;

    // 画面端制限
    if (player.x < 0) player.x = 0;
    if (player.x > currentStage.width - player.width) {
        player.x = currentStage.width - player.width;
    }

    // 落下死判定
    if (player.y > 650) {
        takeDamage();
    }

    // プラットフォーム衝突
    player.onGround = false;
    const activePlatforms = platforms[player.phase];

    for (let platform of activePlatforms) {
        if (player.x + player.width > platform.x &&
            player.x < platform.x + platform.width &&
            player.y + player.height > platform.y &&
            player.y + player.height < platform.y + 20 &&
            player.vy >= 0) {
            player.y = platform.y - player.height;
            player.vy = 0;
            player.onGround = true;
        }
    }

    // 無敵時間
    if (player.invincible > 0) player.invincible--;
}

function updateEnemies() {
    for (let enemy of enemies) {
        if (!enemy.active) continue;

        enemy.vy += GRAVITY;
        enemy.x += enemy.vx;
        enemy.y += enemy.vy;

        // プラットフォーム衝突
        const activePlatforms = platforms[enemy.phase];
        for (let platform of activePlatforms) {
            if (enemy.x + enemy.width > platform.x &&
                enemy.x < platform.x + platform.width &&
                enemy.y + enemy.height > platform.y &&
                enemy.y + enemy.height < platform.y + 20 &&
                enemy.vy >= 0) {
                enemy.y = platform.y - enemy.height;
                enemy.vy = 0;
            }
        }

        // 画面端で反転
        if (enemy.x < 0 || enemy.x > currentStage.width - enemy.width) {
            enemy.vx *= -1;
        }
    }
}

function updateCamera() {
    camera.x = player.x - 300;
    if (camera.x < 0) camera.x = 0;
    if (camera.x > currentStage.width - 800) {
        camera.x = currentStage.width - 800;
    }
}

function checkCollisions() {
    // オーブ取得
    for (let orb of orbs) {
        if (!orb.active || orb.phase !== player.phase) continue;

        const dx = player.x + player.width / 2 - orb.x;
        const dy = player.y + player.height / 2 - orb.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < player.width / 2 + orb.radius) {
            orb.active = false;
            player.phaseEnergy = Math.min(PHASE_MAX_ENERGY, player.phaseEnergy + 1);
            player.score += 50;
        }
    }

    // 敵衝突
    if (player.invincible > 0) return;

    for (let enemy of enemies) {
        if (!enemy.active || enemy.phase !== player.phase) continue;

        if (player.x + player.width > enemy.x &&
            player.x < enemy.x + enemy.width &&
            player.y + player.height > enemy.y &&
            player.y < enemy.y + enemy.height) {

            // 上から踏んだ
            if (player.vy > 0 && player.y + player.height - 10 < enemy.y + enemy.height / 2) {
                enemy.active = false;
                player.vy = -8;
                player.score += 100;
            } else {
                takeDamage();
            }
        }
    }
}

function takeDamage() {
    if (player.invincible > 0) return;

    player.lives--;
    player.invincible = INVINCIBLE_FRAMES;
    player.x = 100;
    player.y = 100;
    player.vx = 0;
    player.vy = 0;

    if (player.lives <= 0) {
        gameOver();
    }
}

function stageClear() {
    gameState = 'stageclear';

    // タイムボーナス
    const remainingTime = currentStage.timeLimit - elapsedTime;
    const timeBonus = remainingTime * 10;
    player.score += timeBonus;
}

function nextStage() {
    if (currentStageIndex < stages.length - 1) {
        loadStage(currentStageIndex + 1);
        gameState = 'ready';
        stageStartTime = Date.now();
    } else {
        gameState = 'allclear';
    }
}

function gameOver() {
    gameState = 'gameover';
}

function restartStage() {
    player.score = 0;
    player.lives = 3;
    loadStage(0);
    gameState = 'ready';
}

function restartGame() {
    player.score = 0;
    player.lives = 3;
    loadStage(0);
    gameState = 'ready';
}

// ============================================================
// 描画
// ============================================================
function render() {
    // 背景
    const gradient = ctx.createLinearGradient(0, 0, 0, 600);
    const colors = currentStage.bgGradient[player.phase.toLowerCase()];
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(1, colors[1]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 800, 600);

    ctx.save();
    ctx.translate(-camera.x, 0);

    // プラットフォーム描画
    drawPlatforms();

    // オーブ描画
    drawOrbs();

    // 敵描画
    drawEnemies();

    // プレイヤー描画
    drawPlayer();

    // ゴール描画
    drawGoal();

    ctx.restore();

    // UI描画
    drawUI();

    // オーバーレイ
    if (gameState === 'ready') drawReadyScreen();
    if (gameState === 'gameover') drawGameOverScreen();
    if (gameState === 'stageclear') drawStageClearScreen();
    if (gameState === 'allclear') drawAllClearScreen();
}

function drawPlatforms() {
    const activePlatforms = platforms[player.phase];
    const ghostPlatforms = platforms[player.phase === 'SOLID' ? 'ETHER' : 'SOLID'];

    // ゴースト（非アクティブフェーズ）
    ctx.fillStyle = 'rgba(150, 150, 150, 0.15)';
    for (let p of ghostPlatforms) {
        ctx.fillRect(p.x, p.y, p.width, p.height);
    }

    // アクティブ
    ctx.fillStyle = player.phase === 'SOLID' ? '#6ebf72' : '#4c67dc';
    ctx.strokeStyle = player.phase === 'SOLID' ? '#4a8a4a' : '#263aa6';
    ctx.lineWidth = 3;

    for (let p of activePlatforms) {
        ctx.fillRect(p.x, p.y, p.width, p.height);
        ctx.strokeRect(p.x, p.y, p.width, p.height);
    }
}

function drawOrbs() {
    for (let orb of orbs) {
        if (!orb.active) continue;

        const isActive = orb.phase === player.phase;
        ctx.fillStyle = isActive
            ? (orb.phase === 'SOLID' ? '#ffe066' : '#95f8ff')
            : 'rgba(200, 200, 200, 0.2)';

        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
        ctx.fill();

        if (isActive) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    }
}

function drawEnemies() {
    for (let enemy of enemies) {
        if (!enemy.active) continue;

        const isActive = enemy.phase === player.phase;
        ctx.fillStyle = isActive
            ? (enemy.phase === 'SOLID' ? '#9370db' : '#ff69b4')
            : 'rgba(150, 150, 150, 0.15)';

        ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height);
    }
}

function drawPlayer() {
    if (player.invincible > 0 && Math.floor(frameCount / 5) % 2 === 0) {
        return; // 点滅
    }

    ctx.fillStyle = player.phase === 'SOLID' ? '#ff6347' : '#00ced1';
    ctx.fillRect(player.x, player.y, player.width, player.height);

    // 枠線
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(player.x, player.y, player.width, player.height);
}

function drawGoal() {
    const goalX = currentStage.goalX;
    ctx.fillStyle = '#ffdf00';
    ctx.fillRect(goalX, 400, 40, 150);

    ctx.fillStyle = '#000';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('GOAL', goalX + 5, 390);
}

function drawUI() {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px sans-serif';

    // スコア・ライフ
    ctx.fillText(`Score: ${player.score}`, 650, 30);
    ctx.fillText(`Lives: ${player.lives}`, 650, 55);

    // ステージ・タイマー
    ctx.fillText(`Stage ${currentStage.id}: ${currentStage.name}`, 20, 30);
    const remaining = currentStage.timeLimit - elapsedTime;
    ctx.fillText(`Time: ${Math.max(0, remaining)}s`, 20, 55);

    // フェーズ表示
    ctx.fillStyle = player.phase === 'SOLID' ? '#ff6347' : '#00ced1';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`Phase: ${player.phase}`, 20, 85);

    // エネルギー表示
    ctx.fillStyle = '#fff';
    ctx.fillText('Energy:', 20, 110);
    for (let i = 0; i < PHASE_MAX_ENERGY; i++) {
        ctx.fillStyle = i < player.phaseEnergy ? '#4caf50' : '#333';
        ctx.fillRect(95 + i * 25, 95, 20, 20);
    }
}

function drawReadyScreen() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, 800, 600);

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`STAGE ${currentStage.id}`, 400, 250);
    ctx.fillText(currentStage.name, 400, 310);

    ctx.font = '24px sans-serif';
    ctx.fillText('Press SPACE to start', 400, 400);

    ctx.textAlign = 'left';
}

function drawGameOverScreen() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(0, 0, 800, 600);

    ctx.fillStyle = '#f44336';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', 400, 280);

    ctx.fillStyle = '#fff';
    ctx.font = '28px sans-serif';
    ctx.fillText(`Final Score: ${player.score}`, 400, 340);
    ctx.fillText('Press R to restart', 400, 400);

    ctx.textAlign = 'left';
}

function drawStageClearScreen() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, 800, 600);

    ctx.fillStyle = '#4caf50';
    ctx.font = 'bold 56px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STAGE CLEAR!', 400, 250);

    ctx.fillStyle = '#fff';
    ctx.font = '28px sans-serif';
    const remaining = currentStage.timeLimit - elapsedTime;
    ctx.fillText(`Clear Time: ${elapsedTime}s`, 400, 310);
    ctx.fillText(`Time Bonus: ${remaining * 10}`, 400, 350);
    ctx.fillText(`Total Score: ${player.score}`, 400, 390);

    if (currentStageIndex < stages.length - 1) {
        ctx.fillText('Press N for next stage', 400, 460);
    }

    ctx.textAlign = 'left';
}

function drawAllClearScreen() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillRect(0, 0, 800, 600);

    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALL CLEAR!', 400, 240);

    ctx.fillStyle = '#fff';
    ctx.font = '32px sans-serif';
    ctx.fillText('Congratulations!', 400, 300);
    ctx.fillText(`Final Score: ${player.score}`, 400, 360);
    ctx.fillText('Press R to restart', 400, 440);

    ctx.textAlign = 'left';
}

// ============================================================
// 開始
// ============================================================
init();
