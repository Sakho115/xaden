import * as THREE from 'three';

export interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface InteractionSelectionEvent {
  objectId: string | null;
  worldPoint?: [number, number, number];
  source: 'pointer' | 'ui' | 'keyboard';
}

export type SceneBusEvent =
  | { type: 'select'; payload: InteractionSelectionEvent }
  | { type: 'camera-preset'; payload: CameraPreset }
  | { type: 'ui-command'; payload: { action: string; value?: unknown } }
  | { type: 'object-moved'; payload: { objectId: string; position: [number, number, number] } };

export class InteractionRig {
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly dragPoint = new THREE.Vector3();
  private readonly interactables: THREE.Object3D[] = [];
  private readonly listeners = new Set<(event: SceneBusEvent) => void>();
  private readonly pressedKeys = new Set<string>();

  private selectedObject: THREE.Object3D | null = null;
  private draggingObject: THREE.Object3D | null = null;
  private pointerDownPos = { x: 0, y: 0 };
  private disposed = false;

  private readonly container: HTMLElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly onRequestRender?: () => void;
  private readonly onEnableOrbit?: (enabled: boolean) => void;
  private readonly presets: CameraPreset[];

  constructor(options: {
    container: HTMLElement;
    camera: THREE.PerspectiveCamera;
    presets?: CameraPreset[];
    onRequestRender?: () => void;
    onEnableOrbit?: (enabled: boolean) => void;
  }) {
    this.container = options.container;
    this.camera = options.camera;
    this.presets = options.presets ?? [];
    this.onRequestRender = options.onRequestRender;
    this.onEnableOrbit = options.onEnableOrbit;

    this.container.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  registerInteractable(obj: THREE.Object3D, draggable = false): void {
    obj.userData.interactable = true;
    obj.userData.draggable = draggable;
    if (!this.interactables.includes(obj)) {
      this.interactables.push(obj);
    }
  }

  clearInteractables(): void {
    this.interactables.length = 0;
    this.selectedObject = null;
    this.draggingObject = null;
  }

  subscribe(listener: (event: SceneBusEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: SceneBusEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  selectById(objectId: string | null): void {
    const found = objectId
      ? this.interactables.find((o) => o.name === objectId || o.userData.id === objectId) ?? null
      : null;
    this.selectedObject = found;
    this.emit({
      type: 'select',
      payload: {
        objectId: found ? found.userData.id ?? found.name : null,
        source: 'ui',
      },
    });
    this.onRequestRender?.();
  }

  getPressedKeys(): ReadonlySet<string> {
    return this.pressedKeys;
  }

  getSelectedObject(): THREE.Object3D | null {
    return this.selectedObject;
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.container.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickInteractable(clientX: number, clientY: number): THREE.Intersection | null {
    this.updatePointerNdc(clientX, clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, true);
    return hits[0] ?? null;
  }

  private findRootInteractable(obj: THREE.Object3D | null): THREE.Object3D | null {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (curr.userData?.interactable) return curr;
      curr = curr.parent;
    }
    return null;
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (this.disposed) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    const hit = this.pickInteractable(e.clientX, e.clientY);
    if (!hit) return;

    const root = this.findRootInteractable(hit.object);
    if (root && root.userData.draggable) {
      this.draggingObject = root;
      this.dragPlane.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(0, 1, 0),
        root.position
      );
      this.onEnableOrbit?.(false);
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (this.disposed || !this.draggingObject) return;
    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragPoint)) {
      this.draggingObject.position.x = THREE.MathUtils.clamp(this.dragPoint.x, -12, 12);
      this.draggingObject.position.z = THREE.MathUtils.clamp(this.dragPoint.z, -12, 12);
      const id = String(this.draggingObject.userData.id ?? this.draggingObject.name);
      this.emit({
        type: 'object-moved',
        payload: {
          objectId: id,
          position: [
            Number(this.draggingObject.position.x.toFixed(2)),
            Number(this.draggingObject.position.y.toFixed(2)),
            Number(this.draggingObject.position.z.toFixed(2)),
          ],
        },
      });
      this.onRequestRender?.();
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (this.disposed) return;
    if (this.draggingObject) {
      this.draggingObject = null;
      this.onEnableOrbit?.(true);
    }

    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    const hit = this.pickInteractable(e.clientX, e.clientY);
    const root = hit ? this.findRootInteractable(hit.object) : null;
    this.selectedObject = root;
    this.emit({
      type: 'select',
      payload: {
        objectId: root ? String(root.userData.id ?? root.name) : null,
        worldPoint: hit
          ? [
              Number(hit.point.x.toFixed(2)),
              Number(hit.point.y.toFixed(2)),
              Number(hit.point.z.toFixed(2)),
            ]
          : undefined,
        source: 'pointer',
      },
    });
    this.onRequestRender?.();
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.disposed) return;
    const target = e.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
    ) {
      return;
    }

    const key = e.key.toLowerCase();
    this.pressedKeys.add(key);

    if (/^[1-9]$/.test(key)) {
      const idx = Number(key) - 1;
      const preset = this.presets[idx];
      if (preset) {
        this.emit({ type: 'camera-preset', payload: preset });
      }
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.pressedKeys.delete(e.key.toLowerCase());
  };

  dispose(): void {
    this.disposed = true;
    this.container.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.listeners.clear();
  }
}
