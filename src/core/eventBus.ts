import type { AppEventMap, AppEventType } from './types';

type EventHandler<T extends AppEventType> = (payload: AppEventMap[T]) => void;

class TypedEventBus {
  private listeners: {
    [K in AppEventType]?: Set<EventHandler<K>>;
  } = {};

  subscribe<T extends AppEventType>(
    event: T,
    handler: EventHandler<T>,
  ): () => void {
    let bucket = this.listeners[event] as Set<EventHandler<T>> | undefined;
    if (!bucket) {
      bucket = new Set<EventHandler<T>>();
      this.listeners[event] = bucket as never;
    }
    bucket.add(handler);
    return () => {
      bucket?.delete(handler);
    };
  }

  publish<T extends AppEventType>(event: T, payload: AppEventMap[T]): void {
    const bucket = this.listeners[event] as Set<EventHandler<T>> | undefined;
    if (!bucket) return;
    for (const handler of bucket) {
      handler(payload);
    }
  }
}

export const eventBus = new TypedEventBus();
