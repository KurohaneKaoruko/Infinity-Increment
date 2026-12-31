interface Window {
  /** Exposed only by the packaged Tauri host. */
  __TAURI__: {
    core: { invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> };
    window: {
      getCurrentWindow(): {
        isFullscreen(): Promise<boolean>;
        setFullscreen(on: boolean): Promise<void>;
        onCloseRequested(handler: (event: { preventDefault(): void }) => void): Promise<() => void>;
        destroy(): Promise<void>;
      };
    };
  };
}
