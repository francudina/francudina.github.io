// Shared by the browser and mail worker. IDs, labels and scopes are authoritative.
export const catalog = [
  { id: 'custom-lab-stand', kind: 'service', collection: 'laboratory_stands', name: 'Custom laboratory stand', subtitle: 'Your equipment. Your stand.', scope: 'Custom stand design for lab equipment or glassware. Share the equipment, dimensions, intended use and required positions. Modeling, prototype tests and file rights are agreed in the quote.', status: 'quote' },
  { id: 'lab-flask-stand', kind: 'service', collection: 'laboratory_stands', name: 'Laboratory flask stand', subtitle: 'Six positions, two arrangements', image: '/assets/lab-stands/flask-stand-olive.jpg', scope: 'Custom-fit inquiry based on the built six-position flask stand, for upright use and inverted drying. Glassware dimensions, modeling scope and prototype tests are agreed in the quote.', status: 'quote' },
  { id: 'lab-flask-tube-stand', kind: 'service', collection: 'laboratory_stands', name: 'Laboratory flask + test tube stand', subtitle: 'Six aligned positions', image: '/assets/lab-stands/flask-tube-stand-olive.jpg', scope: 'Custom-fit inquiry based on the built two-level flask and test tube stand. Upper holes keep tubes positioned with the flasks below. Equipment dimensions, modeling scope and prototype tests are agreed in the quote.', status: 'quote' },
  { id: 'lab-funnel-stand', kind: 'service', collection: 'laboratory_stands', name: 'Laboratory funnel stand', subtitle: 'Three notched positions', image: '/assets/lab-stands/funnel-stand-olive.jpg', scope: 'Custom-fit inquiry based on the built three-position funnel stand. Glassware fit, outlet clearance, modeling scope and prototype tests are agreed in the quote.', status: 'quote' },
  { id: 'model-sprint', kind: 'service', name: 'Model sprint', subtitle: 'Give your idea a shape', scope: 'One concept, a 3D model, two revision rounds and agreed digital exports. No printed prototype.', status: 'quote' },
  { id: 'prototype-loop', kind: 'service', name: 'Prototype loop', subtitle: 'Make. Test. Refine.', scope: 'One model, two design-and-test cycles, up to two test prints and a refined digital model. Print size, material and delivery agreed in the quote.', status: 'quote' },
  { id: 'design-partner', kind: 'service', name: 'Design partner', subtitle: 'Room for the next iteration', scope: 'Four focused design cycles, with review checkpoints, agreed prototype tests and documented digital handoff. Print scope agreed in the quote.', status: 'quote' },
  { id: 'lamp-01', kind: 'product', name: 'Lamp 01', subtitle: 'A softer mood.', image: '/assets/lamps/lamp01/matcha-beige/web/1-600.webp', description: 'Our first table lamp. Register to hear when it launches.', status: 'coming-soon' }
];

export const storageKey = 'nioquant.inquiry.v1';

export function normalizeSelection(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  return input.slice(0, 30).flatMap(value => {
    if (!value || typeof value !== 'object') return [];
    const item = catalog.find(item => item.id === value.id);
    if (!item || seen.has(item.id)) return [];
    seen.add(item.id);
    return [{ id: item.id }];
  });
}

export function selectionLines(selection) {
  return normalizeSelection(selection).map((selected, index) => {
    const item = catalog.find(item => item.id === selected.id);
    const detail = item.kind === 'service' ? item.scope : 'Launch notification interest. Not yet available; no order, payment or reservation.';
    return `${index + 1}. ${item.name} [${item.id}]\n   ${detail}`;
  }).join('\n\n');
}
