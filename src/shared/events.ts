/** Tiny typed event emitter used as the contract between the Phaser game and React. */
export class TypedEmitter<Events extends { [K in keyof Events]: unknown }> {
  private listeners: { [K in keyof Events]?: Set<(payload: Events[K]) => void> } = {};

  on<K extends keyof Events>(type: K, listener: (payload: Events[K]) => void): () => void {
    const set = (this.listeners[type] ??= new Set());
    set.add(listener);
    return () => this.off(type, listener);
  }

  off<K extends keyof Events>(type: K, listener: (payload: Events[K]) => void): void {
    this.listeners[type]?.delete(listener);
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    const set = this.listeners[type];
    if (!set) return;
    for (const listener of [...set]) listener(payload);
  }

  clear(): void {
    this.listeners = {};
  }
}
