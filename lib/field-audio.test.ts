import { afterEach, expect, it, vi } from 'vitest';
import { createDefaultSave } from './game-model';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('mutes the Web Audio mix and the media element, then respects the saved volume on resume', async () => {
  const gain = { value: 1 };
  const media = { play: vi.fn().mockResolvedValue(undefined), pause: vi.fn(), muted: false };
  const connect = vi.fn().mockReturnThis();
  vi.stubGlobal(
    'Audio',
    class {
      constructor() {
        return media;
      }
    },
  );
  vi.stubGlobal(
    'AudioContext',
    class {
      sampleRate = 8000;
      createBuffer = () => ({ getChannelData: () => new Float32Array(8) });
      createGain = () => ({ gain, connect });
      createMediaElementSource = () => ({ connect });
      resume = vi.fn().mockResolvedValue(undefined);
    },
  );
  const { fieldAudio } = await import('./field-audio');
  const { settings } = createDefaultSave();
  fieldAudio.start({ ...settings, musicVolume: 0.6 });
  expect(gain.value).toBe(0.6);
  expect(media.play).toHaveBeenCalledOnce();
  fieldAudio.configure({ ...settings, muted: true });
  expect(gain.value).toBe(0);
  expect(media.muted).toBe(true);
  fieldAudio.stop();
  expect(media.pause).toHaveBeenCalledOnce();
  fieldAudio.start(settings);
  expect(gain.value).toBe(settings.musicVolume);
  expect(media.muted).toBe(false);
  fieldAudio.stop();
});
