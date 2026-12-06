/**
 * Select Component - Native <select> supporting Radix-style compositional API
 * Properly lifts <SelectItem> children from <SelectContent> into the native <select>
 * so there are zero orphan <option> nodes and onValueChange always fires reliably.
 */
import { html } from '../preact-setup.js';
import { cn } from '../lib-utils.js';
import { ChevronDownIcon } from '../icons.js';

function flattenChildren(children, out = []) {
  if (children == null || typeof children === 'boolean') return out;
  if (Array.isArray(children)) {
    for (const c of children) flattenChildren(c, out);
  } else {
    out.push(children);
  }
  return out;
}

export function SelectValue({ placeholder, children }) {
  return html`<span data-slot="select-value">${children || placeholder || ''}</span>`;
}

export function SelectTrigger({ className = '', size = 'default', value, onValueChange, children, ...props }) {
  return html`
    <div class="wc-select-wrap relative inline-block">
      <select
        value=${value}
        onChange=${(e) => onValueChange && onValueChange(e.target.value)}
        data-slot="select-trigger"
        data-size=${size}
        class=${cn('wc-select-native', className)}
        ...${props}
      >
        ${children}
      </select>
      <span class="wc-select-chevron pointer-events-none" aria-hidden="true">
        <${ChevronDownIcon} size=${13} />
      </span>
    </div>
  `;
}

export function SelectContent({ children }) {
  return children;
}

export function SelectGroup({ label, children, ...props }) {
  return html`
    <optgroup label=${label} data-slot="select-group" ...${props}>
      ${children}
    </optgroup>
  `;
}

export function SelectItem({ value, children, className, ...props }) {
  return html`
    <option value=${value} data-slot="select-item" class=${className || ''} ...${props}>
      ${children}
    </option>
  `;
}

export function SelectLabel({ children, className, ...props }) {
  return html`
    <option disabled data-slot="select-label" class=${className || ''} ...${props}>
      ${children}
    </option>
  `;
}

export function SelectSeparator({ className }) {
  return html`
    <option disabled data-slot="select-separator" class=${className || ''}>
      ────────
    </option>
  `;
}

export function Select({ value, onValueChange, children, className = '', ...props }) {
  const flat = flattenChildren(children);
  let triggerProps = {};
  let placeholder = '';
  const optionNodes = [];

  const collectFromVNode = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === SelectTrigger) {
      const { children: tChildren, ...rest } = node.props || {};
      triggerProps = { ...triggerProps, ...rest };
      for (const tc of flattenChildren(tChildren)) {
        if (tc && typeof tc === 'object' && tc.type === SelectValue) {
          placeholder = tc.props?.placeholder || '';
        }
      }
      return;
    }
    if (node.type === SelectContent) {
      for (const cc of flattenChildren(node.props?.children)) {
        collectFromVNode(cc);
      }
      return;
    }
    if (
      node.type === SelectItem ||
      node.type === SelectLabel ||
      node.type === SelectSeparator ||
      node.type === SelectGroup ||
      node.type === 'option' ||
      node.type === 'optgroup'
    ) {
      optionNodes.push(node);
    }
  };

  for (const child of flat) collectFromVNode(child);

  const { className: triggerClass = '', size = 'default', ...restTrigger } = triggerProps;

  return html`
    <div data-slot="select" class=${cn('wc-select-wrap', className)} ...${props}>
      <select
        value=${value ?? ''}
        onChange=${(e) => onValueChange && onValueChange(e.target.value)}
        data-slot="select-trigger"
        data-size=${size}
        class=${cn('wc-select-native', triggerClass)}
        ...${restTrigger}
      >
        ${placeholder && !value ? html`<option value="" disabled>${placeholder}</option>` : null}
        ${optionNodes}
      </select>
      <span class="wc-select-chevron pointer-events-none" aria-hidden="true">
        <${ChevronDownIcon} size=${13} />
      </span>
    </div>
  `;
}

export function SimpleSelect({
  value,
  onValueChange,
  options = [],
  placeholder = 'Select...',
  className = '',
  ...props
}) {
  return html`
    <${Select} value=${value} onValueChange=${onValueChange} ...${props}>
      <${SelectTrigger} className=${className}>
        <${SelectValue} placeholder=${placeholder} />
      <//>
      <${SelectContent}>
        ${options.map((opt) => {
          if (typeof opt === 'string') {
            return html`<${SelectItem} key=${opt} value=${opt}>${opt}<//>`;
          }
          return html`<${SelectItem} key=${opt.value} value=${opt.value}>${opt.label || opt.value}<//>`;
        })}
      <//>
    <//>
  `;
}
