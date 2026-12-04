/* global __DEV_HOOKS__ */
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import './style.css';
import { Game } from './game.js';
import { Save } from './core/save.js';
import { DESTS } from './data/worlds.js';

window.__stage = 'module';
const game = new Game();
// handles for the headless tests: only in the browser test build (vite.standalone.config.js), never in the app that ships
if (__DEV_HOOKS__) window.__TL = { G: game, Save, DESTS };
game.boot();
