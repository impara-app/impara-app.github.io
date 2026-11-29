/* ideal.js — Moment idéal et rappel automatique (E4), branchés sur l'état de l'appli */
import { state } from "./storage.js";
import * as R from "./ideal-rules.js";
export { SLOTS } from "./ideal-rules.js";
export const moment = (H = state.stats?.h || {}) => R.moment(H);
export const remindAuto = (s = state.settings) => R.remindAuto(s);
export const idealHour = (H = state.stats?.h || {}) => R.idealHour(H);
export const remindHour = (s = state.settings, H = state.stats?.h || {}) => R.remindHour(s, H);
