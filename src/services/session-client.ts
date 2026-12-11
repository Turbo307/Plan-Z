export type Tokens = { access: string; refresh: string };
export class RemoteLogoutError extends Error {}
type Request = <T>(endpoint: string, options?: RequestInit) => Promise<T>;
type Store = {
  read: () => Promise<Tokens | null>;
  write: (tokens: Tokens) => Promise<void>;
  clear: () => Promise<void>;
};

/** Compartir las solicitudes de renovación y rechazar respuestas pertenecientes a una sesión anterior */
export class SessionClient {
  private generation = 0;
  private refreshTask: { generation: number; promise: Promise<Tokens> } | null =
    null;
  private listeners = new Set<(tokens: Tokens | null) => void>();
  constructor(
    private store: Store,
    private request: Request,
    private unauthorized: (error: unknown) => boolean,
  ) {}
  subscribe(listener: (tokens: Tokens | null) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private emit(tokens: Tokens | null) {
    this.listeners.forEach((listener) => listener(tokens));
  }
  async start(tokens: Tokens) {
    const generation = ++this.generation;
    await this.store.write(tokens);
    this.assertCurrent(generation);
    this.emit(tokens);
  }
  async clear() {
    const generation = ++this.generation;
    await this.store.clear();
    if (generation === this.generation) this.emit(null);
  }
  private assertCurrent(generation: number) {
    if (generation !== this.generation)
      throw new Error("La sesión cambió durante la solicitud.");
  }
  private revoke(refresh: string) {
    return this.request<void>("/api/logout/", {
      method: "POST",
      body: JSON.stringify({ refresh }),
    });
  }
  private refresh(generation: number): Promise<Tokens> {
    if (this.refreshTask?.generation === generation)
      return this.refreshTask.promise;
    const promise = (async () => {
      const tokens = await this.store.read();
      this.assertCurrent(generation);
      if (!tokens) throw new Error("No hay una sesión iniciada.");
      try {
        const next = await this.request<Tokens>("/api/token/refresh/", {
          method: "POST",
          body: JSON.stringify({ refresh: tokens.refresh }),
        });
        if (!next.access || !next.refresh)
          throw new Error("Respuesta de renovación inválida.");
        if (generation !== this.generation) {
          await this.revoke(next.refresh).catch(() => undefined);
          this.assertCurrent(generation);
        }
        await this.store.write(next);
        if (generation !== this.generation) {
          await this.revoke(next.refresh).catch(() => undefined);
        }
        this.assertCurrent(generation);
        this.emit(next);
        return next;
      } catch (error) {
        if (this.unauthorized(error) && generation === this.generation)
          await this.clear();
        throw error;
      }
    })();
    this.refreshTask = { generation, promise };
    void promise
      .finally(() => {
        if (this.refreshTask?.promise === promise) this.refreshTask = null;
      })
      .catch(() => undefined);
    return promise;
  }
  async authorized<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const generation = this.generation;
    const tokens = await this.store.read();
    this.assertCurrent(generation);
    if (!tokens) throw new Error("No hay una sesión iniciada.");
    const send = async (access: string) => {
      const headers = new Headers(options.headers);
      headers.set("Authorization", `Bearer ${access}`);
      const result = await this.request<T>(endpoint, { ...options, headers });
      this.assertCurrent(generation);
      return result;
    };
    try {
      return await send(tokens.access);
    } catch (error) {
      this.assertCurrent(generation);
      if (!this.unauthorized(error)) throw error;
      const current = await this.store.read();
      this.assertCurrent(generation);
      const next =
        current && current.access !== tokens.access
          ? current
          : await this.refresh(generation);
      try {
        return await send(next.access);
      } catch (retryError) {
        if (this.unauthorized(retryError) && generation === this.generation)
          await this.clear();
        throw retryError;
      }
    }
  }
  async logout() {
    const tokens = await this.store.read();
    await this.clear();
    if (tokens) {
      try {
        await this.revoke(tokens.refresh);
      } catch {
        throw new RemoteLogoutError(
          "No se pudo confirmar la revocación remota.",
        );
      }
    }
  }
}
