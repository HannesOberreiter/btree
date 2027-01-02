import { onBeforeUnmount, ref } from 'vue';

/** One silent 8-bit sample as WAV. */
function silentWav(): Blob {
  const header = new DataView(new ArrayBuffer(45));
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      header.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  ascii(0, 'RIFF');
  header.setUint32(4, 37, true);
  ascii(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, 8000, true);
  header.setUint32(28, 8000, true);
  header.setUint16(32, 1, true);
  header.setUint16(34, 8, true);
  ascii(36, 'data');
  header.setUint32(40, 1, true);
  header.setUint8(44, 128);
  return new Blob([header.buffer], { type: 'audio/wav' });
}

/**
 * Plays the spoken summary of one chat message at a time. The audio of a
 * message is loaded once, so a replay costs nothing.
 *
 * @param load fetches the audio of a text
 */
export function useSpeechPlayback<T extends object>(
  load: (text: string, signal: AbortSignal) => Promise<Blob>
) {
  /** The message that loads or plays now. */
  const active = ref<T | null>(null);
  const isLoading = ref(false);

  const urls = new Map<T, string>();
  // One element for all sounds: browsers that block autoplay allow later
  // sounds on an element that a tap has started before.
  const audio = new Audio();
  let unlocked = false;
  let disposed = false;
  let controller: AbortController | null = null;

  /** Call this in the handler of a tap, before an answer plays by itself. */
  function unlock() {
    if (unlocked || active.value) {
      return;
    }
    unlocked = true;
    const url = URL.createObjectURL(silentWav());
    audio.src = url;
    audio
      .play()
      .catch(() => {
        unlocked = false;
      })
      .finally(() => URL.revokeObjectURL(url));
  }

  function stop() {
    controller?.abort();
    controller = null;
    active.value = null;
    isLoading.value = false;
    audio.pause();
  }

  /** Rejects when the audio cannot be loaded or played, not after a stop. */
  async function play(message: T, text: string): Promise<void> {
    // An answer can still arrive after the chat closes. Nobody could stop it.
    if (disposed) {
      return;
    }
    stop();
    const current = new AbortController();
    controller = current;
    active.value = message;
    try {
      let url = urls.get(message);
      if (!url) {
        isLoading.value = true;
        const blob = await load(text, current.signal);
        if (current.signal.aborted) {
          return;
        }
        url = URL.createObjectURL(blob);
        urls.set(message, url);
      }
      isLoading.value = false;
      audio.src = url;
      await audio.play();
    } catch (e) {
      if (current.signal.aborted) {
        return;
      }
      stop();
      throw e;
    }
  }

  audio.onended = () => {
    // The silent sound of `unlock` can end while an answer loads.
    if (!isLoading.value) {
      stop();
    }
  };

  /** Stop and forget all loaded audio. */
  function clear() {
    stop();
    urls.forEach(url => URL.revokeObjectURL(url));
    urls.clear();
  }

  onBeforeUnmount(() => {
    disposed = true;
    clear();
  });

  return { active, isLoading, unlock, play, stop, clear };
}
