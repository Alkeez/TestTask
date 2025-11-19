'use strict';

class ArkanoidGame {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.overlay = document.getElementById('overlay');
        this.scoreEl = document.getElementById('score');
        this.levelEl = document.getElementById('level');
        this.livesEl = document.getElementById('lives');
        this.highScoreEl = document.getElementById('highscore');

        this.width = this.canvas.width;
        this.height = this.canvas.height;

        this.state = 'idle'; // статус игры (idle, running, paused, gameover)
        this.level = 1; // уровень
        this.score = 0; // счет
        this.lives = 3; //  жизни
        this.highScore = this.getStoredHighScore();

        this.paddle = { // платформа игрока
            width: 120, // ширина
            height: 18, // высота 
            speed: 8,
            x: (this.width - 120) / 2, // начальная позиция X
            y: this.height - 40 // начальная позиция Y
        };
        this.defaultPaddleWidth = this.paddle.width;

        this.bricks = [];
        this.config = {
            columns: 12,
            gap: 10,
            topOffset: 80,
            height: 28
        };

        this.baseRows = 4;
        this.maxLevels = 5;

        this.strengthColors = { // цвета блоков по их хп
            1: '#6be6c1',
            2: '#ffd166',
            3: '#ff6b6b',
            4: '#c77dff'
        };

        this.powerUpChance = 0.2;
        this.powerUpTypes = ['multi', 'wide', 'super'];
        this.powerUpColors = {
            multi: '#ff6b6b',
            wide: '#ffd166',
            super: '#70c1b3'
        };
        this.powerUps = [];

        this.effectDurations = {
            wide: 10000,
            super: 8000
        };
        this.effectTimers = {
            wide: 0,
            super: 0
        };

        this.keys = {
            ArrowLeft: false,
            ArrowRight: false
        };

        this.balls = [];

        this.lastTime = 0;
        this.animationFrame = null;

