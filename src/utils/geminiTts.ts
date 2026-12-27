// src/utils/geminiTts.ts

let activeAudio: HTMLAudioElement | null = null;

/**
 * Stops any ongoing Gemini TTS audio playback.
 */
export function stopGeminiAudio() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch (e) {
      console.error("Error stopping active audio:", e);
    }
    activeAudio = null;
  }
}

/**
 * Synthesizes text to speech using Google's Gemini 3.8 Flash-Lite TTS model
 * and plays it in the browser.
 */
export function speakTextWithGemini(
  text: string,
  personality: 'sarcastic' | 'supportive' | 'grandmaster' | 'pirate',
  apiKey: string
): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      stopGeminiAudio();
      
      const cleanText = text
        .replace(/\[.*?\]/g, '') // strip brackets
        .replace(/Challenge!/g, '') // strip challenge exclamation
        .replace(/\b\d+\.\s*(\.+\s*)?/g, '') // strip move numbers like "1." or "12. ..."
        .replace(/[+#]/g, '') // strip check (+) and checkmate (#) symbols
        .trim();
      
      if (!cleanText) {
        resolve();
        return;
      }
      
      // Map chess personalities to Gemini prebuilt voices
      const voiceMap = {
        pirate: 'Fenrir',
        sarcastic: 'Puck',
        grandmaster: 'Kore',
        supportive: 'Aoede',
      };
      const voiceName = voiceMap[personality] || 'Puck';
      
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey.trim() // in a header, so the key stays out of the address
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: cleanText }]
              }
            ],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: { voice: voiceName }
              }
            }
          })
        }
      );
      
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error?.message || `Gemini TTS request failed with status ${res.status}`);
      }
      
      const data = await res.json();
      const base64Data = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Data) {
        throw new Error('No audio data returned from Gemini TTS');
      }
      
      // Decode Base64 string to raw binary bytes
      const binaryString = atob(base64Data);
      const len = binaryString.length;
      const wavBytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        wavBytes[i] = binaryString.charCodeAt(i);
      }
      
      // This model sends a complete WAV file, so it can be played as it is
      const wavBlob = new Blob([wavBytes], { type: 'audio/wav' });
      const wavUrl = URL.createObjectURL(wavBlob);
      
      const audio = new Audio(wavUrl);
      activeAudio = audio;
      
      audio.onended = () => {
        if (activeAudio === audio) {
          activeAudio = null;
        }
        URL.revokeObjectURL(wavUrl);
        resolve();
      };
      
      audio.onerror = (e) => {
        if (activeAudio === audio) {
          activeAudio = null;
        }
        URL.revokeObjectURL(wavUrl);
        reject(new Error("Audio playback failed or was aborted"));
      };
      
      audio.play().catch((err) => {
        // Can fail if browser autoplay policy blocks audio
        if (activeAudio === audio) {
          activeAudio = null;
        }
        URL.revokeObjectURL(wavUrl);
        reject(err);
      });
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Searches the browser's local SpeechSynthesis voices and returns the best match
 * for the selected commentator personality.
 */
export function getBestLocalVoice(
  voices: SpeechSynthesisVoice[],
  personality: 'sarcastic' | 'supportive' | 'grandmaster' | 'pirate'
): SpeechSynthesisVoice | null {
  // Prioritized keyword list for each personality to match best-quality local voices
  const priorityMap = {
    pirate: [
      'google uk english male', 
      'microsoft ryan Online', 
      'daniel', 
      'david', 
      'male', 
      'uk', 
      'gb', 
      'en-gb', 
      'en-'
    ],
    grandmaster: [
      'google uk english male', 
      'microsoft george Online', 
      'hazel', 
      'daniel', 
      'uk', 
      'gb', 
      'en-gb', 
      'en-'
    ],
    supportive: [
      'google us english', 
      'microsoft aria Online', 
      'samantha', 
      'zira', 
      'female', 
      'en-us', 
      'en-'
    ],
    sarcastic: [
      'google us english', 
      'microsoft guy Online', 
      'samantha', 
      'puck', 
      'en-us', 
      'en-'
    ]
  };

  const priorities = priorityMap[personality] || priorityMap.sarcastic;
  const englishVoices = voices.filter(v => v.lang.startsWith('en'));
  if (englishVoices.length === 0) return null;

  for (const keyword of priorities) {
    const match = englishVoices.find(v => 
      v.name.toLowerCase().includes(keyword.toLowerCase()) || 
      v.lang.toLowerCase().includes(keyword.toLowerCase())
    );
    if (match) return match;
  }

  return englishVoices[0];
}
