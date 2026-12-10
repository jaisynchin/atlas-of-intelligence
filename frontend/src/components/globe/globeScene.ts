import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  QuadraticBezierCurve3,
  Quaternion,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { CATEGORY_META } from '@atlas/shared';
import type { LocationStat } from '@atlas/shared';

export interface GlobePalette {
  readonly dot: string;
  readonly occluder: string;
  readonly glow: string;
  readonly arc: string;
  readonly dark: boolean;
}

export const GLOBE_RADIUS = 1;
export const ARC_SEGMENTS = 64;
const DOT_COUNT = 2800;
const UP = new Vector3(0, 1, 0);

/** Converts geographic coordinates to a point on the sphere (three.js axes). */
export function latLngToVector(lat: number, lng: number, radius = GLOBE_RADIUS): Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return new Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

/** Y rotation that brings a longitude to face the camera. */
export function rotationForLongitude(lng: number): number {
  return (-(lng + 90) * Math.PI) / 180;
}

function fibonacciSphere(count: number, radius: number): Float32Array {
  const positions = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = golden * i;
    positions.set([Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius], i * 3);
  }
  return positions;
}

function createAtmosphere(color: string): Mesh<SphereGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) }, uOpacity: { value: 0.5 } },
    vertexShader: `varying vec3 vNormal;
      void main() { vNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vNormal;
      void main() { float i = pow(max(0.0, 0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0))), 2.5); gl_FragColor = vec4(uColor, clamp(i, 0.0, 1.0) * uOpacity); }`,
    side: BackSide,
    transparent: true,
    depthWrite: false,
  });
  return new Mesh(new SphereGeometry(GLOBE_RADIUS * 1.12, 48, 48), material);
}

export interface Marker {
  readonly location: LocationStat;
  readonly hit: Mesh;
  readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  readonly phase: number;
}

function createMarker(location: LocationStat, maxCount: number, index: number): { group: Group; marker: Marker } {
  const group = new Group();
  const color = new Color(CATEGORY_META[location.dominantCategory].color);
  const surface = latLngToVector(location.lat, location.lng);
  const normal = surface.clone().normalize();

  const height = 0.08 + (location.count / maxCount) * 0.32;
  const spikeGeometry = new CylinderGeometry(0.0055, 0.0055, height, 6);
  spikeGeometry.translate(0, height / 2, 0);
  const spike = new Mesh(spikeGeometry, new MeshBasicMaterial({ color }));
  spike.position.copy(surface);
  spike.quaternion.copy(new Quaternion().setFromUnitVectors(UP, normal));

  const cap = new Mesh(new SphereGeometry(0.016, 12, 12), new MeshBasicMaterial({ color }));
  cap.position.copy(latLngToVector(location.lat, location.lng, GLOBE_RADIUS + height));

  const ring = new Mesh(
    new RingGeometry(0.02, 0.028, 32),
    new MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  ring.position.copy(latLngToVector(location.lat, location.lng, GLOBE_RADIUS + 0.003));
  ring.lookAt(normal.clone().multiplyScalar(2));

  const hit = new Mesh(
    new SphereGeometry(0.075, 8, 8),
    new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  hit.position.copy(latLngToVector(location.lat, location.lng, GLOBE_RADIUS + height / 2));

  group.add(spike, cap, ring, hit);
  return { group, marker: { location, hit, ring, phase: index * 0.7 } };
}

export interface Arc {
  readonly line: Line<BufferGeometry, LineBasicMaterial>;
  readonly offset: number;
}

function createArc(from: LocationStat, to: LocationStat, color: string, offset: number): Arc {
  const start = latLngToVector(from.lat, from.lng);
  const end = latLngToVector(to.lat, to.lng);
  const lift = 1 + start.distanceTo(end) * 0.45;
  const mid = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(GLOBE_RADIUS * lift);
  const points = new QuadraticBezierCurve3(start, mid, end).getPoints(ARC_SEGMENTS);
  const geometry = new BufferGeometry().setFromPoints(points);
  const material = new LineBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false });
  return { line: new Line(geometry, material), offset };
}

