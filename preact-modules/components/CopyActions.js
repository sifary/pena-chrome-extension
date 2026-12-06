import { useState } from '../preact-setup.js';
import { html } from '../preact-setup.js';
import { Button } from '../ui/button.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js';
import { COPY_FORMATS } from '../lib/timezone-utils.js';
import { getCityLabel } from '../lib/cities-data.js';

const CopyIcon = () => html`<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 256 256"><path d="M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32Zm-8,128H176V88a8,8,0,0,0-8-8H96V48H208Z"></path></svg>`;
const CheckIcon = () => html`<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 256 256"><path d="M229.66,55.51a8,8,0,0,0-11.32-11.32l-136,136L37.66,135.51a8,8,0,0,0-11.32,11.32l50.7,50.75a8.05,8.05,0,0,0,5.66,2.34H83a8,8,0,0,0,5.65-2.31Z"></path></svg>`;

export function CopyActions({
  conversions = [],
  selectedFormat: controlledFormat,
  onFormatChange,
  className = ''
}) {
  const [internalFormat, setInternalFormat] = useState('simple');
  const [copiedLine, setCopiedLine] = useState(false);
  const [copiedBlock, setCopiedBlock] = useState(false);

  const selectedFormat = controlledFormat || internalFormat;
  const setSelectedFormat = (next) => {
    setInternalFormat(next);
    if (typeof onFormatChange === 'function') onFormatChange(next);
  };

  const currentFormat = COPY_FORMATS.find((f) => f.id === selectedFormat) || COPY_FORMATS[0];

  const formatEntry = (c) => {
    const trueDate = c.sourceDate || c.date;
    return currentFormat.formatter ? currentFormat.formatter(trueDate, c.timezone) : c.formatted;
  };

  const firstConversion = conversions[0];
  const livePreview = firstConversion ? formatEntry(firstConversion) : currentFormat.example;

  const handleCopyLine = async () => {
    const lines = conversions.map((c) => `${getCityLabel(c.timezone)}: ${formatEntry(c)}`);
    const text = lines.join(' | ');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLine(true);
      setTimeout(() => setCopiedLine(false), 1800);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleCopyBlock = async () => {
    const lines = conversions.map((c) => `${getCityLabel(c.timezone)}: ${formatEntry(c)}`);
    const text = `Proposed Time:\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBlock(true);
      setTimeout(() => setCopiedBlock(false), 1800);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  return html`
    <div class=${`wc-copy-bar ${className}`}>
      <div class="wc-copy-left flex-1">
        <${Select} value=${selectedFormat} onValueChange=${setSelectedFormat}>
          <${SelectTrigger} className="wc-format-select" aria-label="Copy timestamp format">
            <${SelectValue} />
          <//>
          <${SelectContent}>
            ${COPY_FORMATS.map((fmt) => html`
              <${SelectItem} key=${fmt.id} value=${fmt.id}>
                ${fmt.label}
              <//>
            `)}
          <//>
        <//>
        <span class="wc-format-preview" data-testid="wc-format-preview" title=${`Live preview (${currentFormat.label})`}>
          ${livePreview}
        </span>
      </div>

      <div class="wc-copy-btns">
        <${Button} onClick=${handleCopyLine} variant="secondary" size="sm" className="wc-copy-btn">
          ${copiedLine ? html`<${CheckIcon} />` : html`<${CopyIcon} />`}
          <span>${copiedLine ? 'Copied' : 'Copy Line'}</span>
        <//>
        <${Button} onClick=${handleCopyBlock} variant="secondary" size="sm" className="wc-copy-btn">
          ${copiedBlock ? html`<${CheckIcon} />` : html`<${CopyIcon} />`}
          <span>${copiedBlock ? 'Copied' : 'Copy Block'}</span>
        <//>
      </div>
    </div>
  `;
}
