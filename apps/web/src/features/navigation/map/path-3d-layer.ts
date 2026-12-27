import type { CustomLayerInterface } from 'maplibre-gl';
import { mercatorPerMeter } from '../models/mercator';
import { FLOATS_PER_VERTEX, type PathMesh } from '../models/path-3d-mesh';
import { GROUND_TOLERANCE } from '../models/ground';
import { depthNearer, meshMatrix, type SceneFrame } from '../models/scene-projection';

/** Red, green and blue, 0 to 1. */
export type Rgb = readonly [number, number, number];

/** What the layer draws, read on every frame. */
export interface Path3dLayerInput {
  readonly mesh: PathMesh;
  readonly color: Rgb;
}

/** The map's camera at the frame being drawn, as the scene knows it. */
export type SceneCamera = Omit<SceneFrame, 'matrix' | 'zPerMeter'> & {
  readonly latitude: number;
  readonly exaggeration: number;
  /** Terrain is drawn: it may cover the path. */
  readonly terrain: boolean;
};

export interface Path3dLayer extends CustomLayerInterface {
  /** Camera of the last frame drawn, for the overlay above it; `null` before the first one. */
  frame(): SceneFrame | null;
}

/** Width of the ribbon where the camera looks, and the least it keeps in the distance. */
const RIBBON_HALF_WIDTH_PX = 4.5;
const RIBBON_MIN_HALF_WIDTH_PX = 1.5;
/**
 * A sight line falls at 30° at the shallowest, so it runs through twice the depth of ground that
 * `GROUND_TOLERANCE` lets the path lie under.
 */
const TOLERANCE_ALONG_SIGHT_M = 2 * GROUND_TOLERANCE;
const MAX_NEARER_SHARE = 0.25;
const CURTAIN_ALPHA = { ground: 0.12, path: 0.45 } as const;

const VERTEX = `#version 300 es
uniform mat4 u_matrix;
uniform vec2 u_half_width; // Mercator units: at the camera's target, and per unit of w
uniform float u_nearer; // added to clip z, for the depth test only
in vec3 a_position;
in vec2 a_side;
in float a_edge;
out float v_edge;
void main() {
  float w = dot(vec4(u_matrix[0][3], u_matrix[1][3], u_matrix[2][3], u_matrix[3][3]),
                vec4(a_position, 1.0));
  float half_width = max(u_half_width.x, u_half_width.y * w);
  v_edge = a_edge;
  gl_Position = u_matrix * vec4(a_position.xy + a_side * half_width, a_position.z, 1.0);
  gl_Position.z += u_nearer;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 u_color;
uniform vec2 u_alpha; // at the ground and on the path; the ribbon is opaque with smooth edges
uniform bool u_ribbon;
in float v_edge;
out vec4 color;
void main() {
  float edge = abs(v_edge);
  float alpha = u_ribbon
    ? 1.0 - smoothstep(1.0 - 1.5 * fwidth(v_edge), 1.0, edge)
    : mix(u_alpha.x, u_alpha.y, v_edge);
  color = vec4(u_color * alpha, alpha);
}`;

interface Resources {
  readonly program: WebGLProgram;
  readonly curtain: Strip;
  readonly ribbon: Strip;
}
interface Strip {
  readonly vao: WebGLVertexArrayObject;
  readonly buffer: WebGLBuffer;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) === true ? program : null;
}

function createStrip(gl: WebGL2RenderingContext, program: WebGLProgram): Strip {
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  let offset = 0;
  for (const [name, size] of [
    ['a_position', 3],
    ['a_side', 2],
    ['a_edge', 1],
  ] as const) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, FLOATS_PER_VERTEX * 4, offset);
    offset += size * 4;
  }
  gl.bindVertexArray(null);
  return { vao, buffer };
}

/**
 * The ribbon and curtain of the 3D path as a MapLibre custom layer. The scene hands it new content
 * through `input`; a frame uploads the mesh again only when it is another one.
 */
