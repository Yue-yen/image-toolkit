export function toolButton(label, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button secondary';
  button.textContent = label;
  if (onClick) button.addEventListener('click', onClick);
  return button;
}

export function advancedSettings(...children) {
  const details = document.createElement('details');
  details.className = 'editor-advanced';
  const summary = document.createElement('summary');
  summary.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h6m4 0h6M4 12h10m4 0h2M4 18h2m4 0h10M10 4v4m4 2v4m-8 2v4"/></svg>';
  summary.append('進階設定');
  details.append(summary, ...children);
  return details;
}

const positions = [
  ['top-left', '左上', '↖'],
  ['top', '上', '↑'],
  ['top-right', '右上', '↗'],
  ['left', '左', '←'],
  ['center', '置中', '●'],
  ['right', '右', '→'],
  ['bottom-left', '左下', '↙'],
  ['bottom', '下', '↓'],
  ['bottom-right', '右下', '↘'],
];

export function positionPicker(initialValue, onChange) {
  const element = document.createElement('div');
  const label = document.createElement('p');
  label.className = 'group-label';
  label.textContent = '定位';
  const grid = document.createElement('div');
  grid.className = 'positions';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', '定位');
  const buttons = positions.map(([value, name, symbol]) => {
    const button = toolButton(symbol, () => onChange(value));
    button.classList.add('editor-position-button');
    button.title = name;
    button.setAttribute('aria-label', name);
    return button;
  });
  grid.append(...buttons);
  element.append(label, grid);
  select(initialValue);
  return { element, select };

  function select(value) {
    buttons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(positions[index][0] === value));
    });
  }
}

export function backgroundPicker(value) {
  const select = document.createElement('select');
  select.append(
    new Option('自動（建議）', 'auto'),
    new Option('透明', 'transparent'),
    new Option('白色', 'white'),
    new Option('黑色', 'black'),
    new Option('自訂', 'custom'),
  );
  select.value = value;
  return select;
}
