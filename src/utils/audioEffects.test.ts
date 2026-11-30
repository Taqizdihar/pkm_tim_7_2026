import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {playPetAudioCue, primePetAudio, setAudioEnabled} from './audioEffects.ts';

test('pet cues share a gesture-primed context, honor the sound preference, and can be stopped', () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const sources: FakeSource[] = [];
  let contexts = 0;
  const parameter = () => ({setValueAtTime() {}, exponentialRampToValueAtTime() {}});

  class FakeSource {
    frequency = parameter();
    onended: (() => void) | null = null;
    stops = 0;
    connect(target: unknown) { return target; }
    disconnect() {}
    start() { sources.push(this); }
    stop() { this.stops++; }
  }

  class FakeAudioContext {
    currentTime = 0;
    sampleRate = 20;
    state = 'running';
    destination = {};
    constructor() { contexts++; }
    createBuffer() { return {getChannelData: () => new Float32Array(8)}; }
    createOscillator() { return new FakeSource(); }
    createBufferSource() { return new FakeSource(); }
    createBiquadFilter() { return {frequency: {}, Q: {}, connect() {}, disconnect() {}}; }
    createGain() { return {gain: parameter(), connect() {}, disconnect() {}}; }
  }

  const useWindow = (value: object) => Object.defineProperty(globalThis, 'window', {
    configurable: true, value,
  });

  try {
    useWindow({});
    primePetAudio();
    assert.equal(playPetAudioCue('hen-drink'), undefined);
    useWindow({AudioContext: FakeAudioContext});
    assert.equal(playPetAudioCue('hen-petting'), undefined);
    primePetAudio(false);
    assert.equal(contexts, 0);
    primePetAudio();
    primePetAudio();
    assert.equal(contexts, 1);
    assert.equal(playPetAudioCue('hen-feed-peck', false), undefined);
    assert.equal(playPetAudioCue('constructor'), undefined);
    assert.equal(sources.length, 0);
    const stop = playPetAudioCue('hen-feed-peck');
    assert.ok(stop);
    assert.equal(sources.length, 2);
    assert.deepEqual(sources.map(source => source.stops), [1, 1]);
    stop();
    assert.deepEqual(sources.map(source => source.stops), [2, 2]);
    sources.forEach(source => source.onended?.());
    for (const cue of ['lele-pet', 'lele-feed-bite', 'lele-water-flow', 'lele-clean']) {
      const stopFish = playPetAudioCue(cue);
      assert.ok(stopFish);
      stopFish();
    }
    assert.equal(contexts, 1);
    assert.ok(playPetAudioCue('hen-step'));
    setAudioEnabled(false);
    assert.deepEqual(sources.slice(-2).map(source => source.stops), [2, 2]);
    assert.equal(playPetAudioCue('hen-step'), undefined);
    assert.equal(playPetAudioCue('lele-water-flow'), undefined);
  } finally {
    setAudioEnabled(true);
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
