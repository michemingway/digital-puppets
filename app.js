document.addEventListener('DOMContentLoaded', () => {
    // --- RIFERIMENTI DOM ---
    const welcomeScreen = document.getElementById('welcome-screen');
    const startButton = document.getElementById('start-button');
    const appScreen = document.getElementById('app-screen');
    const canvasElement = document.getElementById('main-canvas');
    const canvasCtx = canvasElement.getContext('2d');
    const videoElement = document.getElementById('webcam-video');
    const guideCanvas = document.getElementById('guideCanvas');
    const guideCtx = guideCanvas.getContext('2d');

    // --- CONFIGURAZIONE DEL GIOCO ---
    const backgrounds = [
        { id: 'foresta', src: 'img/foresta.jpg' },
        { id: 'spazio', src: 'img/spazio.jpg' },
        { id: 'castello', src: 'img/castello.jpg' },
    ];
    const characters = [
        { id: 'none', src: 'puppets/none.png' },
        { id: 'puppet1', src: 'puppets/puppet1.png' },
        { id: 'puppet2', src: 'puppets/puppet2.png' },
        { id: 'puppet3', src: 'puppets/puppet3.png' },
        { id: 'puppet4', src: 'puppets/puppet4.png' },
        { id: 'puppet5', src: 'puppets/puppet5.png' },
    ];

    const loadedImages = {};
    const imagePromises = [...backgrounds, ...characters].map(item => {
        return new Promise((resolve) => {
            const img = new Image();
            img.src = item.src;
            img.onload = () => {
                loadedImages[item.id] = img;
                resolve();
            };
        });
    });

    // --- STATO DEL GIOCO ---
    let currentBackground = backgrounds[0].id;
    let leftHandCharacter = 'none';
    let rightHandCharacter = 'none';
    let handStates = { Left: { lastPos: null }, Right: { lastPos: null } };

    // --- SETUP INTERFACCIA ---
    function setupUI() {
        const bgSelector = document.getElementById('background-selector');
        backgrounds.forEach(bg => {
            const item = document.createElement('div');
            item.className = 'selector-item';
            item.style.backgroundImage = `url(${bg.src})`;
            item.dataset.id = bg.id;
            if (bg.id === currentBackground) item.classList.add('active');
            item.addEventListener('click', () => {
                currentBackground = bg.id;
                document.querySelector('#background-selector .active').classList.remove('active');
                item.classList.add('active');
            });
            bgSelector.appendChild(item);
        });

        const leftCharSelector = document.getElementById('left-character-selector');
        const rightCharSelector = document.getElementById('right-character-selector');
        characters.forEach(char => {
            leftCharSelector.appendChild(createCharacterSelector(char, 'left'));
            rightCharSelector.appendChild(createCharacterSelector(char, 'right'));
        });
    }

    function createCharacterSelector(char, side) {
        const item = document.createElement('div');
        item.className = 'selector-item';
        item.style.backgroundImage = `url(${char.src})`;
        item.dataset.id = char.id;

        if (char.id === (side === 'left' ? leftHandCharacter : rightHandCharacter)) {
            item.classList.add('active');
        }

        item.addEventListener('click', () => {
            const activeSelector = (side === 'left' ? '#left-character-selector' : '#right-character-selector') + ' .active';
            if (side === 'left') {
                leftHandCharacter = char.id;
            } else {
                rightHandCharacter = char.id;
            }
            document.querySelector(activeSelector).classList.remove('active');
            item.classList.add('active');
        });
        return item;
    }

    // --- LOGICA MEDIAPIPE E LOOP PRINCIPALE ---
    function onResults(results) {
        canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
        if (loadedImages[currentBackground]) {
            canvasCtx.drawImage(loadedImages[currentBackground], 0, 0, canvasElement.width, canvasElement.height);
        }
        drawGuide(results);

        if (results.multiHandLandmarks && results.multiHandedness) {
            for (let i = 0; i < results.multiHandLandmarks.length; i++) {
                const handType = results.multiHandedness[i].label;
                const landmarks = results.multiHandLandmarks[i];
                
                // =========================================================================
                // ========= QUI C'È LA CORREZIONE =========
                // A causa dell'effetto specchio della webcam, dobbiamo invertire la logica.
                // La mano "Right" di MediaPipe (la tua destra fisica) è a SINISTRA sullo schermo.
                // La mano "Left" di MediaPipe (la tua sinistra fisica) è a DESTRA sullo schermo.
                const characterId = (handType === 'Right') ? leftHandCharacter : rightHandCharacter;
                // =========================================================================

                if (characterId !== 'none') {
                    const position = {
                        x: (1 - landmarks[9].x) * canvasElement.width,
                        y: landmarks[9].y * canvasElement.height,
                    };
                    const p1 = landmarks[0];
                    const p2 = landmarks[9];
                    const rotation = Math.atan2(p2.y - p1.y, p1.x - p2.x);

                    let isShaking = false;
                    const SHAKE_THRESHOLD = 0.015;
                    if (handStates[handType].lastPos) {
                        const distance = Math.hypot(landmarks[0].x - handStates[handType].lastPos.x, landmarks[0].y - handStates[handType].lastPos.y);
                        if (distance > SHAKE_THRESHOLD) isShaking = true;
                    }
                    handStates[handType].lastPos = landmarks[0];
                    
                    drawCharacter(position, rotation, characterId, isShaking);
                }
            }
        }
    }

    function drawCharacter(pos, rot, id, shaking) {
        const puppetImg = loadedImages[id];
        if (!puppetImg) return;

        const puppetHeight = 250;
        const puppetWidth = puppetImg.width * (puppetHeight / puppetImg.height);
        
        const shakeX = shaking ? (Math.random() - 0.5) * 10 : 0;
        const shakeY = shaking ? (Math.random() - 0.5) * 10 : 0;

        canvasCtx.save();
        canvasCtx.translate(pos.x + shakeX, pos.y + shakeY);
        canvasCtx.rotate(rot + Math.PI / 2);
        canvasCtx.drawImage(puppetImg, -puppetWidth / 2, -puppetHeight / 1.5, puppetWidth, puppetHeight);
        canvasCtx.restore();
    }

    function drawGuide(results) {
        guideCtx.save();
        guideCtx.clearRect(0, 0, guideCanvas.width, guideCanvas.height);
        guideCtx.drawImage(results.image, 0, 0, guideCanvas.width, guideCanvas.height);
        if (results.multiHandLandmarks) {
            for (const landmarks of results.multiHandLandmarks) {
                drawConnectors(guideCtx, landmarks, HAND_CONNECTIONS, { color: '#00FF00', lineWidth: 2 });
            }
        }
        guideCtx.restore();
    }

    // --- INIZIALIZZAZIONE ---
    const hands = new Hands({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`});
    hands.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: 0.7, minTrackingConfidence: 0.7 });
    hands.onResults(onResults);

    const camera = new Camera(videoElement, {
        onFrame: async () => await hands.send({ image: videoElement }),
        width: 640, height: 360
    });
    
    startButton.addEventListener('click', () => {
        welcomeScreen.style.opacity = '0';
        setTimeout(() => {
            welcomeScreen.classList.add('hidden');
            appScreen.classList.remove('hidden');
            appScreen.style.opacity = '1';
            camera.start();
        }, 1000);
    });

    Promise.all(imagePromises).then(() => {
        console.log("Assets loaded, ready to start.");
        setupUI();
    });

    window.addEventListener('resize', () => {
        canvasElement.width = window.innerWidth;
        canvasElement.height = window.innerHeight;
    });
    canvasElement.width = window.innerWidth;
    canvasElement.height = window.innerHeight;
});