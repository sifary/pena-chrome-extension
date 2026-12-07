#!/usr/bin/env node
/**
 * Syncs root Walkthrough, Privacy Policy, Icons, and Store Screenshots into docs/ for GitHub Pages.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const DOCS_ICONS = path.join(DOCS_DIR, 'icons');
const DOCS_ASSETS = path.join(DOCS_DIR, 'assets');

function copyFile(srcRel, destFull) {
  const srcFull = path.join(ROOT_DIR, srcRel);
  if (!fs.existsSync(srcFull)) {
    throw new Error(`Missing source file for GitHub Pages sync: ${srcRel}`);
  }
  fs.mkdirSync(path.dirname(destFull), { recursive: true });
  fs.copyFileSync(srcFull, destFull);
}

function main() {
  fs.mkdirSync(DOCS_DIR, { recursive: true });
  fs.writeFileSync(path.join(DOCS_DIR, '.nojekyll'), '\n', 'utf8');

  copyFile('walkthrough.html', path.join(DOCS_DIR, 'walkthrough.html'));
  copyFile('walkthrough.js', path.join(DOCS_DIR, 'walkthrough.js'));
  copyFile('privacy-policy.html', path.join(DOCS_DIR, 'privacy-policy.html'));

  const sharedFiles = [
    'shared/v2-constants.js',
    'shared/reward-styles.js',
    'shared/reward-catalogue.js',
    'shared/reward-controller.js'
  ];
  for (const rel of sharedFiles) {
    copyFile(rel, path.join(DOCS_DIR, rel));
  }

  copyFile('icons/icon-48.png', path.join(DOCS_ICONS, 'icon-48.png'));
  copyFile('icons/icon-128.png', path.join(DOCS_ICONS, 'icon-128.png'));

  const assetFiles = [
    'screenshot-1-banner-highlights-sticky.png',
    'screenshot-2-sidepanel-workspace.png',
    'screenshot-3-screenshot-studio.png',
    'screenshot-4-worldclock-planner.png',
    'screenshot-5-style-studio-walkthrough.png'
  ];
  for (const fname of assetFiles) {
    copyFile(path.join('store-assets', fname), path.join(DOCS_ASSETS, fname));
  }

  console.log('[OK] Synced GitHub Pages site in docs/ (walkthrough, privacy-policy, icons, assets)');
}

main();
