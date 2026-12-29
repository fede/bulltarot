import { randomLcg, range } from "d3";
import { useEffect, useRef } from "react";

const random = randomLcg(42);
const stars = range(510).map(() => ({
  x: random() * 1440, y: random() * 900, r: random() ** 4 * 1.6 + 0.4,
}));

// Domain-warped value noise: the two moving fields bend the mist into wisps.
const fragment = `
precision highp float;
uniform vec2 size;
uniform float time;
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx)*.1031);
  p3 += dot(p3, p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float cloud(vec2 p) {
  float v=0., a=.5;
  for(int i=0;i<6;i++) {
    v+=a*noise(p);
    p=mat2(1.6,-1.3,1.3,1.6)*p+13.;
    a*=.51;
  }
  return v;
}
void main() {
  vec2 uv=gl_FragCoord.xy/size;
  vec2 p=uv*vec2(size.x/size.y,1.)*3.1;
  float t=time*.019;
  vec2 warp=vec2(cloud(p+t),cloud(p+7.-t));
  float f=cloud(p+warp*2.7+t*.4);
  float band=exp(-6.*abs(uv.y-.18-.62*uv.x+.31*(warp.x-.5)));
  float halo=exp(-7.*dot(uv-vec2(.72,.5),uv-vec2(.72,.5)));
  float glow=pow(f,3.)*(band*1.6+halo+.19);
  vec3 col=vec3(.012,.036,.055)+vec3(.018,.083,.11)*halo;
  col+=vec3(.065,.40,.42)*glow+vec3(.23,.24,.17)*pow(glow,3.);
  gl_FragColor=vec4(col,1.);
}`;

function paintSky(canvas: HTMLCanvasElement, paused: boolean) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return;
  const program = gl.createProgram()!;
  function attach(type: number, source: string) {
    const shader = gl!.createShader(type)!;
    gl!.shaderSource(shader, source);
    gl!.compileShader(shader);
    gl!.attachShader(program, shader);
    gl!.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, "attribute vec2 pos; void main(){gl_Position=vec4(pos,0.,1.);}");
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, "pos");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  const size = gl.getUniformLocation(program, "size");
  const time = gl.getUniformLocation(program, "time");
  let frame = 0, last = -Infinity;
  function draw(now: number) {
    if (now - last >= 50) {
      last = now;
      gl!.uniform1f(time, paused ? 0 : now / 1000);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }
    if (!paused) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const scale = Math.min(.6, 680 / Math.max(innerWidth, innerHeight));
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.uniform2f(size, canvas.width, canvas.height);
    last = -Infinity;
    if (paused) draw(0);
  }
  resize();
  if (!paused) draw(performance.now());
  window.addEventListener("resize", resize);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  };
}

export function Sky({ paused }: { paused: boolean | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (paused !== null) return paintSky(canvas.current!, paused);
  }, [paused]);
  return (
    <div className="sky" aria-hidden="true">
      <canvas ref={canvas} />
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        {stars.map(({ x, y, r }, i) => (
          <circle key={i} cx={x} cy={y} r={r} opacity={.24 + i % 6 * .1}
            fill={i % 3 ? "#aad6d7" : "#ffda8b"} />
        ))}
        {stars.slice(0, 28).map(({x,y}, i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${.45 + i % 5 * .2})`}>
            <path className="glint" style={{ animationDelay: `${-i*.7}s` }}
              fill="#ffe4a9" d="M0 -9 Q.7 -.6 6 0 Q.7 .6 0 9 Q-.7 .6 -6 0 Q-.7 -.6 0 -9"/>
          </g>
        ))}
      </svg>
    </div>
  );
}
