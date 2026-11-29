'use client';

import { useCallback, useRef, useState } from 'react';
import { PromptLanguage } from '@/lib/prompts';
import { SttResult } from '@/lib/voice/sttProvider';

export function downsampleToPcm16(input: Float32Array, inputSampleRate: number): Int16Array {
  const targetRate = 16000;
  if (inputSampleRate <= targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i] ?? 0));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetRate;
  const outLength = Math.floor(input.length / ratio);
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const idx = Math.floor(i * ratio);
    const s = Math.max(-1, Math.min(1, input[idx] ?? 0));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export interface StreamingSttOptions {
  wsUrl?: string;
  onPartial?: (text: string) => void;
}

export function useStreamingStt(options: StreamingSttOptions = {}) {
  const wsUrl = options.wsUrl ?? process.env.NEXT_PUBLIC_STT_WS_URL ?? 'ws://localhost:9000/ws';
  const [partialText, setPartialText] = useState('');
  const [wsAvailable, setWsAvailable] = useState(true);
  const wsRef = useRef<WebSocket | null>(null);

  const connect = useCallback(
    async (languageHint?: PromptLanguage): Promise<boolean> => {
      if (typeof WebSocket === 'undefined') {
        setWsAvailable(false);
        return false;
      }

      const tryConnect = () =>
        new Promise<boolean>((resolve) => {
          try {
            const ws = new WebSocket(wsUrl);
            ws.binaryType = 'arraybuffer';
            ws.onopen = () => {
              wsRef.current = ws;
              if (languageHint) {
                ws.send(`lang:${languageHint}`);
              }
              setWsAvailable(true);
              resolve(true);
            };
            ws.onerror = () => {
              resolve(false);
            };
            ws.onmessage = (event) => {
              try {
                const msg = JSON.parse(String(event.data)) as { type?: string; text?: string };
                if (msg.type === 'partial' && typeof msg.text === 'string') {
                  setPartialText(msg.text);
                  options.onPartial?.(msg.text);
                }
              } catch {
                // Ignore malformed partial frames
              }
            };
          } catch {
            resolve(false);
          }
        });

      const first = await tryConnect();
      if (first) return true;
      // Reconnect once before falling back to HTTP
      const second = await tryConnect();
      if (!second) setWsAvailable(false);
      return second;
    },
    [options, wsUrl]
  );

  const sendPcmFrame = useCallback((samples: Float32Array, sampleRate: number) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const pcm16 = downsampleToPcm16(samples, sampleRate);
    ws.send(pcm16.buffer);
  }, []);

  const finish = useCallback((): Promise<SttResult | null> => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve(null);
    }

    return new Promise<SttResult | null>((resolve) => {
      const timer = setTimeout(() => {
        ws.close();
        wsRef.current = null;
        resolve(null);
      }, 10_000);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as SttResult & { type?: string };
          if (msg.type === 'final') {
            clearTimeout(timer);
            ws.close();
            wsRef.current = null;
            resolve(msg);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.send('end');
    });
  }, []);

  return {
    partialText,
    wsAvailable,
    connect,
    sendPcmFrame,
    finish,
  };
}
