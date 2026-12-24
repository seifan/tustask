// The timer has no DOM, storage, network or notification dependencies.
(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.ViraFocusCore = core;
})(globalThis, function () {
  'use strict';
  const phases = ['focus', 'short', 'long'];
  const defaults = {focus: 1500, short: 300, long: 900};
  const limits = {focus: 180, short: 60, long: 120};
  const validDuration = (phase, value) =>
    Number.isInteger(value) && value >= 60 && value <= limits[phase] * 60 && value % 60 === 0;
  function durations(value) {
    return Object.fromEntries(phases.map(p => [p, validDuration(p, value?.[p]) ? value[p] : defaults[p]]));
  }
  function context(value) {
    if (!value || !['personal', 'project'].includes(value.kind)) return null;
    const id = String(value.id ?? '');
    if (!/^[a-zA-Z0-9:_-]{1,190}$/.test(id)) return null;
    const result = {kind: value.kind, id, title: String(value.title || '').slice(0, 190)};
    if (value.kind === 'project') {
      const projectId = Number(value.projectId);
      if (!Number.isSafeInteger(projectId) || projectId < 1 || !/^\d+$/.test(id)) return null;
      result.projectId = projectId;
    }
    return result;
  }
  function initial(settings) {
    const lengths = durations(settings);
    return {
      version: 1, phase: 'focus', status: 'idle', durations: lengths,
      remainingMs: lengths.focus * 1000, startedAt: null, endsAt: null,
      sessionId: null, context: null, completedFocus: 0
    };
  }
  function restore(value) {
    if (!value || value.version !== 1 || !phases.includes(value.phase) ||
        !['idle', 'running', 'paused', 'completed'].includes(value.status)) return initial(value?.durations);
    const base = initial(value.durations);
    const max = base.durations[value.phase] * 1000;
    const state = {...base, phase: value.phase, status: value.status,
      remainingMs: Math.max(0, Math.min(max, Number(value.remainingMs) || 0)),
      completedFocus: Number.isSafeInteger(value.completedFocus) && value.completedFocus >= 0 ? value.completedFocus : 0,
      context: context(value.context)};
    if (state.status === 'idle') return {...state, remainingMs: max, context: null};
    if (!/^[a-zA-Z0-9_-]{16,80}$/.test(value.sessionId || '') ||
        !Number.isSafeInteger(value.startedAt) || value.startedAt < 1 ||
        (state.status === 'running' && (!Number.isSafeInteger(value.endsAt) || value.endsAt < 1))) {
      return {...state, status: 'idle', remainingMs: max, context: null};
    }
    return {...state, sessionId: value.sessionId, startedAt: value.startedAt,
      endsAt: state.status === 'running' ? value.endsAt : null};
  }
  function remaining(state, now) {
    if (state.status === 'running') return Math.max(0, Math.min(state.durations[state.phase] * 1000, state.endsAt - now));
    return state.remainingMs;
  }
  function transition(previous, action, now) {
    let state = restore(previous);
    const result = () => ({state, record: null});
    const idle = phase => ({...state, phase, status: 'idle', remainingMs: state.durations[phase] * 1000,
      startedAt: null, endsAt: null, sessionId: null, context: null});
    if (state.status === 'running' && remaining(state, now) === 0) {
      const record = {id: state.sessionId, phase: state.phase, startedAt: state.startedAt,
        endedAt: state.endsAt, durationSeconds: state.durations[state.phase], context: state.context};
      state = {...state, status: 'completed', remainingMs: 0, endsAt: null,
        completedFocus: state.completedFocus + (state.phase === 'focus' ? 1 : 0)};
      return {state, record};
    }
    switch (action?.type) {
      case 'START':
        if (state.status !== 'idle' || !/^[a-zA-Z0-9_-]{16,80}$/.test(action.id || '')) break;
        state = {...state, status: 'running', sessionId: action.id, startedAt: now,
          endsAt: now + state.durations[state.phase] * 1000,
          remainingMs: state.durations[state.phase] * 1000,
          context: state.phase === 'focus' ? context(action.context) : null};
        break;
      case 'PAUSE':
        if (state.status === 'running') state = {...state, status: 'paused', remainingMs: remaining(state, now), endsAt: null};
        break;
      case 'RESUME':
        if (state.status === 'paused') state = {...state, status: 'running', endsAt: now + state.remainingMs};
        break;
      case 'CANCEL':
        state = idle(state.phase);
        break;
      case 'PHASE':
        if (['idle', 'completed'].includes(state.status) && phases.includes(action.phase)) state = idle(action.phase);
        break;
      case 'NEXT':
        if (state.status === 'completed') {
          const next = state.phase === 'focus' ? (state.completedFocus % 4 === 0 ? 'long' : 'short') : 'focus';
          state = idle(next);
        }
        break;
      case 'CONFIGURE':
        if (['idle', 'completed'].includes(state.status)) {
          const lengths = durations(action.durations);
          state = {...state, durations: lengths,
            remainingMs: state.status === 'idle' ? lengths[state.phase] * 1000 : 0};
        }
        break;
    }
    return result();
  }
  return {phases, initial, restore, remaining, transition, context};
});
