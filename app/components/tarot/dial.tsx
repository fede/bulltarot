import { curveLinearClosed, lineRadial, range, scaleLinear } from "d3";
import { getImagePath } from "~/lib/tarot/content";

const angle = scaleLinear([0, 12], [0, Math.PI * 2]);
const polygon = lineRadial<number>().angle(angle).radius(257).curve(curveLinearClosed);
const glyphs = "♈♉♊♋♌♍♎♏♐♑♒♓";

export function Dial() {
  return (
    <svg className="dial" aria-hidden="true" viewBox="-340 -340 680 680"
      fill="none" stroke="currentColor" strokeWidth=".85">
      <g className="orbit">
        {[207, 253, 258, 297, 302, 321].map(r =>
          <circle key={r} r={r} opacity={r === 321 ? .42 : .8} />)}
        {range(180).map(i => <path key={i} transform={`rotate(${i * 2})`}
          d={`M0 -302v-${i % 5 === 0 ? 13 : 5}`} opacity=".85" />)}
        {range(12).map(i => (
          <g key={i} transform={`rotate(${30*i})`}>
            <path d="M0 -257V-297 M0 -245L8 -223L0 -194L-8 -223Z" />
            <circle cy="-277" r="3" fill="currentColor" />
            <text transform="rotate(15)" y="-270" textAnchor="middle"
              fontSize="21" fill="currentColor" stroke="none">{glyphs[i]}</text>
            <path d={polygon([i,i+4,i+8])!} opacity=".08" />
          </g>
        ))}
      </g>
      {range(8).map(i => (
        <g key={i} transform={`rotate(${i*45})`}>
          <circle cy="-321" r="10" fill="#0b222a" />
          <path fill="#ffe5ae" d="M0 -338Q1 -322 10 -321Q1 -320 0 -304Q-1 -320 -10 -321Q-1 -322 0 -338" />
        </g>
      ))}
    </svg>
  );
}

export function Fan() {
  return (
    <div className="fan" aria-hidden="true">
      <Dial />
      <div className="float">
        {[17, 18, 2].map(id => (
          <div className="sample" key={id}>
            <img src={getImagePath(id)} alt="" draggable={false} />
          </div>
        ))}
      </div>
    </div>
  );
}
