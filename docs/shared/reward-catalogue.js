/**
 * Pena Moments Declarative Reward Catalogue & Capability Collections
 * Zero-build MV3 classic script (attaches to window/self.PenaV2)
 */
(function (root) {
  'use strict';

  const PenaV2 = root.PenaV2 || (root.PenaV2 = {});

  const REWARD_SETTINGS_KEY = 'exl_reward_settings';
  const REWARD_MILESTONES_KEY = 'exl_reward_milestones_v1';
  const CAPABILITY_COLLECTIONS_KEY = 'exl_capability_collections_v1';

  const DEFAULT_REWARD_SETTINGS = {
    rewardMode: 'balanced', // 'calm' | 'balanced' | 'playful' | 'reduced' | 'off'
    milestoneCards: true,
    particles: true,
    sounds: false           // OFF by default
  };

  const REWARD_POLICY = {
    routineCooldownMs: 1200,
    workflowCooldownMs: 4000,
    highlightCooldownMs: 250,
    noteUnfoldCooldownMs: 800,
    captureTravelCooldownMs: 700,
    replayMilestones: false,
    maximumParticles: 8,
    maxSimultaneousNodes: 12
  };

  const REWARD_RECIPES = {
    'highlight-applied': {
      tier: 1,
      motif: 'ink-sweep',
      effect: 'inkSweep',
      duration: 240,
      particles: { calm: 0, balanced: 0, playful: 0 },
      title: 'Highlight saved'
    },
    'highlight-recolored': {
      tier: 1,
      motif: 'ink-settle',
      effect: 'colorSettle',
      duration: 120,
      particles: { calm: 0, balanced: 0, playful: 0 },
      title: 'Highlight updated'
    },
    'redaction-applied': {
      tier: 1,
      motif: 'safe-seal',
      effect: 'safeSealMicro',
      duration: 200,
      particles: { calm: 0, balanced: 0, playful: 0 },
      title: 'Text redacted'
    },
    'text-formatted': {
      tier: 1,
      motif: 'glyph-flip',
      effect: 'staticReveal',
      duration: 160,
      particles: { calm: 0, balanced: 0, playful: 0 },
      title: 'Text formatted'
    },
    'bookmark-saved': {
      tier: 1,
      motif: 'folded-corner',
      effect: 'staticReveal',
      duration: 180,
      particles: { calm: 0, balanced: 0, playful: 0 },
      title: 'Bookmark saved'
    },
    'note-unfold': {
      tier: 2,
      motif: 'note-unfold',
      effect: 'noteUnfold',
      duration: 560,
      particles: { calm: 0, balanced: 0, playful: 3 },
      title: 'Sticky note anchored'
    },
    'screenshot-saved': {
      tier: 2,
      motif: 'capture-frame',
      effect: 'captureToShots',
      duration: 620,
      particles: { calm: 0, balanced: 4, playful: 6 },
      title: 'Saved to Shots'
    },
    'recording-saved': {
      tier: 2,
      motif: 'recording-resolve',
      effect: 'recordingResolve',
      duration: 660,
      particles: { calm: 0, balanced: 2, playful: 4 },
      title: 'Recording saved locally'
    },
    'layer-created': {
      tier: 2,
      motif: 'layer-stack',
      effect: 'staticReveal',
      duration: 360,
      particles: { calm: 0, balanced: 0, playful: 3 },
      title: 'Layer created'
    },
    'backup-ready': {
      tier: 2,
      motif: 'safe-seal',
      effect: 'safePackage',
      duration: 420,
      particles: { calm: 0, balanced: 2, playful: 4 },
      title: 'Backup ready'
    },
    'workspace-secured': {
      tier: 3,
      motif: 'workspace-secured',
      effect: 'milestoneCard',
      milestoneKey: 'first_workspace_backup',
      duration: 1050,
      particles: { calm: 0, balanced: 4, playful: 8 },
      title: 'Workspace secured',
      body: 'Your highlights, notes, bookmarks, and saved copies are backed up locally.'
    },
    'walkthrough-complete': {
      tier: 3,
      motif: 'pena-constellation',
      effect: 'milestoneCard',
      milestoneKey: 'walkthrough_8_stations',
      duration: 1100,
      particles: { calm: 0, balanced: 4, playful: 8 },
      title: 'Walkthrough complete',
      body: 'All 8 Pena stations illuminated. Every tool family is ready whenever you need it.'
    },
    'workspace-restored': {
      tier: 3,
      motif: 'workspace-restored',
      effect: 'milestoneCard',
      milestoneKey: 'first_workspace_restore',
      duration: 950,
      particles: { calm: 0, balanced: 4, playful: 6 },
      title: 'Workspace restored',
      body: 'Your local Pena workspace backup was validated and restored.'
    }
  };

  const CAPABILITY_COLLECTIONS = {
    discover: {
      title: 'Discover',
      subtitle: 'First meaningful use of each tool family',
      items: [
        { id: 'first-mark', label: 'First Mark', desc: 'Save your first text highlight' },
        { id: 'private-by-design', label: 'Private by Design', desc: 'Apply a blur, solid, or match-BG redaction' },
        { id: 'thought-anchored', label: 'Thought Anchored', desc: 'Pin a rich sticky note to a page' },
        { id: 'moment-captured', label: 'Moment Captured', desc: 'Save a screenshot to Shots' },
        { id: 'session-recorded', label: 'Session Recorded', desc: 'Save a local tab video recording' },
        { id: 'workspace-secured', label: 'Workspace Secured', desc: 'Export a local JSON workspace backup' }
      ]
    },
    master: {
      title: 'Master',
      subtitle: 'Competence over volume',
      items: [
        { id: 'all-5-capture-modes', label: 'Capture Explorer', desc: 'Use all 5 screenshot capture modes' },
        { id: 'multi-layer-flow', label: 'Multi-Layer Flow', desc: 'Create and switch annotation layers' },
        { id: 'linked-sticky-note', label: 'Linked Thought', desc: 'Convert an inline highlight note to a sticky note' },
        { id: 'highlight-and-redact', label: 'Highlight & Redact', desc: 'Use both highlight and redaction workflows' },
        { id: 'workspace-restored', label: 'Recovery Tested', desc: 'Restore a workspace from a JSON backup' },
        { id: 'schedule-copied', label: 'Timezone Planner', desc: 'Copy a meeting schedule from World Clock' }
      ]
    },
    organise: {
      title: 'Organise',
      subtitle: 'Tidying & recoverability',
      items: [
        { id: 'collections-filed', label: 'Collections Filed', desc: 'Organise bookmarks into a collection' },
        { id: 'named-custom-layer', label: 'Named Layer', desc: 'Create or rename a custom annotation layer' },
        { id: 'walkthrough-complete', label: '8-Station Tour', desc: 'Complete all 8 Pena walkthrough stations' },
        { id: 'full-workspace-backup', label: 'Complete Archive', desc: 'Export a multi-content workspace backup' }
      ]
    }
  };

  PenaV2.REWARD_SETTINGS_KEY = REWARD_SETTINGS_KEY;
  PenaV2.REWARD_MILESTONES_KEY = REWARD_MILESTONES_KEY;
  PenaV2.CAPABILITY_COLLECTIONS_KEY = CAPABILITY_COLLECTIONS_KEY;
  PenaV2.DEFAULT_REWARD_SETTINGS = DEFAULT_REWARD_SETTINGS;
  PenaV2.REWARD_POLICY = REWARD_POLICY;
  PenaV2.REWARD_RECIPES = REWARD_RECIPES;
  PenaV2.CAPABILITY_COLLECTIONS = CAPABILITY_COLLECTIONS;
})(typeof window !== 'undefined' ? window : self);