export function createPath3dLayer(
  input: () => Path3dLayerInput | null,
  camera: () => SceneCamera,
): Path3dLayer {
  let resources: Resources | null = null;
  let uploaded: PathMesh | null = null;
  let drawn: SceneFrame | null = null;

  /** Objects of a lost WebGL context are gone already: `isProgram` is then false. */
  const release = (gl: WebGL2RenderingContext) => {
    if (resources && gl.isProgram(resources.program)) {
      gl.deleteProgram(resources.program);
      for (const { vao, buffer } of [resources.curtain, resources.ribbon]) {
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(buffer);
      }
    }
    resources = null;
    uploaded = null;
  };

  const upload = (gl: WebGL2RenderingContext, mesh: PathMesh, { curtain, ribbon }: Resources) => {
    for (const [strip, data] of [
      [curtain, mesh.curtain],
      [ribbon, mesh.ribbon],
    ] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, strip.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    }
    uploaded = mesh;
  };

  return {
    id: 'path-3d',
    type: 'custom',
    renderingMode: '3d',
    frame: () => drawn,
    // MapLibre calls this again after a style rebuild or a restored context, without `onRemove`.
    onAdd(_map, gl) {
      if (!(gl instanceof WebGL2RenderingContext)) return;
      release(gl);
      const program = createProgram(gl);
      if (program)
        resources = {
          program,
          curtain: createStrip(gl, program),
          ribbon: createStrip(gl, program),
        };
    },
    onRemove(_map, gl) {
      if (gl instanceof WebGL2RenderingContext) release(gl);
    },
    render(gl, { defaultProjectionData }) {
      const { latitude, exaggeration, terrain, ...view } = camera();
      const matrix = Float64Array.from(defaultProjectionData.mainMatrix);
      // The map's own scale: one height for the whole view, from the latitude it looks at.
      const zPerMeter = mercatorPerMeter(latitude) * exaggeration;
      drawn = { ...view, matrix, zPerMeter };
      const content = input();
      if (!(gl instanceof WebGL2RenderingContext) || !resources || !content) return;
      const { mesh, color } = content;
      if (mesh.ribbon.length === 0) return;
      if (uploaded !== mesh) upload(gl, mesh, resources);

      const { program, curtain, ribbon } = resources;
      const uniform = (name: string) => gl.getUniformLocation(program, name);
      gl.useProgram(program);
      gl.disable(gl.CULL_FACE);
      gl.uniform3f(uniform('u_color'), ...color);
      gl.uniform2f(uniform('u_alpha'), CURTAIN_ALPHA.ground, CURTAIN_ALPHA.path);
      gl.uniform2f(
        uniform('u_half_width'),
        RIBBON_HALF_WIDTH_PX * view.pixel,
        (RIBBON_MIN_HALF_WIDTH_PX * view.pixel) / (1.5 * view.height),
      );
      // As a share of the camera's distance, so that it is the same along a whole triangle.
      const share = (TOLERANCE_ALONG_SIGHT_M * zPerMeter) / view.pixel / (1.5 * view.height);
      const nearer = terrain ? depthNearer(matrix, Math.min(share, MAX_NEARER_SHARE)) : 0;
      const draw = (strip: Strip, data: Float32Array, isRibbon: boolean) => {
        gl.uniform1f(uniform('u_nearer'), isRibbon ? nearer : 0);
        gl.uniform1i(uniform('u_ribbon'), isRibbon ? 1 : 0);
        // Only the opaque ribbon hides what is behind it: curtains show through one another.
        gl.depthMask(isRibbon);
        gl.bindVertexArray(strip.vao);
        gl.drawArrays(gl.TRIANGLES, 0, data.length / FLOATS_PER_VERTEX);
      };
      // The world repeats: draw the copies that reach the view (a route may cross 180°).
      const [west, east] = mesh.spanX;
      const first = Math.ceil(view.centerX - 0.5 - east);
      const last = Math.floor(view.centerX + 0.5 - west);
      for (let copy = first; copy <= last; copy += 1) {
        const origin = { x: mesh.origin.x + copy, y: mesh.origin.y };
        gl.uniformMatrix4fv(uniform('u_matrix'), false, meshMatrix(matrix, origin, zPerMeter));
        draw(ribbon, mesh.ribbon, true);
        draw(curtain, mesh.curtain, false);
      }
      gl.bindVertexArray(null);
    },
  };
}
