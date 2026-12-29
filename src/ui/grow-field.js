/**
 * A text field that grows with what is typed: long names and tastes go on to a new line instead of running off to the side.
 * `submit` makes Enter finish the field instead of breaking the line. textContent only.
 */
export function growField({ value = '', placeholder = '', label = placeholder, rows = 1, onInput, submit } = {}) {
  const field = document.createElement('textarea');
  field.className = 'text_pole ku-grow';
  field.rows = rows;
  field.value = value;
  field.placeholder = placeholder;
  field.setAttribute('aria-label', label);
  const fit = () => {
    if (!field.isConnected || !field.scrollHeight) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight + 2}px`;
  };
  field.addEventListener('input', () => { onInput?.(field.value); fit(); });
  if (submit) field.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); submit(); } });
  (globalThis.requestAnimationFrame ?? setTimeout)(fit);
  return field;
}
