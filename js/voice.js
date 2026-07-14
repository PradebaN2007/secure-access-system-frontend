const VOICE_CAPTURE_DURATION_MS = 10_000;
let microphoneStreamPromise = null;

function requestMicrophoneOnce() {
    return microphoneStreamPromise ||= navigator.mediaDevices.getUserMedia({ audio: true });
}

function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Recorded audio could not be read."));
        reader.readAsDataURL(blob);
    });
}

function audioBufferToWav(audioBuffer) {
    const channels = audioBuffer.numberOfChannels;
    const frameCount = audioBuffer.length;
    const bytes = new ArrayBuffer(44 + frameCount * channels * 2);
    const view = new DataView(bytes);
    const write = (offset, text) => [...text].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
    write(0, "RIFF");
    view.setUint32(4, 36 + frameCount * channels * 2, true);
    write(8, "WAVE"); write(12, "fmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, channels, true); view.setUint32(24, audioBuffer.sampleRate, true);
    view.setUint32(28, audioBuffer.sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
    write(36, "data"); view.setUint32(40, frameCount * channels * 2, true);
    let offset = 44;
    for (let frame = 0; frame < frameCount; frame += 1) {
        for (let channel = 0; channel < channels; channel += 1) {
            const sample = Math.max(-1, Math.min(1, audioBuffer.getChannelData(channel)[frame]));
            view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
            offset += 2;
        }
    }
    return new Blob([bytes], { type: "audio/wav" });
}

async function convertToWav(recording) {
    const context = new (window.AudioContext || window.webkitAudioContext)();
    try {
        const buffer = await context.decodeAudioData(await recording.arrayBuffer());
        return audioBufferToWav(buffer);
    } finally {
        await context.close();
    }
}

async function startVoiceCapture(userId) {
    let stream;
    try {
        if (!window.MediaRecorder || !window.AudioContext) throw new Error("Audio recording is not supported by this browser.");
        stream = await requestMicrophoneOnce();
        const recorder = new MediaRecorder(stream);
        const chunks = [];
        recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
        const completed = new Promise((resolve, reject) => {
            recorder.onstop = resolve;
            recorder.onerror = () => reject(new Error("Audio recording failed."));
        });
        recorder.start();
        setTimeout(() => recorder.stop(), VOICE_CAPTURE_DURATION_MS);
        await completed;
        if (!chunks.length) throw new Error("No voice recording was captured. Speak clearly.");

        const webRecording = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        const wavRecording = await convertToWav(webRecording);
        const response = await fetch(`${API}/voice/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_id: userId, audio: await blobToDataUrl(wavRecording), mime_type: "audio/wav" })
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.detail || "Voice was not detected. Speak clearly and retry.");
        return true;
    } catch (error) {
        window.biometricErrors.voice = error.name === "NotAllowedError" ? "Microphone permission was denied." : error.message;
        return false;
    } finally {
        if (stream) stream.getTracks().forEach((track) => track.stop());
        microphoneStreamPromise = null;
    }
}
