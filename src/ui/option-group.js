export function radioGroup(label, name) {
  const group = document.createElement('fieldset');
  group.className = 'option-group';
  group.dataset.name = name;
  const legend = document.createElement('legend');
  legend.textContent = label;
  group.append(legend, document.createElement('div'));
  return group;
}

export function setRadioOptions(group, options, selected) {
  group.lastElementChild.replaceChildren(...options.map(([value, text]) => {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = group.dataset.name;
    input.value = value;
    input.checked = value === selected;
    const label = document.createElement('label');
    const caption = document.createElement('span');
    caption.textContent = text;
    label.append(input, caption);
    return label;
  }));
}

export function selectRadio(group, value) {
  for (const input of group.querySelectorAll('input')) input.checked = input.value === value;
}

export function collapseExtraOptions(group, visibleCount) {
  const moreRatios = document.createElement('details');
  moreRatios.className = 'more-options';
  const moreSummary = document.createElement('summary');
  moreSummary.textContent = '更多比例';
  const extraRatios = document.createElement('div');
  extraRatios.className = 'more-option-grid';
  extraRatios.append(...Array.from(group.lastElementChild.children).slice(visibleCount));
  moreRatios.append(moreSummary, extraRatios);
  group.append(moreRatios);
  return moreRatios;
}