        this.bindEvents();
        this.resetBalls();
        this.createBricks();
        this.updateHUD();
        this.loop(0);
    }

    bindEvents() {
        window.addEventListener('keydown', (e) => {
            if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
                this.keys[e.code] = true;
            }
            if (e.code === 'Space' || e.code === 'Enter') {
                this.handleStart();
            }
        });

        window.addEventListener('keyup', (e) => {
            if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
                this.keys[e.code] = false;
            }
        });

        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const relativeX = e.clientX - rect.left;
            this.paddle.x = relativeX - this.paddle.width / 2;
            this.clampPaddle();
        });

        ['click', 'touchstart'].forEach((eventName) => {
            this.canvas.addEventListener(eventName, () => this.handleStart());
            this.overlay.addEventListener(eventName, () => this.handleStart());
        });
    }

    handleStart() {
        if (this.state === 'idle') {
            this.overlay.classList.add('hide');
            this.state = 'running';
            this.launchBalls(true);
            return;
        }

        if (this.state === 'paused') {
            this.overlay.classList.add('hide');
            this.state = 'running';
            this.launchBalls(true);
            return;
        }

        if (this.state === 'gameover') {
            this.overlay.classList.add('hide');
            this.restart();
        }
    }

    restart() {
        this.level = 1;
        this.score = 0;
        this.lives = 3;
        this.clearPowerUps();
        this.resetEffects();
        this.createBricks();
        this.resetBalls();
        this.updateHUD();
        this.state = 'running';
        this.launchBalls(true);
    }

    createBall(x = this.width / 2, y = this.height - 60) {
        return {
            x,
            y,
            radius: 8,
            speed: 6,
            dx: 0,
            dy: 0,
            super: this.effectTimers.super > 0
        };
    }

    resetBalls() {
        this.balls = [this.createBall()];
    }

    launchBalls(force = false) {
        this.balls.forEach((ball) => {
            if (!force && (ball.dx !== 0 || ball.dy !== 0)) {
                return;
            }
            const angle = (Math.random() * 60 - 30) * (Math.PI / 180);
            const baseSpeed = ball.speed + this.level * 0.2;
            ball.dx = Math.sin(angle) * baseSpeed;
            ball.dy = -Math.cos(angle) * baseSpeed;
        });
    }

    createBricks() {
        const { columns, gap, topOffset, height } = this.config;
        const rows = Math.min(this.baseRows + this.level - 1, 8);
        const brickWidth = (this.width - gap * (columns + 1)) / columns;
        this.bricks = [];

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < columns; col++) {
                this.bricks.push({
                    x: gap + col * (brickWidth + gap),
                    y: topOffset + row * (height + gap),
                    width: brickWidth,
                    height,
                    strength: Math.min(3, 1 + Math.floor(row / 2)),
                    alive: true
                });
            }
        }
    }

    updateHUD() {
        this.updateHighScore();
        this.scoreEl.textContent = this.score.toString();
        this.levelEl.textContent = this.level.toString();
        this.livesEl.textContent = this.lives.toString();
        this.highScoreEl.textContent = this.highScore.toString();
    }

    getStoredHighScore() {
        try {
            const saved = localStorage.getItem('arkanoidHighScore');
            return saved ? Number(saved) : 0;
        } catch (error) {
            return 0;
        }
    }

    updateHighScore() {
        if (this.score <= this.highScore) {
            return;
        }
        this.highScore = this.score;
        try {
            localStorage.setItem('arkanoidHighScore', this.highScore.toString());
        } catch (error) {
            // игнорируем проблемы c localStorage
        }
    }

    clampPaddle() {
        const min = 0;
        const max = this.width - this.paddle.width;
        if (this.paddle.x < min) this.paddle.x = min;
        if (this.paddle.x > max) this.paddle.x = max;
    }

    update(delta) {
        if (this.state !== 'running') {
            return;
        }

        if (this.keys.ArrowLeft) {
            this.paddle.x -= this.paddle.speed;
        }
        if (this.keys.ArrowRight) {
            this.paddle.x += this.paddle.speed;
        }
        this.clampPaddle();

        for (let i = this.balls.length - 1; i >= 0; i--) {
            const ball = this.balls[i];
            ball.x += ball.dx;
            ball.y += ball.dy;

            if (ball.x - ball.radius <= 0 || ball.x + ball.radius >= this.width) {
                ball.dx *= -1;
                ball.x = Math.max(ball.radius, Math.min(ball.x, this.width - ball.radius));
            }

            if (ball.y - ball.radius <= 0) {
                ball.dy *= -1;
                ball.y = ball.radius;
            }

            if (ball.y + ball.radius >= this.height) {
                this.balls.splice(i, 1);
                continue;
            }

            this.checkPaddleCollision(ball);
            this.checkBrickCollisions(ball);
        }

        if (this.balls.length === 0) {
            this.handleLifeLost();
        }

        this.updatePowerUps();
        this.updateEffects(delta);

        const aliveBricks = this.bricks.some((brick) => brick.alive);
        if (!aliveBricks) {
            this.advanceLevel();
        }
    }

    checkPaddleCollision(ball) {
        if (
            ball.y + ball.radius >= this.paddle.y &&
            ball.y - ball.radius <= this.paddle.y + this.paddle.height &&
            ball.x >= this.paddle.x &&
            ball.x <= this.paddle.x + this.paddle.width &&
            ball.dy > 0
        ) {
            const collidePoint = (ball.x - (this.paddle.x + this.paddle.width / 2)) / (this.paddle.width / 2);
            const angle = collidePoint * (Math.PI / 3);
            const speed = ball.speed + this.level * 0.2;
            ball.dx = Math.sin(angle) * speed;
            ball.dy = -Math.cos(angle) * speed;
            ball.y = this.paddle.y - ball.radius - 1;
        }
    }

    checkBrickCollisions(ball) {
        for (const brick of this.bricks) {
            if (!brick.alive) continue;
            if (
                ball.x + ball.radius > brick.x &&
                ball.x - ball.radius < brick.x + brick.width &&
                ball.y + ball.radius > brick.y &&
                ball.y - ball.radius < brick.y + brick.height
            ) {
                this.applyDamage(brick, ball);
                ball.dy *= -1;
                break;
            }
        }
    }

    applyDamage(brick, ball) {
        let destroyed = false;

        if (ball.super) {
            destroyed = brick.alive;
            brick.alive = false;
            if (destroyed) {
                this.score += 50;
            }
        } else {
            brick.strength -= 1;
            if (brick.strength <= 0) {
                brick.alive = false;
                destroyed = true;
                this.score += 50;
            } else {
                this.score += 15;
            }
        }

        this.updateHUD();

        if (destroyed) {
            this.trySpawnPowerUp(brick);
        }
    }

    trySpawnPowerUp(brick) {
        if (Math.random() > this.powerUpChance) {
            return;
        }
        const type = this.powerUpTypes[Math.floor(Math.random() * this.powerUpTypes.length)];
        this.powerUps.push({
            x: brick.x + brick.width / 2 - 16,
            y: brick.y,
            width: 32,
            height: 14,
            speed: 2.3,
            type
        });
    }

    updatePowerUps() {
        for (let i = this.powerUps.length - 1; i >= 0; i--) {
            const powerUp = this.powerUps[i];
            powerUp.y += powerUp.speed;

            if (powerUp.y > this.height) {
                this.powerUps.splice(i, 1);
                continue;
            }

            if (
                powerUp.y + powerUp.height >= this.paddle.y &&
                powerUp.y <= this.paddle.y + this.paddle.height &&
                powerUp.x + powerUp.width >= this.paddle.x &&
                powerUp.x <= this.paddle.x + this.paddle.width
            ) {
                this.applyPowerUp(powerUp.type);
                this.powerUps.splice(i, 1);
            }
        }
    }

    applyPowerUp(type) {
        if (type === 'multi') {
            this.spawnMultiBalls();
        } else if (type === 'wide') {
            this.activateWidePaddle();
        } else if (type === 'super') {
            this.activateSuperBall();
        }
    }

    spawnMultiBalls() {
        if (this.balls.length === 0) return;
        const newBalls = [];

        this.balls.forEach((ball) => {
            const baseAngle = Math.atan2(ball.dx, -ball.dy || ball.speed);
            const speed = Math.sqrt(ball.dx ** 2 + ball.dy ** 2) || ball.speed;
            const spreads = [-0.35, 0, 0.35];

            spreads.forEach((offset) => {
                const angle = baseAngle + offset;
                const clone = {
                    x: ball.x,
                    y: ball.y,
                    radius: ball.radius,
                    speed: ball.speed,
                    dx: Math.sin(angle) * speed,
                    dy: -Math.cos(angle) * speed,
                    super: ball.super
                };
                newBalls.push(clone);
            });
        });

        this.balls = newBalls;
    }

    activateWidePaddle() {
        this.paddle.width = this.defaultPaddleWidth * 1.5;
        this.effectTimers.wide = this.effectDurations.wide;
        this.clampPaddle();
    }

    activateSuperBall() {
        this.effectTimers.super = this.effectDurations.super;
        this.balls.forEach((ball) => {
            ball.super = true;
        });
    }

    updateEffects(delta) {
        if (!delta) return;
        const timers = Object.keys(this.effectTimers);
        timers.forEach((key) => {
            if (this.effectTimers[key] <= 0) {
                return;
            }
            this.effectTimers[key] -= delta;
            if (this.effectTimers[key] <= 0) {
                this.effectTimers[key] = 0;
                if (key === 'wide') {
                    this.paddle.width = this.defaultPaddleWidth;
                    this.clampPaddle();
                }
                if (key === 'super') {
                    this.balls.forEach((ball) => {
                        ball.super = false;
                    });
                }
            }
        });
    }

    resetEffects() {
        this.effectTimers.wide = 0;
        this.effectTimers.super = 0;
        this.paddle.width = this.defaultPaddleWidth;
    }

    clearPowerUps() {
        this.powerUps.length = 0;
    }

    handleLifeLost() {
        this.lives -= 1;
        this.updateHUD();
        if (this.lives <= 0) {
            this.endGame(false);
            return;
        }
        this.state = 'paused';
        this.resetBalls();
        this.clearPowerUps();
        this.overlayMessage('Мяч потерян', 'Нажмите, чтобы продолжить');
    }

    advanceLevel() {
        this.level += 1;
        if (this.level > this.maxLevels) {
            this.endGame(true);
            return;
        }

        this.score += 250;
        this.clearPowerUps();
        this.resetEffects();
        this.createBricks();
        this.resetBalls();
        this.updateHUD();
        this.overlayMessage(`Уровень ${this.level}`, 'Нажмите, чтобы начать');
        this.state = 'paused';
    }

    endGame(victory) {
        this.state = 'gameover';
        const title = victory ? 'Победа!' : 'Игра окончена';
        const hint = victory ? 'Вы прошли все уровни' : 'Попробуйте ещё раз';
        this.overlayMessage(title, `${hint}. Enter или клик для рестарта.`);
    }

    overlayMessage(title, hint) {
        this.overlay.querySelector('.overlay-title').textContent = title;
        this.overlay.querySelector('.overlay-hint').textContent = hint;
        this.overlay.querySelector('.overlay-details').textContent = 'Управление: мышь или стрелки. Удерживайте мяч в игре. Собирайте бонусы!';
        this.overlay.classList.remove('hide');
    }

    drawBackground() {
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
        gradient.addColorStop(0, '#05060c');
        gradient.addColorStop(1, '#11132b');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
    }

    drawPaddle() {
        const { x, y, width, height } = this.paddle;
        const radius = 10;
        this.ctx.fillStyle = '#5df3ff';
        this.ctx.beginPath();
        this.ctx.moveTo(x + radius, y);
        this.ctx.lineTo(x + width - radius, y);
        this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        this.ctx.lineTo(x + width, y + height - radius);
        this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        this.ctx.lineTo(x + radius, y + height);
        this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        this.ctx.lineTo(x, y + radius);
        this.ctx.quadraticCurveTo(x, y, x + radius, y);
        this.ctx.closePath();
        this.ctx.fill();
    }

    drawBalls() {
        this.balls.forEach((ball) => {
            const { x, y, radius, super: isSuper } = ball;
            const gradient = this.ctx.createRadialGradient(x - radius / 2, y - radius / 2, radius / 4, x, y, radius);
            if (isSuper) {
                gradient.addColorStop(0, '#fffdee');
                gradient.addColorStop(1, '#ffe066');
            } else {
                gradient.addColorStop(0, '#fff');
                gradient.addColorStop(1, '#ff8cf0');
            }
            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.arc(x, y, radius, 0, Math.PI * 2);
            this.ctx.fill();
        });
    }

    drawPowerUps() {
        this.powerUps.forEach((powerUp) => {
            this.ctx.fillStyle = this.powerUpColors[powerUp.type] || '#ffffff';
            this.ctx.fillRect(powerUp.x, powerUp.y, powerUp.width, powerUp.height);
            this.ctx.fillStyle = '#111';
            this.ctx.font = 'bold 12px "Segoe UI", Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            const label = powerUp.type === 'multi' ? '3x' : powerUp.type === 'wide' ? 'W' : 'S';
            this.ctx.fillText(label, powerUp.x + powerUp.width / 2, powerUp.y + powerUp.height / 2);
        });
    }

    drawBricks() {
        this.bricks.forEach((brick) => {
            if (!brick.alive) return;
            this.ctx.fillStyle = this.getBrickColor(brick.strength);
            this.ctx.globalAlpha = 0.8;
            this.ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
            this.ctx.globalAlpha = 1;
            this.ctx.strokeStyle = 'rgba(255,255,255,0.25)';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(brick.x, brick.y, brick.width, brick.height);
        });
    }

    getBrickColor(strength) {
        return this.strengthColors[strength] || '#ffffff';
    }

    draw() {
        this.drawBackground();
        this.drawBricks();
        this.drawPaddle();
        this.drawPowerUps();
        this.drawBalls();
    }

    loop(timestamp) {
        const delta = timestamp - this.lastTime;
        this.lastTime = timestamp;

        this.update(delta);
        this.draw();

        this.animationFrame = requestAnimationFrame((time) => this.loop(time));
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new ArkanoidGame('arkanoid');
});