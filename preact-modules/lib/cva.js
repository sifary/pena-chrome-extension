/**
 * Zero-CDN local class-variance-authority (cva) implementation
 */
export function cva(base = '', config = {}) {
  const variants = config.variants || {};
  const defaultVariants = config.defaultVariants || {};
  const compoundVariants = config.compoundVariants || [];

  return function (props = {}) {
    const classes = [base];
    const resolved = { ...defaultVariants };
    for (const [k, v] of Object.entries(props || {})) {
      if (v !== undefined) resolved[k] = v;
    }

    for (const [variantKey, variantOptions] of Object.entries(variants)) {
      const selected = resolved[variantKey];
      if (selected && variantOptions[selected]) {
        classes.push(variantOptions[selected]);
      }
    }

    for (const cv of compoundVariants) {
      const { class: cvClass, className: cvClassName, ...conditions } = cv;
      const matches = Object.entries(conditions).every(([k, v]) => resolved[k] === v);
      if (matches) {
        if (cvClass) classes.push(cvClass);
        if (cvClassName) classes.push(cvClassName);
      }
    }

    if (props?.class) classes.push(props.class);
    if (props?.className) classes.push(props.className);
    return classes.filter(Boolean).join(' ');
  };
}
