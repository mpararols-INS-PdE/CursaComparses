// Geometria de la volta a la plaça, sense res del navegador.
//
// El recorregut és un rectangle amb les cantonades arrodonides, com el carrer
// que envolta la plaça major. Aquí només hi ha càlculs: donada una distància
// recorreguda, on és la figura i cap a on mira. Així es pot provar amb Node.
//
// La volta comença al mig del costat de baix (la sortida) i va en sentit
// contrari a les agulles del rellotge, com el ball de passada: cap a la dreta,
// amunt, cap a l'esquerra i avall.
//
// Els trams es descriuen en el sentit de les agulles, que és el natural dels
// angles a la pantalla, i pointAt recorre la llista al revés.

// Crea el recorregut per a una plaça d'una mida concreta, en píxels.
//   width, height  mida de la zona de la plaça
//   inset          distància entre la vora de la zona i el centre del carrer
//   radius         radi de les cantonades
export function createTrack(width, height, inset, radius) {
  const left = inset;
  const right = width - inset;
  const top = inset;
  const bottom = height - inset;
  const r = Math.max(0, Math.min(radius, (right - left) / 2, (bottom - top) / 2));
  const middle = width / 2;
  const quarterArc = (Math.PI * r) / 2;

  // Cada tram és un segment recte o un quart de cercle. Els arcs guarden el
  // centre i l'angle inicial; els angles creixen en el sentit de les agulles
  // del rellotge perquè a la pantalla l'eix vertical va cap avall.
  const segments = [
    line([middle, bottom], [left + r, bottom]),
    arc([left + r, bottom - r], 90),
    line([left, bottom - r], [left, top + r]),
    arc([left + r, top + r], 180),
    line([left + r, top], [right - r, top]),
    arc([right - r, top + r], 270),
    line([right, top + r], [right, bottom - r]),
    arc([right - r, bottom - r], 0),
    line([right - r, bottom], [middle, bottom]),
  ];

  function line(from, to) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return {
      length,
      at(distance) {
        const t = length === 0 ? 0 : distance / length;
        const dx = to[0] - from[0];
        const dy = to[1] - from[1];
        const unit = [dx / (length || 1), dy / (length || 1)];
        // La normal apunta cap a fora de la plaça: girem la direcció 90° a l'esquerra.
        // L'avanç és la direcció contrària a la del tram, perquè la volta va a l'inrevés.
        return { x: from[0] + dx * t, y: from[1] + dy * t, normal: [unit[1], -unit[0]], heading: [-unit[0], -unit[1]] };
      },
    };
  }

  function arc(center, startDegrees) {
    return {
      length: quarterArc,
      at(distance) {
        const angle = ((startDegrees * Math.PI) / 180) + (r === 0 ? 0 : distance / r);
        const normal = [Math.cos(angle), Math.sin(angle)];
        // La tangent en el sentit de les agulles és (-sin, cos); l'avanç real és la contrària.
        const heading = [Math.sin(angle), -Math.cos(angle)];
        return { x: center[0] + r * normal[0], y: center[1] + r * normal[1], normal, heading };
      },
    };
  }

  const length = segments.reduce((sum, segment) => sum + segment.length, 0);

  // Punt del recorregut a una distància qualsevol, avançant en sentit contrari
  // a les agulles del rellotge. Les distàncies de més d'una volta, o
  // negatives, es converteixen a la volta corresponent.
  function pointAt(distance) {
    let rest = (((length - distance) % length) + length) % length;
    for (const segment of segments) {
      if (rest <= segment.length) return segment.at(rest);
      rest -= segment.length;
    }
    return segments.at(-1).at(segments.at(-1).length);
  }

  // El mateix recorregut en format de camí SVG, per dibuixar el carrer.
  const pathData = [
    `M ${middle} ${bottom}`,
    `H ${left + r}`,
    `A ${r} ${r} 0 0 1 ${left} ${bottom - r}`,
    `V ${top + r}`,
    `A ${r} ${r} 0 0 1 ${left + r} ${top}`,
    `H ${right - r}`,
    `A ${r} ${r} 0 0 1 ${right} ${top + r}`,
    `V ${bottom - r}`,
    `A ${r} ${r} 0 0 1 ${right - r} ${bottom}`,
    'Z',
  ].join(' ');

  return { length, pointAt, pathData, bounds: { left, right, top, bottom } };
}
