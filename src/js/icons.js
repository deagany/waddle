/* Icon components. One stroke style (24 x 24, 1.9 px, round caps and joins) and one mountain.
   MapMountainIcon: a single rounded peak with a geometric snowcap. The same path data draws the inline SVG
   (navigation, lists, headers) and the canvas marker on the map, so they cannot drift apart. */
(function (SA) {
  const BODY = 'M10.3 5.2 3 17.9C2.2 19.3 3.2 21 4.8 21H19.2C20.8 21 21.8 19.3 21 17.9L13.7 5.2C12.9 3.9 11.1 3.9 10.3 5.2Z';
  const CAP = 'M10.3 5.2 7.1 10.8Q8.4 12.7 9.8 11.7 11.1 10.6 12 10.6 12.9 10.6 14.2 11.7 15.6 12.7 16.9 10.8L13.7 5.2C12.9 3.9 11.1 3.9 10.3 5.2Z';
  const P = {
    mountain: `<path d="${BODY}"/><path d="M7.1 10.8Q8.4 12.7 9.8 11.7 11.1 10.6 12 10.6 12.9 10.6 14.2 11.7 15.6 12.7 16.9 10.8"/>`,
    map: '<path d="M9 5.2 4.6 6.9A1 1 0 0 0 4 7.8V18a.8.8 0 0 0 1.1.7L9 17.2l6 1.8 4.4-1.7a1 1 0 0 0 .6-.9V6.200a.8.8 0 0 0-1.100-.7L15 7z"/><path d="M9 5.200v12M15 7v12"/>',
    flake: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9"/><path d="M9.800 4.600 12 6.600l2.200-2M9.800 19.400l2.200-2 2.200 2M4.600 11l2.500-1.300L6.800 7M19.400 13l-2.500 1.300.300 2.700M19.400 11l-2.500-1.300.300-2.700M4.600 13l2.500 1.300-.300 2.700"/>',
    compare: '<rect x="3.500" y="5" width="7" height="14" rx="2.200"/><rect x="13.500" y="5" width="7" height="14" rx="2.200"/>',
    star: '<path d="M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700L12 16.800l-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
    search: '<circle cx="11" cy="11" r="6.500"/><path d="M20 20l-4.200-4.200"/>', x: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
    filter: '<path d="M4 7.500h16M7 12h10M10 16.500h4"/>', down: '<path d="M7 10l5 5 5-5"/>', up: '<path d="M7 14l5-5 5 5"/>', left: '<path d="M14 7l-5 5 5 5"/>', right: '<path d="M10 7l5 5-5 5"/>',
    dots: '<circle cx="5.500" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.500" cy="12" r="1"/>', bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500a2.200 2.200 0 0 0 4 0"/>',
    locate: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="1.500"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>', globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',
    list: '<path d="M9 7h11M9 12h11M9 17h11M4.500 7h.01M4.500 12h.01M4.500 17h.01"/>', pin: '<path d="M12 21c4.500-4.600 6.500-7.800 6.500-10.700a6.500 6.500 0 0 0-13 0C5.500 13.200 7.500 16.400 12 21z"/><circle cx="12" cy="10.300" r="2.200"/>', home: '<path d="M4 11.500l8-7 8 7M6.500 10v9.500h11V10"/>',
    depth: '<path d="M4 20h16M7 16.500h10M9 13h6M12 3.500v6M9.500 7l2.500 2.500L14.500 7"/>', temp: '<path d="M10 13.500V6a2 2 0 0 1 4 0v7.500a4 4 0 1 1-4 0z"/><path d="M12 10v6.500"/>', wind: '<path d="M3.500 9.500h11a2.500 2.500 0 1 0-2.300-3.500M3.500 13.500h14a2.500 2.500 0 1 1-2.300 3.500M3.500 17.500h6"/>',
    quality: '<path d="M12 3.500l7.500 5.500-2.900 9H7.400L4.500 9z"/><path d="M4.500 9h15M12 3.500L9 9l3 9 3-9z"/>', score: '<path d="M4.500 17a8.500 8.500 0 1 1 15 0"/><path d="M12 14l3.500-4.500"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.800M12 19.200V21M3 12h1.800M19.200 12H21M5.600 5.600l1.300 1.300M17.100 17.100l1.300 1.300M18.400 5.600l-1.300 1.300M6.900 17.100l-1.300 1.300"/>', moon: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>',
    cloud: '<path d="M7 18.500a4 4 0 0 1-.4-8A5.500 5.500 0 0 1 17.200 10 4.300 4.300 0 0 1 17 18.500z"/>', partly: '<path d="M8 19a3.500 3.500 0 0 1-.3-7A4.800 4.800 0 0 1 17 11.600a3.700 3.700 0 0 1 0 7.400z"/><path d="M6.200 8.800a3.800 3.800 0 0 1 6.300-2.300M9 2.800v1M3.300 5.500l.8.700"/>',
    snow: '<path d="M7 14.500a4 4 0 0 1-.4-8A5.500 5.500 0 0 1 17.200 6 4.300 4.300 0 0 1 17 14.500z"/><path d="M8 18.200h.01M12 18.200h.01M16 18.200h.01M10 21h.01M14 21h.01"/>', rain: '<path d="M7 14.500a4 4 0 0 1-.4-8A5.500 5.500 0 0 1 17.200 6 4.300 4.300 0 0 1 17 14.500z"/><path d="M8.500 17.500l-.8 2.500M12.500 17.500l-.8 2.500M16.500 17.500l-.8 2.500"/>', fog: '<path d="M4 8h13M7 12h13M4 16h12"/>',
    warn: '<path d="M12 4l9 15.500H3z"/><path d="M12 10v4.300M12 17v.1"/>', info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 7.800v.1"/>', plus: '<path d="M12 5.500v13M5.500 12h13"/>', check: '<path d="M5.500 12.500l4.300 4.300 8.700-9.300"/>', play: '<path d="M8.500 5.500v13l10-6.500z"/>', pause: '<path d="M8.500 6v12M15.500 6v12"/>', share: '<path d="M12 15V4M8 7.500L12 4l4 3.500M5.500 12v7.500h13V12"/>', save: '<path d="M7 4h10v16l-5-3.800L7 20z"/>',
  };
  SA.icon = (n, cls) => `<svg class="i ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
  SA.MapMountainIcon = { viewBox: 24, body: BODY, cap: CAP, svg: () => `<svg class="mtn" viewBox="0 0 24 24" aria-hidden="true"><path class="b" d="${BODY}"/><path class="c" d="${CAP}"/></svg>` };
  // weather icon for a WMO code
  SA.wxIcon = function (code, day) {
    const n = code == null ? 'info' : code <= 1 ? (day === 0 ? 'moon' : 'sun') : code === 2 ? 'partly' : code === 3 ? 'cloud' : code === 45 || code === 48 ? 'fog' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : 'rain';
    const t = { info: 'No weather code', moon: 'Clear night', sun: 'Clear', partly: 'Partly cloudy', cloud: 'Cloudy', fog: 'Fog', snow: 'Snow', rain: 'Rain' }[n];
    return SA.icon(n).replace('aria-hidden="true"', `role="img" aria-label="${t}"`);
  };
  // <span data-i="star"></span> placeholders in the markup
  SA.hydrateIcons = root => root.querySelectorAll('[data-i]').forEach(e => { const n = e.dataset.i; e.outerHTML = n === 'mtn' ? SA.MapMountainIcon.svg() : SA.icon(n, e.className); });
  SA.hydrateIcons(document);
})(window.SA = window.SA || {});
