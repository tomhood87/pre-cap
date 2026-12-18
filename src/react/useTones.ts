"use client";

import { useCallback, useEffect, useRef } from "react";
// Properties.
//
type ToneNodes = {
  context: AudioContext;
  master: GainNode;
  oscillators: Array<{ oscillator: OscillatorNode; ratio: number }>;
};
// Main variables.
//
const ROOT_HZ = 110;
const RATIOS = [1, 1.5, 2, 3, 2.5];
const GAINS = [0.5, 0.35, 0.3, 0.12, 0.1];
const VOLUME = 0.07;

/**
 * Generated ambient tones (WebAudio, no audio files). Silent until `start` is
 * called from a click, as browsers require; `mood` glides the chord to a new
 * root so each part of the story has its own colour.
 */
export const usePrecapTones = function usePrecapTones() {
  const nodes = useRef<ToneNodes | null>(null);

  const start = useCallback(async () => {
    if (nodes.current) {
      await nodes.current.context.resume();
      nodes.current.master.gain.linearRampToValueAtTime(VOLUME, nodes.current.context.currentTime + 1.2);
      return;
    }

    const AudioContextClass =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) {
      throw new Error("Web Audio is not available.");
    }

    const context = new AudioContextClass();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    master.gain.linearRampToValueAtTime(VOLUME, context.currentTime + 2);

    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.connect(master);

    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 380;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const oscillators = RATIOS.map((ratio, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = index % 2 ? "sine" : "triangle";
      oscillator.detune.value = (index - 2) * 5;
      oscillator.frequency.value = ROOT_HZ * ratio;
      const gain = context.createGain();
      gain.gain.value = GAINS[index];
      oscillator.connect(gain);
      gain.connect(filter);
      oscillator.start();
      return { oscillator, ratio };
    });

    nodes.current = { context, master, oscillators };
  }, []);

  const mood = useCallback((semitones: number) => {
    const current = nodes.current;
    if (!current) {
      return;
    }

    const root = ROOT_HZ * Math.pow(2, semitones / 12);
    current.oscillators.forEach(({ oscillator, ratio }) => {
      oscillator.frequency.linearRampToValueAtTime(root * ratio, current.context.currentTime + 2.4);
    });
  }, []);

  const stop = useCallback(() => {
    const current = nodes.current;
    if (!current) {
      return;
    }

    current.master.gain.linearRampToValueAtTime(0, current.context.currentTime + 0.6);
    window.setTimeout(() => void current.context.suspend(), 700);
  }, []);

  useEffect(
    () => () => {
      void nodes.current?.context.close();
      nodes.current = null;
    },
    [],
  );

  return { start, mood, stop };
};
