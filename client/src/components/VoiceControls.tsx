import { useRef, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

interface VoiceControlsProps {
  onTranscript: (text: string) => void;
  ttsEnabled: boolean;
  onToggleTts: () => void;
}

export function VoiceControls({ onTranscript, ttsEnabled, onToggleTts }: VoiceControlsProps) {
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  const toggleListen = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      alert('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript;
      if (text) onTranscript(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={toggleListen}
        title={listening ? 'Stop listening' : 'Speak your order (English / Hinglish)'}
        className={`p-2 rounded-xl border transition cursor-pointer ${
          listening
            ? 'bg-red-500 border-red-500 text-white animate-pulse'
            : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200'
        }`}
      >
        {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>
      <button
        type="button"
        onClick={onToggleTts}
        title={ttsEnabled ? 'Disable spoken replies' : 'Enable spoken replies (TTS)'}
        className={`p-2 rounded-xl border transition cursor-pointer ${
          ttsEnabled
            ? 'bg-orange-50 border-orange-300 text-orange-600'
            : 'bg-stone-50 border-stone-200 text-stone-500 hover:bg-stone-100'
        }`}
      >
        {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
      </button>
    </div>
  );
}

export function speakReply(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const cleaned = text
      .replace(/[*`#]/g, '')
      .replace(/cfm_[a-f0-9]+/gi, '')
      .replace(/\s+/g, ' ')
      .slice(0, 320);
    const utt = new SpeechSynthesisUtterance(cleaned);
    utt.lang = 'en-IN';
    utt.rate = 1.05;
    window.speechSynthesis.speak(utt);
  } catch {
    // ignore speech errors
  }
}
