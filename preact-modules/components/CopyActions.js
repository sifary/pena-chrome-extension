import { html, useState, useEffect, useRef } from '../preact-setup.js';
import { CopyIcon, CheckIcon } from '../icons.js';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js';
import { COPY_FORMAT_GROUPS } from '../lib/schedule-core.js';

const COPIED_MS = 1800;

/**
 * Shows the exact text that will be copied, and copies that same string.
 * noun names what is copied: "invite" or "times".
 */
export function CopyActions({ text, noun, format, onFormatChange, onCopied, previewTestId }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'copied' | 'failed'
  const textRef = useRef(null);
  const timerRef = useRef(null);

  // "Copied" is only true of the text that was copied.
  useEffect(() => {
    setStatus('idle');
    return () => clearTimeout(timerRef.current);
  }, [text]);

  const copy = async () => {
    clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
      timerRef.current = setTimeout(() => setStatus('idle'), COPIED_MS);
      onCopied?.();
    } catch (_) {
      setStatus('failed');
      window.getSelection()?.selectAllChildren(textRef.current);
    }
  };

  const copiedLabel = `${noun[0].toUpperCase()}${noun.slice(1)} copied`;

  return html`
    <section class="wc-copy-bar" aria-label="Copy">
      <div class="wc-copy-preview">
        <h3 class="wc-copy-title">This is what gets copied</h3>
        <div
          ref=${textRef}
          class="wc-copy-text"
          data-testid=${previewTestId}
          role="textbox"
          aria-label="Text to copy"
          aria-readonly="true"
          aria-multiline="true"
          tabindex="0"
        >${text}</div>
      </div>
      <div class="wc-copy-controls">
        <div class="wc-copy-format">
          <label for="wc-copy-format">Format</label>
          <${Select} value=${format} onValueChange=${onFormatChange}>
            <${SelectTrigger} id="wc-copy-format"><${SelectValue} /><//>
            <${SelectContent}>
              ${COPY_FORMAT_GROUPS.map((group) => html`
                <${SelectGroup} key=${group.label} label=${group.label}>
                  ${group.formats.map((f) => html`<${SelectItem} key=${f.id} value=${f.id}>${f.label}<//>`)}
                <//>
              `)}
            <//>
          <//>
        </div>
        <button type="button" class="wc-copy-btn" onClick=${copy}>
          ${status === 'copied' ? html`<${CheckIcon} size=${15} />` : html`<${CopyIcon} size=${15} />`}
          <span>${status === 'copied' ? copiedLabel : `Copy ${noun}`}</span>
        </button>
      </div>
      <div class=${status === 'failed' ? 'wc-copy-error' : 'wc-sr'} role="status">
        ${status === 'copied' && copiedLabel}
        ${status === 'failed' && 'The browser blocked the copy. The text is selected, so you can copy it with your keyboard.'}
      </div>
    </section>
  `;
}
