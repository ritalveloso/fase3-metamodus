import {
    FaceDetector,
    FilesetResolver
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs";

// =================================
// CONFIGURAÇÕES
// =================================

const FACE_FAR = 0.10;
const FACE_NEAR = 0.30;

const SMOOTHING = 0.07;
const COMPLETION_DELAY = 250;

// Zona neutra no centro do ecrã
const CENTER_MARGIN = 0.08;

// Páginas de destino
const CONTINUE_PAGE = "camisola.html";
const NEW_PAGE = "camisola.html";

// =================================
// ELEMENTOS HTML
// =================================

const continueCard = document.getElementById("continue-card");
const newCard = document.getElementById("new-card");

const continueBorder = document.getElementById("continue-progress");
const newBorder = document.getElementById("new-progress");

// =================================
// VARIÁVEIS
// =================================

let video;
let faceDetector;

let continueProgress = 0;
let newProgress = 0;

let continueTarget = 0;
let newTarget = 0;

let lastVideoTime = -1;

let selectedOption = null;
let fullSince = -1;
let completed = false;

// =================================
// INICIALIZAR CÂMARA
// =================================

async function init() {

    try {

        const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm"
        );

        faceDetector = await FaceDetector.createFromOptions(
            vision,
            {
                baseOptions: {
                    modelAssetPath:
                        "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",

                    delegate: "CPU"
                },

                runningMode: "VIDEO",
                minDetectionConfidence: 0.5
            }
        );

        video = document.createElement("video");

        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;

        const stream = await navigator.mediaDevices.getUserMedia({

            audio: false,

            video: {
                width: { ideal: 640 },
                height: { ideal: 480 },
                facingMode: "user"
            }

        });

        video.srcObject = stream;

        await video.play();

        console.log("Câmara pronta!");

        requestAnimationFrame(animate);

    } catch (error) {

        console.error("Erro ao iniciar a câmara:", error);

    }
}

// =================================
// DETETAR POSIÇÃO E PROXIMIDADE
// =================================

function calculateProximity() {

    if (!faceDetector || video.readyState < 2) {
        continueTarget = 0;
        newTarget = 0;
        return;
    }

    if (video.currentTime === lastVideoTime) {
        return;
    }

    lastVideoTime = video.currentTime;

    const results = faceDetector.detectForVideo(
        video,
        performance.now()
    );

    const faces = results.detections || [];

    continueTarget = 0;
    newTarget = 0;

    if (faces.length === 0) {
        return;
    }

    // Identificar o maior rosto

    let largestFace = faces[0];

    for (const face of faces) {

        if (
            face.boundingBox.width >
            largestFace.boundingBox.width
        ) {
            largestFace = face;
        }
    }

    const box = largestFace.boundingBox;

    // Calcular proximidade

    const faceRatio = box.width / video.videoWidth;

    let proximity =
        (faceRatio - FACE_FAR) /
        (FACE_NEAR - FACE_FAR);

    proximity = Math.max(
        0,
        Math.min(1, proximity)
    );

    // Calcular posição horizontal do rosto

    const faceCenterX =
        box.originX + box.width / 2;

    // Inverter a posição para simular um espelho

    const normalizedX =
        1 - faceCenterX / video.videoWidth;

    // LADO ESQUERDO

    if (normalizedX < 0.5 - CENTER_MARGIN) {

        continueTarget = proximity;
        newTarget = 0;

    }

    // LADO DIREITO

    else if (normalizedX > 0.5 + CENTER_MARGIN) {

        newTarget = proximity;
        continueTarget = 0;

    }

    // ZONA NEUTRA

    else {

        continueTarget = 0;
        newTarget = 0;

    }
}

// =================================
// ATUALIZAR CONTORNOS
// =================================

function updateBorders() {

    continueBorder.style.strokeDashoffset =
        100 * (1 - continueProgress);

    newBorder.style.strokeDashoffset =
        100 * (1 - newProgress);
}

// =================================
// VERIFICAR SELEÇÃO
// =================================

function checkCompletion() {

    if (completed) return;

    let currentOption = null;

    if (
        continueProgress >= 0.99 &&
        continueTarget >= 0.99
    ) {

        currentOption = "continue";

    } else if (
        newProgress >= 0.99 &&
        newTarget >= 0.99
    ) {

        currentOption = "new";

    }

    if (currentOption === null) {

        selectedOption = null;
        fullSince = -1;

        return;
    }

    if (selectedOption !== currentOption) {

        selectedOption = currentOption;
        fullSince = performance.now();

    }

    if (
        performance.now() - fullSince >= COMPLETION_DELAY
    ) {

        selectOption(currentOption);

    }
}

// =================================
// SELECIONAR OPÇÃO
// =================================

function selectOption(option) {

    if (completed) return;

    completed = true;

    let destination;

    if (option === "continue") {

        continueProgress = 1;
        continueCard.classList.add("selected");

        destination = CONTINUE_PAGE;

    } else {

        newProgress = 1;
        newCard.classList.add("selected");

        destination = NEW_PAGE;

    }

    updateBorders();

    // Guardar a opção escolhida

    sessionStorage.setItem("creationMode", option);

    // Parar a câmara

    if (video && video.srcObject) {

        video.srcObject.getTracks().forEach(track => {
            track.stop();
        });

    }

    // Mudar de página

    setTimeout(() => {

        window.location.href = destination;

    }, 150);
}

// =================================
// ANIMAÇÃO
// =================================

function animate() {

    if (completed) return;

    calculateProximity();

    continueProgress +=
        (continueTarget - continueProgress) * SMOOTHING;

    newProgress +=
        (newTarget - newProgress) * SMOOTHING;

    updateBorders();

    checkCompletion();

    requestAnimationFrame(animate);
}

// =================================
// CLIQUES PARA TESTAR
// =================================

continueCard.addEventListener("click", () => {

    selectOption("continue");

});

newCard.addEventListener("click", () => {

    selectOption("new");

});

// =================================
// COMEÇAR
// =================================

init();