import type { ActivitySpeechModule } from "./activity-speech";

export type VoiceState = {
  phase: "idle" | "preparing" | "downloading" | "listening" | "finishing";
  transcript: string;
  error: string | null;
  preparation: string | null;
  downloadLocale: string | null;
  notice: string | null;
  microphoneSettingsRequired: boolean;
};
export type VoiceResult = { transcript: string; reference: Date };

class VoicePreparationTimeout extends Error {}

function spanishLocale(locales: string[]): string | undefined {
  const spanish = locales.filter((value) => /^es(?:[-_]|$)/i.test(value));
  return (
    spanish.find((value) => /^es[-_]mx$/i.test(value)) ??
    spanish.find((value) => /^es[-_]es$/i.test(value)) ??
    spanish[0]
  )?.replace("_", "-");
}

/** Gestiona una sesión de reconocimiento nativo y no se guarda el audio ni las transcripciones */
export class ActivityVoiceSession {
  private state: VoiceState = {
    phase: "idle",
    transcript: "",
    error: null,
    preparation: null,
    downloadLocale: null,
    notice: null,
    microphoneSettingsRequired: false,
  };
  private observers = new Set<() => void>();
  private generation = 0;
  private module: ActivitySpeechModule | null = null;
  private subscriptions: { remove: () => void }[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private finalText = "";
  private held = false;
  private released = false;
  private segments: string[] = [];
  private heldResult: VoiceResult | null = null;
  onResult: (result: VoiceResult) => void = () => {};

  setResultHandler(handler: (result: VoiceResult) => void) {
    this.onResult = handler;
  }

  constructor(
    private getModule: () => Promise<ActivitySpeechModule | null>,
    private platform: string,
    private preparationTimeoutMs = 10000,
  ) {}

  private async prepare<T>(
    operation: Promise<T>,
    label: string,
    timeoutMessage: string,
    timeoutMs = this.preparationTimeoutMs,
  ): Promise<T> {
    this.update({ preparation: label });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new VoicePreparationTimeout(timeoutMessage)),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  getSnapshot = () => this.state;
  subscribe = (observer: () => void) => {
    this.observers.add(observer);
    return () => {
      this.observers.delete(observer);
    };
  };
  private update(patch: Partial<VoiceState>) {
    this.state = { ...this.state, ...patch };
    this.observers.forEach((observer) => observer());
  }
  private cleanup() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.subscriptions.forEach((subscription) => subscription.remove());
    this.subscriptions = [];
  }
  private fail(message: string) {
    this.cancel();
    this.update({ error: message });
  }
  cancel = () => {
    ++this.generation;
    this.cleanup();
    const module = this.module;
    this.module = null;
    if (module) {
      try {
        module.abort();
      } catch {
        /* El sistema operativo puede haber finalizado ya el reconocimiento. */
      }
    }
    this.finalText = "";
    this.heldResult = null;
    this.segments = [];
    this.update({
      phase: "idle",
      transcript: "",
      error: null,
      preparation: null,
    });
  };
  private waitForEnd() {
    this.update({ phase: "finishing" });
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () =>
        this.fail("No llegó una transcripción final. Intenta dictar de nuevo."),
      8000,
    );
  }
  stop = () => {
    if (this.state.phase !== "listening") return;
    this.waitForEnd();
    try {
      this.module?.stop();
    } catch {
      this.fail("No se pudo terminar el dictado. Inténtalo de nuevo.");
    }
  };
  startHeld = () => this.start(true);
  dismissMicrophonePermission = () => {
    this.update({ microphoneSettingsRequired: false });
  };
  checkMicrophoneAccess = async () => {
    if (this.state.phase !== "idle") return;
    const generation = this.generation;
    try {
      const module = await this.getModule();
      if (!module || generation !== this.generation) return;
      const permission = await module.getMicrophonePermissionsAsync();
      if (generation !== this.generation) return;
      if (permission.granted) {
        this.update({ microphoneSettingsRequired: false, error: null });
      } else {
        this.cancel();
        this.update({ microphoneSettingsRequired: true, error: null });
      }
    } catch {
      if (generation === this.generation)
        this.fail("No se pudo comprobar el permiso del micrófono. Inténtalo de nuevo.");
    }
  };
  release = () => {
    this.released = true;
    if (this.state.phase === "preparing") {
      this.cancel();
      return;
    }
    if (this.heldResult) {
      const result = this.heldResult;
      this.heldResult = null;
      this.update({ phase: "idle", transcript: result.transcript });
      this.onResult(result);
    } else this.stop();
  };
  downloadSpanish = async () => {
    if (
      this.platform !== "android" ||
      this.state.phase !== "idle" ||
      !this.state.downloadLocale
    )
      return;
    const locale = this.state.downloadLocale;
    const generation = ++this.generation;
    const current = () => generation === this.generation;
    this.update({ phase: "downloading", error: null, notice: null });
    try {
      const module = await this.prepare(
        this.getModule(),
        "Preparando descarga de español…",
        "No respondió el servicio de voz. Vuelve a intentarlo.",
      );
      if (!current()) return;
      if (
        !module ||
        typeof module.androidTriggerOfflineModelDownload !== "function"
      ) {
        this.fail(
          "No se puede iniciar la descarga desde esta versión. Instala español en los ajustes de reconocimiento de voz sin conexión del teléfono.",
        );
        return;
      }
      const result = await this.prepare(
        module.androidTriggerOfflineModelDownload({ locale }),
        "Descargando español con Android…",
        "La descarga no confirmó que haya terminado. Revisa tu conexión y vuelve a intentar el dictado cuando termine.",
        120000,
      );
      if (!current()) return;
      const notices = {
        download_success:
          "Español descargado, ahora puede manténer pulsado el micrófono para dictar su actividad",
        opened_dialog: "Confirma la descarga en la ventana del sistema",
        download_scheduled:
          "Android dejó la descarga pendiente, conéctate a Wi-Fi y vuelve a intentar ...",
      };
      this.update({
        phase: "idle",
        preparation: null,
        notice: notices[result.status],
        downloadLocale: result.status === "download_success" ? null : locale,
      });
    } catch (error) {
      if (current())
        this.fail(
          error instanceof VoicePreparationTimeout
            ? error.message
            : "Android no pudo descargar español, revisa la conexión y los ajustes de reconocimiento de voz sin conexión del teléfono",
        );
    }
  };
  start = async (held = false) => {
    if (this.state.phase !== "idle") return;
    const generation = ++this.generation;
    const current = () => this.generation === generation;
    this.update({
      phase: "preparing",
      transcript: "",
      error: null,
      notice: null,
    });
    this.finalText = "";
    this.held = held;
    this.released = false;
    this.segments = [];
    this.heldResult = null;
    try {
      const module = await this.prepare(
        this.getModule(),
        "Cargando reconocimiento de voz…",
        "No se pudo cargar el reconocimiento de voz, cierra Plan Z y vuelve a abrir tu APK con Metro disponible.",
      );
      if (!current()) return;
      if (!module) {
        this.fail(
          this.platform === "web"
            ? "El dictado local está disponible en Android e iOS. Puedes completar el formulario a mano."
            : "Para usar el micrófono, instala una compilación de desarrollo de Plan Z con reconocimiento de voz.",
        );
        return;
      }
      // El servicio predeterminado de Android, que puede usar la red, es independiente del
      // reconocedor del dispositivo
      if (
        !module.supportsOnDeviceRecognition() ||
        (this.platform !== "android" && !module.isRecognitionAvailable())
      ) {
        this.fail(
          "Este dispositivo no tiene reconocimiento de voz local disponible. Puedes completar el formulario a mano.",
        );
        return;
      }
      // No asociar una sesión nueva a un reconocedor que aún se está deteniendo tras una cancelación.
      if (
        (await this.prepare(
          module.getStateAsync(),
          "Comprobando el servicio de voz…",
          "El servicio de voz no respondió. Cierra Plan Z completamente y vuelve a abrirla.",
        )) !== "inactive"
      ) {
        if (current())
          this.fail(
            "El micrófono está terminando una sesión anterior. Intenta de nuevo en un momento.",
          );
        return;
      }
      if (!current()) return;
      const permission = await this.prepare(
        module.getMicrophonePermissionsAsync(),
        "Comprobando permiso de micrófono…",
        "El teléfono no respondió al consultar el permiso. Revisa el permiso de micrófono de Plan Z en los ajustes del teléfono.",
      );
      if (!current()) return;
      if (!permission.granted) {
        this.cancel();
        this.update({ microphoneSettingsRequired: true, error: null });
        return;
      }
      this.update({ microphoneSettingsRequired: false });
      let locale = "es-MX";
      if (this.platform === "android") {
        this.update({ preparation: "Comprobando español en el teléfono …" });
        // Consultar el mismo reconocedor local que usa start(), sin fijar un proveedor en el código.
        // Android 12 no devuelve un inventario de idiomas y algunos servicios no pueden responder a esta
        // consulta opcional. Ninguno de estos casos demuestra que el reconocimiento en español no esté disponible.
        let queryTimer: ReturnType<typeof setTimeout> | undefined;
        const inventory = await Promise.race([
          module.getSupportedLocales({}).catch(() => null),
          new Promise<null>((resolve) => {
            queryTimer = setTimeout(() => resolve(null), 3000);
          }),
        ]).finally(() => clearTimeout(queryTimer));
        if (!current()) return;
        const { installedLocales = [], locales = [] } = inventory ?? {};
        const selected = spanishLocale(installedLocales);
        if (!selected && (installedLocales.length > 0 || locales.length > 0)) {
          this.fail(
            "Instala español en el reconocimiento de voz sin conexión de tu teléfono y vuelve a intentar, siempre puedes escribir la actividad llenando el formulario",
          );
          this.update({ downloadLocale: spanishLocale(locales) ?? "es-MX" });
          return;
        }
        if (selected) locale = selected.replace("_", "-");
      }
      this.module = module;
      const reference = new Date();
      this.subscriptions = [
        module.addListener("result", (event) => {
          if (!current()) return;
          const text = event.results[0]?.transcript.trim() ?? "";
          this.update({
            transcript: this.held
              ? [...this.segments, text].filter(Boolean).join(" ")
              : text,
          });
          if (event.isFinal && text) {
            if (this.held) this.segments.push(text);
            this.finalText = this.held ? this.segments.join(" ") : text;
            // Android libera los recursos después de onResults. Llamar a stop() aquí puede ejecutarse tras
            // esa liberación y dejar su estado nativo atascado en "stopping" para el siguiente intento.
            if (
              (!this.held || this.released || this.platform === "android") &&
              this.state.phase !== "finishing"
            )
              this.waitForEnd();
          }
        }),
        module.addListener("error", (event) => {
          if (!current()) return;
          const messages: Record<string, string> = {
            "no-speech":
              "No se reconoció la voz, puedes inténtarlo de nuevo ...",
            "not-allowed":
              "Revisa el permiso del micrófono y la disponibilidad del reconocimiento local en español",
            "language-not-supported":
              "El reconocimiento local en español no está disponible en este teléfono :c",
            "language-unavailable":
              "El español necesita descargarse en el reconocimiento de voz sin conexión del teléfon",
            "audio-capture":
              "No se pudo acceder al micrófono, revisa el permiso y cierra otras apps que lo estén usando",
            "service-not-allowed":
              "El servicio de reconocimiento de voz del teléfono está desactivado o no disponible",
            interrupted:
              "El dictado se interrumpió, el formulario conserva sus datos.",
            client:
              "Android interrumpió el reconocimiento de voz, suelta el micrófono, espera un momento y empieza a dictar",
          };
          this.fail(
            messages[event.error] ??
              `No se pudo transcribir la voz localmente (${event.error}). Inténtalo de nuevo o escribe la actividad`,
          );
          if (
            this.platform === "android" &&
            event.error === "language-not-supported"
          ) {
            this.update({ downloadLocale: locale });
          }
        }),
        module.addListener("end", () => {
          if (!current()) return;
          const transcript = this.finalText;
          ++this.generation;
          this.cleanup();
          this.module = null;
          this.finalText = "";
          if (transcript && this.held && !this.released) {
            this.heldResult = { transcript, reference };
            this.update({ phase: "finishing", transcript });
            return;
          }
          this.update({
            phase: "idle",
            transcript,
            error: transcript
              ? null
              : "No se obtuvo una transcripción final intenta dictar de nuevo",
          });
          if (transcript) this.onResult({ transcript, reference });
        }),
      ];
      this.update({
        phase: "listening",
        preparation: null,
        downloadLocale: null,
      });
      this.timer = setTimeout(this.stop, 45000);
      module.start({
        lang: locale,
        interimResults: true,

        continuous: held && this.platform !== "android",
        maxAlternatives: 1,
        requiresOnDeviceRecognition: true,
        recordingOptions: { persist: false },
      });
    } catch (error) {
      if (current())
        this.fail(
          error instanceof VoicePreparationTimeout
            ? error.message
            : "No se pudo iniciar el reconocimiento local en español, revisa el permiso de micrófono y el idioma",
        );
    }
  };
}
