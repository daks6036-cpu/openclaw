/**
 * The Halo brand mark: a luminous ring with two orbiting sparks, inlined for documents
 * the Gateway serves without the Control UI bundle. The artwork uses `currentColor`,
 * so one copy follows the page's light or dark text color, and SMIL orbits so it
 * animates even in stylesheets-free boot frames.
 */
const haloArtwork = (
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  spark: number,
): string => {
  const ring = [
    `M${cx - outer},${cy} a${outer},${outer} 0 1,0 ${outer * 2},0 a${outer},${outer} 0 1,0 ${-outer * 2},0 Z`,
    `M${cx - inner},${cy} a${inner},${inner} 0 1,0 ${inner * 2},0 a${inner},${inner} 0 1,0 ${-inner * 2},0 Z`,
  ].join(" ");
  const top = cy - outer + spark / 2;
  const bottom = cy + outer - spark / 2;
  return (
    `<path fill-rule="evenodd" d="${ring}" fill="currentColor"/>` +
    `<circle cx="${cx}" cy="${top}" r="${spark}" fill="currentColor">` +
    `<animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="7s" repeatCount="indefinite"/></circle>` +
    `<circle cx="${cx}" cy="${bottom}" r="${spark * 0.7}" fill="currentColor" opacity="0.7">` +
    `<animateTransform attributeName="transform" type="rotate" from="360 ${cx} ${cy}" to="0 ${cx} ${cy}" dur="11s" repeatCount="indefinite"/></circle>`
  );
};

export const openClawWordmarkSvg = `<svg class="wordmark halo-wordmark" role="img" aria-label="Halo" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="15 12 757 142" fill="none"><g fill="currentColor">${haloArtwork(393, 83, 62, 47, 10)}</g></svg>`;

/** Ring-only variant for headers that never showed the mascot lockup. */
export const openClawWordmarkTextSvg = `<svg class="wordmark wordmark-text halo-wordmark" role="img" aria-label="Halo" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="203 12 567 142" fill="none"><g fill="currentColor">${haloArtwork(284, 83, 62, 47, 10)}</g></svg>`;