const GRATICULE_STEP = 30;

/** Faint latitude/longitude lines that give the dotted sphere a sense of orientation. */
function createGraticule(material: LineBasicMaterial): Line[] {
  const circle = (fn: (t: number) => Vector3) =>
    new Line(new BufferGeometry().setFromPoints(Array.from({ length: 129 }, (_, i) => fn(i / 128))), material);
  const parallels = [-60, -30, 0, 30, 60].map((lat) => circle((t) => latLngToVector(lat, t * 360 - 180, GLOBE_RADIUS * 1.001)));
  const meridians = Array.from({ length: 360 / GRATICULE_STEP }, (_, i) => i * GRATICULE_STEP - 180).map((lng) =>
    circle((t) => latLngToVector(t * 180 - 90, lng, GLOBE_RADIUS * 1.001)),
  );
  return [...parallels, ...meridians];
}

/** Links cities in the order their first milestone appeared. */
export function chronologicalPairs(locations: readonly LocationStat[]): [LocationStat, LocationStat][] {
  const ordered = [...locations].sort((a, b) => a.firstYear - b.firstYear || b.count - a.count);
  return ordered.slice(1).map((to, i) => [ordered[i]!, to]);
}

export interface GlobeScene {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly globe: Group;
  readonly markers: readonly Marker[];
  readonly arcs: readonly Arc[];
  applyPalette(palette: GlobePalette): void;
  dispose(): void;
}

export function createGlobeScene(
  canvas: HTMLCanvasElement,
  locations: readonly LocationStat[],
  palette: GlobePalette,
): GlobeScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 4.1);

  const globe = new Group();
  globe.rotation.set(0.42, rotationForLongitude(-35), 0);
  scene.add(globe);

  const dotGeometry = new BufferGeometry();
  dotGeometry.setAttribute('position', new Float32BufferAttribute(fibonacciSphere(DOT_COUNT, GLOBE_RADIUS), 3));
  const dotMaterial = new PointsMaterial({ size: 0.016, sizeAttenuation: true, transparent: true, opacity: 0.9 });
  const occluderMaterial = new MeshBasicMaterial();
  const graticuleMaterial = new LineBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false });
  createGraticule(graticuleMaterial).forEach((line) => globe.add(line));
  const atmosphere = createAtmosphere(palette.glow);
  globe.add(
    new Mesh(new SphereGeometry(GLOBE_RADIUS * 0.992, 64, 64), occluderMaterial),
    new Points(dotGeometry, dotMaterial),
  );
  scene.add(atmosphere);

  const maxCount = Math.max(1, ...locations.map((l) => l.count));
  const markers = locations.map((location, i) => {
    const { group, marker } = createMarker(location, maxCount, i);
    globe.add(group);
    return marker;
  });

  const arcs = chronologicalPairs(locations).map(([from, to], i) => {
    const arc = createArc(from, to, palette.arc, i * 0.37);
    globe.add(arc.line);
    return arc;
  });

  function applyPalette(next: GlobePalette): void {
    dotMaterial.color.set(next.dot);
    occluderMaterial.color.set(next.occluder);
    atmosphere.material.uniforms.uColor!.value = new Color(next.glow);
    atmosphere.material.blending = next.dark ? AdditiveBlending : NormalBlending;
    atmosphere.material.uniforms.uOpacity!.value = next.dark ? 0.22 : 0.14;
    graticuleMaterial.color.set(next.dot);
    arcs.forEach((arc) => arc.line.material.color.set(next.arc));
  }
  applyPalette(palette);

  function dispose(): void {
    scene.traverse((object) => {
      const mesh = object as Partial<Mesh>;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    });
    renderer.dispose();
  }

  return { renderer, scene, camera, globe, markers, arcs, applyPalette, dispose };
}
