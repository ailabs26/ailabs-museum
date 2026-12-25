import { BufferAttribute, BufferGeometry, type LoadingManager } from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MAX_GLB_BYTES } from './glbSchema';

// The JS build shipped with Three uses the same decoder API as the web worker.
// Hermes has neither Web Workers nor WebAssembly. Only the in-memory glTF path is used.
interface Geometry {
  ptr: number;
  num_points(): number;
  num_faces(): number;
}
interface Attribute {
  ptr: number;
  num_components(): number;
}
interface Status { ok(): boolean }
interface Decoder {
  GetEncodedGeometryType(data: Int8Array): number;
  DecodeArrayToMesh(data: Int8Array, length: number, mesh: Geometry): Status;
  DecodeArrayToPointCloud(data: Int8Array, length: number, cloud: Geometry): Status;
  GetAttributeByUniqueId(geometry: Geometry, id: number): Attribute;
  GetAttributeDataArrayForAllPoints(geometry: Geometry, attribute: Attribute, type: number, size: number, ptr: number): boolean;
  GetTrianglesUInt32Array(mesh: Geometry, size: number, ptr: number): boolean;
}
const types = {
  Float32Array: [Float32Array, 'DT_FLOAT32'], Uint32Array: [Uint32Array, 'DT_UINT32'],
  Uint16Array: [Uint16Array, 'DT_UINT16'], Uint8Array: [Uint8Array, 'DT_UINT8'],
  Int16Array: [Int16Array, 'DT_INT16'], Int8Array: [Int8Array, 'DT_INT8'],
} as const;
type Draco = Record<(typeof types)[keyof typeof types][1], number> & {
  Decoder: new () => Decoder;
  Mesh: new () => Geometry;
  PointCloud: new () => Geometry;
  TRIANGULAR_MESH: number;
  POINT_CLOUD: number;
  HEAPU8: Uint8Array;
  _malloc(bytes: number): number;
  _free(ptr: number): void;
  destroy(value: Geometry | Decoder): void;
};
interface Task {
  attributeIDs: Record<string, number>;
  attributeTypes: Record<string, keyof typeof types>;
}

let modulePromise: Promise<Draco> | undefined;
function loadDecoder() {
  // Lazy Metro import keeps the codec off the startup path for 2D and uncompressed GLBs.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const createDecoder = require('three/examples/jsm/libs/draco/gltf/draco_decoder.js') as () => Promise<Draco>;
  return modulePromise ??= createDecoder();
}

/** Keep GLTFLoader's material, accessor normalization, node and animation processing intact. */
export class GalleryDracoLoader extends DRACOLoader {
  private remainingBytes = MAX_GLB_BYTES;
  private queue: Promise<unknown> = Promise.resolve();
  private lastYield = 0;

  constructor(manager: LoadingManager, private readonly signal?: AbortSignal) {
    super(manager);
  }

  override preload() { return this; }

  // Three r166's decodeDracoFile dispatches here for each compressed primitive.
  decodeGeometry(buffer: ArrayBuffer, task: Task): Promise<BufferGeometry> {
    const result = this.queue.then(async () => {
      if (this.signal?.aborted) throw new Error('Draco decode cancelled');
      const draco = await loadDecoder();
      // Large GLBs can have thousands of primitives. Give touch and navigation time between batches.
      if (Date.now() - this.lastYield >= 12) {
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        this.lastYield = Date.now();
      }
      if (this.signal?.aborted) throw new Error('Draco decode cancelled');
      return this.decodePrimitive(draco, new Int8Array(buffer), task);
    });
    this.queue = result;
    return result;
  }

  private decodePrimitive(draco: Draco, data: Int8Array, task: Task) {
    const decoder = new draco.Decoder();
    let source: Geometry | undefined;
    try {
      const kind = decoder.GetEncodedGeometryType(data);
      const mesh = kind === draco.TRIANGULAR_MESH;
      if (!mesh && kind !== draco.POINT_CLOUD) throw new Error('Invalid Draco geometry');
      source = mesh ? new draco.Mesh() : new draco.PointCloud();
      const status = mesh ? decoder.DecodeArrayToMesh(data, data.length, source)
        : decoder.DecodeArrayToPointCloud(data, data.length, source);
      if (!status.ok() || !source.ptr) throw new Error('Cannot decode Draco geometry');
      const geometry = new BufferGeometry();
      for (const [name, id] of Object.entries(task.attributeIDs)) {
        const attribute = decoder.GetAttributeByUniqueId(source, id);
        const type = task.attributeTypes[name];
        if (!attribute.ptr || !type || !Object.prototype.hasOwnProperty.call(types, type)) throw new Error('Invalid Draco attribute');
        const [ArrayType, dataType] = types[type];
        const size = attribute.num_components();
        const count = source.num_points() * size;
        const values = this.copy(draco, ArrayType, count, (bytes, ptr) =>
          decoder.GetAttributeDataArrayForAllPoints(source!, attribute, draco[dataType], bytes, ptr));
        geometry.setAttribute(name, new BufferAttribute(values, size));
      }
      if (mesh) {
        const indices = this.copy(draco, Uint32Array, source.num_faces() * 3, (bytes, ptr) =>
          decoder.GetTrianglesUInt32Array(source!, bytes, ptr));
        geometry.setIndex(new BufferAttribute(indices, 1));
      }
      return geometry;
    } finally {
      if (source) draco.destroy(source);
      draco.destroy(decoder);
    }
  }

  private copy(draco: Draco, ArrayType: (typeof types)[keyof typeof types][0], count: number,
    read: (bytes: number, ptr: number) => boolean) {
    const bytes = count * ArrayType.BYTES_PER_ELEMENT;
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > this.remainingBytes) throw new Error('Invalid Draco size');
    this.remainingBytes -= bytes;
    const ptr = draco._malloc(bytes);
    if (!ptr) throw new Error('Cannot allocate Draco buffer');
    try {
      if (!read(bytes, ptr)) throw new Error('Cannot read Draco buffer');
      const values = new ArrayType(count);
      new Uint8Array(values.buffer).set(draco.HEAPU8.subarray(ptr, ptr + bytes));
      return values;
    } finally {
      draco._free(ptr);
    }
  }
}
