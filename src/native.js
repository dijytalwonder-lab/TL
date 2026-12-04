// Android (Capacitor) hooks: hardware Back button, save when the app goes to the background.
// Only active inside the real app: the web build (play.html from disk) must not touch Capacitor plugins.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export function setupNative(G) {
  let native = false;
  try { native = Capacitor.isNativePlatform(); } catch { native = false; }
  if (!native) return;
  try {
    App.addListener('backButton', () => {
      const ui = G.ui;
      if (ui.overlays.length) { ui.overlays[ui.overlays.length - 1].close(); return; }
      if (ui.dlgEl) { ui.closeDialog(); return; }
      if (G.mg && G.mg.active) { G.mg.end({ stars: 0, score: 0, items: {} }, true); return; }
      if (G.build.active) { if (G.build.tool || G.build.selected) G.build.cancel(); else G.build.close(); return; }
      if (G.mode === 'play') { ui.openSettings(); return; }
      if (G.mode === 'title') App.exitApp();
    });
    App.addListener('pause', () => { G.saveGame(); G.audio.suspend(); });
    App.addListener('resume', () => { try { G.audio.unlock(); G.audio.resume(); } catch { /* ignore */ } });
  } catch (e) { console.warn('native hooks unavailable', e); }
}
