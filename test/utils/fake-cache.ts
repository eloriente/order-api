export class FakeCache {
  private readonly store = new Map<string, string>();

  get<T>(key: string): Promise<T | null> {
    const value = this.store.get(key);
    return Promise.resolve(value ? (JSON.parse(value) as T) : null);
  }

  set(key: string, value: unknown): Promise<void> {
    this.store.set(key, JSON.stringify(value));
    return Promise.resolve();
  }

  del(key: string): Promise<void> {
    this.store.delete(key);
    return Promise.resolve();
  }

  incr(key: string): Promise<void> {
    this.store.set(key, String(Number(this.store.get(key) ?? 0) + 1));
    return Promise.resolve();
  }

  clear(): void {
    this.store.clear();
  }
}
