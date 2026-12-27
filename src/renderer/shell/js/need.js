// When nothing can answer: what is missing, and the page where it is put right.
import { toast } from './lib.js';
import { state, nav } from './state.js';
export const offline = () => !!state.ai.privateMode;
export const aiPage = () => offline() ? 'settings/offline' : 'settings/ai';
export function needAI() { nav.go(aiPage()); toast(offline() ? 'Offline mode is on. Get a model for this PC first.' : 'Choose an AI provider first.'); }
