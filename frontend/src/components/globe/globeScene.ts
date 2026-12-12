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
import { CATEGORY_META, countAsOf } from '@atlas/shared';
import type { LocationStat } from '@atlas/shared';
import { LAND_DOTS } from './landDots';

export interface GlobePalette {
  readonly dot: string;
  readonly occluder: string;
  readonly glow: string;
  readonly arc: string;
  readonly dark: boolean;
}

export const GLOBE_RADIUS = 1;
export const ARC_SEGMENTS = 64;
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

/** Sphere positions for the generated land dots, which are stored as lat/lng in tenths of a degree. */
function landDotPositions(radius: number): Float32Array {
  const positions = new Float32Array((LAND_DOTS.length / 2) * 3);
  for (let i = 0; i < LAND_DOTS.length; i += 2) {
    latLngToVector(LAND_DOTS[i]! / 10, LAND_DOTS[i + 1]! / 10, radius).toArray(positions, (i / 2) * 3);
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

/** Mutable animation state of a marker: how many milestones are drawn now versus where it is easing to. */
export interface MarkerDisplay {
  /** Milestone count currently drawn; eases toward `target` so spikes grow and shrink smoothly. */
  count: number;
  target: number;
  /** 1 right after the city appears on the map, decaying to 0; drives the arrival flash. */
  flash: number;
}

export interface Marker {
  readonly location: LocationStat;
  readonly group: Group;
  readonly spike: Mesh;
  readonly cap: Mesh;
  readonly hit: Mesh;
  readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  readonly phase: number;
  readonly maxCount: number;
  readonly display: MarkerDisplay;
}

const SPIKE_BASE = 0.08;
const SPIKE_RANGE = 0.32;
/** Below this drawn count a city is treated as not yet on the map. */
const VISIBLE_THRESHOLD = 0.05;

export function spikeHeight(count: number, maxCount: number): number {
  return SPIKE_BASE + (count / maxCount) * SPIKE_RANGE;
}

/** Sizes and shows or hides a marker for the milestone count currently drawn. */
function applyMarkerLevel(marker: Marker): void {
  const { count } = marker.display;
  const { lat, lng } = marker.location;
  marker.group.visible = count > VISIBLE_THRESHOLD;
  if (!marker.group.visible) return;
  const height = spikeHeight(count, marker.maxCount);
  marker.spike.scale.y = height;
  marker.cap.position.copy(latLngToVector(lat, lng, GLOBE_RADIUS + height));
  marker.hit.position.copy(latLngToVector(lat, lng, GLOBE_RADIUS + height / 2));
}

function createMarker(location: LocationStat, maxCount: number, index: number): { group: Group; marker: Marker } {
  const group = new Group();
  const color = new Color(CATEGORY_META[location.dominantCategory].color);
  const surface = latLngToVector(location.lat, location.lng);
  const normal = surface.clone().normalize();

  // Unit-height spike scaled to the drawn count, so the time-lapse can resize it without rebuilding geometry.
  const spikeGeometry = new CylinderGeometry(0.0055, 0.0055, 1, 6);
  spikeGeometry.translate(0, 0.5, 0);
  const spike = new Mesh(spikeGeometry, new MeshBasicMaterial({ color }));
  spike.position.copy(surface);
  spike.quaternion.copy(new Quaternion().setFromUnitVectors(UP, normal));

  const cap = new Mesh(new SphereGeometry(0.016, 12, 12), new MeshBasicMaterial({ color }));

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

  group.add(spike, cap, ring, hit);
  const marker: Marker = {
    location,
    group,
    spike,
    cap,
    hit,
    ring,
    phase: index * 0.7,
    maxCount,
    display: { count: location.count, target: location.count, flash: 0 },
  };
  applyMarkerLevel(marker);
  return { group, marker };
}

export interface Arc {
  readonly line: Line<BufferGeometry, LineBasicMaterial>;
  readonly offset: number;
  readonly from: LocationStat;
  readonly to: LocationStat;
}

function createArc(from: LocationStat, to: LocationStat, color: string, offset: number): Arc {
  const start = latLngToVector(from.lat, from.lng);
  const end = latLngToVector(to.lat, to.lng);
  const lift = 1 + start.distanceTo(end) * 0.45;
  const mid = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(GLOBE_RADIUS * lift);
  const points = new QuadraticBezierCurve3(start, mid, end).getPoints(ARC_SEGMENTS);
  const geometry = new BufferGeometry().setFromPoints(points);
  const material = new LineBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false });
  return { line: new Line(geometry, material), offset, from, to };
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
  /**
   * Shows the atlas as of a year (null = everything). Cities appear, with an arrival flash, once their first
   * milestone is reached; spikes grow with the cumulative count. Pass `immediate` to skip the easing.
   */
  setYear(year: number | null, immediate?: boolean): void;
  /** Advances marker easing by one frame. Returns true while anything is still moving. */
  stepMarkers(): boolean;
  dispose(): void;
}

const EASE = 0.14;
const FLASH_DECAY = 0.018;
const SNAP_DISTANCE = 0.01;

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
  dotGeometry.setAttribute('position', new Float32BufferAttribute(landDotPositions(GLOBE_RADIUS), 3));
  const dotMaterial = new PointsMaterial({ size: 0.021, sizeAttenuation: true, transparent: true, opacity: 0.95 });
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

  function setYear(year: number | null, immediate = false): void {
    markers.forEach((marker) => {
      const target = year === null ? marker.location.count : countAsOf(marker.location, year);
      const arriving = marker.display.target <= 0 && target > 0 && year !== null;
      Object.assign(marker.display, { target, flash: arriving && !immediate ? 1 : marker.display.flash });
      if (immediate) {
        marker.display.count = target;
        marker.display.flash = 0;
        applyMarkerLevel(marker);
      }
    });
    arcs.forEach((arc) => {
      arc.line.visible =
        year === null || (countAsOf(arc.from, year) > 0 && countAsOf(arc.to, year) > 0);
    });
  }

  function stepMarkers(): boolean {
    let moving = false;
    markers.forEach((marker) => {
      const { display } = marker;
      const distance = display.target - display.count;
      if (Math.abs(distance) > SNAP_DISTANCE) {
        // A city that is arriving starts from nothing so its spike visibly rises out of the surface.
        display.count += distance * EASE;
        moving = true;
      } else if (display.count !== display.target) {
        display.count = display.target;
      }
      display.flash = Math.max(0, display.flash - FLASH_DECAY);
      moving = moving || display.flash > 0;
      applyMarkerLevel(marker);
    });
    return moving;
  }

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

  return { renderer, scene, camera, globe, markers, arcs, applyPalette, setYear, stepMarkers, dispose };
}
