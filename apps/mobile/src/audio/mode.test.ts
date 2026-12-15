import { setAudioModeAsync } from "expo-audio";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-audio", () => ({ setAudioModeAsync: vi.fn(() => Promise.resolve()) }));
const calls = () => vi.mocked(setAudioModeAsync).mock.calls.map(([m]) => m);

describe("setAudioMode", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.mocked(setAudioModeAsync).mockClear();
  });

  it("manda siempre el modo entero: en iOS los campos que faltan vuelven a su valor por defecto", async () => {
    const { setAudioMode } = await import("./mode");
    await setAudioMode({ shouldPlayInBackground: true });
    await setAudioMode({ allowsRecording: true });
    await setAudioMode({ allowsRecording: false });
    expect(calls()).toEqual([
      { playsInSilentMode: true, shouldPlayInBackground: true, allowsRecording: false },
      { playsInSilentMode: true, shouldPlayInBackground: true, allowsRecording: true },
      { playsInSilentMode: true, shouldPlayInBackground: true, allowsRecording: false },
    ]);
  });

  it("un fallo llega a quien lo pide (la grabación lo enseña) y no cambia lo que se manda después", async () => {
    vi.mocked(setAudioModeAsync).mockRejectedValueOnce(new Error("sin sesión de audio"));
    const { setAudioMode } = await import("./mode");
    await expect(setAudioMode({ allowsRecording: true })).rejects.toThrow("sin sesión de audio");
    await setAudioMode({ shouldPlayInBackground: true });
    expect(calls().at(-1)).toEqual({ playsInSilentMode: true, shouldPlayInBackground: true, allowsRecording: true });
  });
});
