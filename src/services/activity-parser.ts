import { dateKey, type NewActivity } from "../utils/activity";

export type ActivityField = keyof NewActivity;
export type ActivityDraft = { [K in ActivityField]: NewActivity[K] | null };
export type ParsedActivity = {
  fields: ActivityDraft;
  issues: Partial<Record<ActivityField, string>>;
  defaulted: ActivityField[];
};

const units = [
  "cero",
  "uno",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
  "once",
  "doce",
  "trece",
  "catorce",
  "quince",
  "dieciseis",
  "diecisiete",
  "dieciocho",
  "diecinueve",
  "veinte",
  "veintiuno",
  "veintidos",
  "veintitres",
  "veinticuatro",
  "veinticinco",
  "veintiseis",
  "veintisiete",
  "veintiocho",
  "veintinueve",
];
const numberPattern = `(?:\\d{1,4}|(?:treinta|cuarenta|cincuenta)(?: y (?:${units.slice(1, 10).join("|")}))?|${[...units].reverse().join("|")}|sesenta|una|un)`;
const weekdays = [
  "domingo",
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "sabado",
];
const weekdayPattern = weekdays.join("|");
const months = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const fold = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function number(value: string): number {
  if (/^\d+$/.test(value)) return Number(value);
  if (value === "un" || value === "una") return 1;
  const index = units.indexOf(value);
  if (index >= 0) return index;
  const [tens, unit] = value.split(" y ");
  return (
    ({ treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60 }[tens] ?? NaN) +
    (unit ? units.indexOf(unit) : 0)
  );
}

/** Gramática de comandos en español, sin inferencia de lenguaje natural, las fechas usan el calendario local del teléfono
 * Los días de la semana indican la siguiente ocurrencia, incluido hoy. Si se omite el año, se usa el actual;
 * las fechas pasadas se notifican y nunca se trasladan a otro año sin avisar.
 */
export function parseActivityCommand(
  transcript: string,
  reference = new Date(),
): ParsedActivity {
  const original = transcript.trim();
  if (original.length > 2000) {
    const fields: ActivityDraft = {
      title: null,
      date: null,
      time: null,
      reminder: null,
      recurrence: null,
      list: null,
    };
    const issues: ParsedActivity["issues"] = {};
    for (const field of Object.keys(fields) as ActivityField[]) {
      issues[field] =
        "El dictado es demasiado largo. Usa una frase más breve o completa este campo a mano.";
    }
    return { fields, issues, defaulted: [] };
  }
  const offsets: number[] = [];
  let normalized = "";
  for (let i = 0; i < original.length; i++) {
    const text = fold(original[i]);
    for (let j = 0; j < text.length; j++) offsets.push(i);
    normalized += text;
  }
  let remaining = normalized;
  const removed = new Set<number>();
  const fields: ActivityDraft = {
    title: null,
    date: null,
    time: null,
    reminder: null,
    recurrence: null,
    list: null,
  };
  const issues: ParsedActivity["issues"] = {};
  const mentioned = new Set<ActivityField>();
  const defaulted: ActivityField[] = [];
  const today = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate(),
    12,
  );
  let recurrenceDay: number | null = null;

  function reject(field: ActivityField, message: string) {
    mentioned.add(field);
    fields[field] = null;
    issues[field] = message;
  }
  function put<K extends ActivityField>(field: K, value: NewActivity[K]) {
    mentioned.add(field);
    if (issues[field]) return;
    if (fields[field] !== null && fields[field] !== value) {
      reject(
        field,
        "Se mencionaron valores distintos. Selecciona el que deseas usar.",
      );
    } else fields[field] = value;
  }
  function consume(
    regex: RegExp,
    handle: (match: RegExpMatchArray) => void | false,
  ) {
    for (const match of remaining.matchAll(regex)) {
      if (handle(match) === false) continue;
      const start = match.index!;
      const end = offsets[start + match[0].length] ?? original.length;
      for (let i = offsets[start]; i < end; i++) removed.add(i);
      remaining =
        remaining.slice(0, start) +
        " ".repeat(match[0].length) +
        remaining.slice(start + match[0].length);
    }
  }
  function date(year: number, month: number, day: number) {
    const value = new Date(year, month - 1, day, 12);
    if (
      year < 1000 ||
      value.getFullYear() !== year ||
      value.getMonth() !== month - 1 ||
      value.getDate() !== day
    ) {
      reject(
        "date",
        "La fecha mencionada no existe. Selecciona una fecha válida.",
      );
    } else if (value < today)
      reject(
        "date",
        "La fecha mencionada ya paso, escoja hoy o una fecha futura",
      );
    else put("date", dateKey(value));
  }
  function relative(days: number) {
    const value = new Date(today);
    value.setDate(value.getDate() + days);
    date(value.getFullYear(), value.getMonth() + 1, value.getDate());
  }

  // Los indicadores explícitos de lista evitan convertir títulos como “buscar trabajo” en categorías.
  consume(
    /\b(?:en (?:la |mi )?lista|(?:la )?lista)\s+(?:de\s+)?([^,;.]+?)(?=\s+(?:hoy|manana|pasado|a las?|el|cada|con|sin|recuerdame|avisame|diariamente|semanalmente)\b|[,;.]|$)/g,
    (match) => {
      const name = match[1]
        .trim()
        .replace(
          /\s+(?=(?:hoy|manana|a las?|el|cada|con recordatorio)\b).*$/,
          "",
        );
      const names: Record<string, NewActivity["list"]> = {
        personal: "Personal",
        escuela: "Escuela",
        trabajo: "Trabajo",
      };
      const list = names[name];
      if (list) put("list", list);
      else
        reject(
          "list",
          "No se reconoció la lista. Elige Personal, Escuela o Trabajo.",
        );
    },
  );

  consume(
    /\b(?:sin recordatorio|no (?:me )?(?:avises|recuerdes|notifiques))\b/g,
    () => put("reminder", "Sin recordatorio"),
  );
  consume(
    /\b(?:(?:con )?recordatorio\s+|(?:recuerdame|avisame|notificame)\s+)?(?:a la (?:misma )?hora(?: de (?:inicio|comenzar))?|al (?:comenzar|iniciar|empezar))\b/g,
    () => put("reminder", "A la hora"),
  );
  consume(
    new RegExp(
      `\\b(?:(?:con )?recordatorio(?: de)?\\s+|(?:recuerdame|avisame|notificame)\\s+)?(${numberPattern}|media)\\s+(minutos?|horas?)\\s+antes\\b`,
      "g",
    ),
    (match) => {
      const minutes =
        (match[1] === "media" ? 0.5 : number(match[1])) *
        (match[2].startsWith("hora") ? 60 : 1);
      const reminders: Record<number, NewActivity["reminder"]> = {
        0: "A la hora",
        5: "5 minutos antes",
        15: "15 minutos antes",
        30: "30 minutos antes",
        60: "1 hora antes",
      };
      const reminder = reminders[minutes];
      if (reminder) put("reminder", reminder);
      else
        reject(
          "reminder",
          "Ese recordatorio no esta disponible, seleccioan uno de los de arriba",
        );
    },
  );

  consume(
    /\b(?:no repetir|sin repeticion|una (?:sola )?vez|solo una vez)\b/g,
    () => put("recurrence", "No repetir"),
  );
  consume(
    new RegExp(
      `\\bde\\s+(?:${weekdayPattern})\\s+a\\s+(?:${weekdayPattern})\\b`,
      "g",
    ),
    () =>
      reject(
        "recurrence",
        "Repetir en varios dias de la semana aún no esta disponible puedes seleccionar uno de arriba",
      ),
  );
  consume(
    new RegExp(
      `\\b(?:cada|todos los|todas las)\\s+((?:${weekdayPattern})(?:\\s*(?:,|y)\\s*(?:${weekdayPattern}))*)\\b`,
      "g",
    ),
    (match) => {
      const days = match[1].match(new RegExp(weekdayPattern, "g"))!;
      if (new Set(days).size > 1)
        reject(
          "recurrence",
          "Repetir en varios dias de la semana aún no está disponible puedes seleccionar uno de arriba",
        );
      else {
        const day = weekdays.indexOf(days[0]);
        if (recurrenceDay !== null && day !== recurrenceDay)
          reject(
            "recurrence",
            "Se mencionaron varios días de repetición, selecciona uno de arriba",
          );
        recurrenceDay = day;
        put("recurrence", "Semanalmente");
      }
    },
  );
  consume(
    /\b(?:diariamente|a diario|todos los dias|cada dia|semanalmente|cada semana|todas las semanas|mensualmente|cada mes|todos los meses|anualmente|cada ano|todos los anos)\b/g,
    (match) => {
      const value = match[0];
      put(
        "recurrence",
        /dia|diario/.test(value)
          ? "Diariamente"
          : /seman/.test(value)
            ? "Semanalmente"
            : /mes/.test(value)
              ? "Mensualmente"
              : "Anualmente",
      );
    },
  );

  // Las horas se procesan antes que las fechas relativas para que “de la mañana” nunca se interprete como mañana.
  const period =
    "(?:a\\.?\\s*m\\.?|p\\.?\\s*m\\.?|(?:de|por) la (?:manana|tarde|noche)|de (?:madrugada|la madrugada))";
  consume(
    new RegExp(
      `\\b(?:(?:a las?|hora)\\s+)?(${numberPattern})(?::([0-9]{1,2})|\\s+(?:y\\s+(${numberPattern}|media|cuarto)|menos\\s+(${numberPattern}|cuarto)))?(?:\\s*(${period}))?(?![\\w:])`,
      "g",
    ),
    (match) => {
      // Un número aislado pertenece al título o la fecha, salvo que se indique como hora o tenga formato HH:mm/AM/PM.
      if (
        !/^(?:a las?|hora)\s/.test(match[0]) &&
        match[2] === undefined &&
        !match[5]
      )
        return false;
      let hour = number(match[1]);
      let minute =
        match[2] !== undefined
          ? Number(match[2])
          : match[3] === "media"
            ? 30
            : match[3] === "cuarto"
              ? 15
              : match[3]
                ? number(match[3])
                : 0;
      const periodValue = match[5] ?? "";
      if (match[4]) {
        const less = match[4] === "cuarto" ? 15 : number(match[4]);
        if (less <= 0 || less >= 60) {
          reject("time", "Los minutos mencionados no son válidos.");
          return;
        }
        minute = 60 - less;
      }
      if (
        minute > 59 ||
        hour < 0 ||
        hour > 23 ||
        (periodValue && (hour < 1 || hour > 12))
      ) {
        reject("time", "La hora mencionada no es válida. Selecciona una hora.");
        return;
      }
      if (!periodValue && hour >= 1 && hour <= 12 && match[2] === undefined) {
        reject(
          "time",
          "Indica si es de la mañana o de la tarde, o selecciona la hora.",
        );
        return;
      }
      if (periodValue)
        hour = (hour % 12) + (/^p|tarde|noche/.test(periodValue) ? 12 : 0);
      if (match[4]) hour = (hour + 23) % 24;
      put(
        "time",
        `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      );
    },
  );
  consume(/\b(?:a(?:l| la| las)?\s+)?(mediodia|medianoche)\b/g, (match) =>
    put("time", match[1] === "mediodia" ? "12:00" : "00:00"),
  );

  consume(/\b(?:el(?: dia)?\s+)?(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (match) =>
    date(+match[1], +match[2], +match[3]),
  );
  consume(
    /\b(?:el(?: dia)?\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/g,
    (match) =>
      date(
        match[3]
          ? +match[3] + (match[3].length === 2 ? 2000 : 0)
          : today.getFullYear(),
        +match[2],
        +match[1],
      ),
  );
  consume(
    new RegExp(
      `\\b(?:el(?: dia)?\\s+)?(${numberPattern})\\s+de\\s+(${months.join("|")}|setiembre)(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b`,
      "g",
    ),
    (match) =>
      date(
        match[3] ? +match[3] : today.getFullYear(),
        match[2] === "setiembre" ? 9 : months.indexOf(match[2]) + 1,
        number(match[1]),
      ),
  );
  consume(
    new RegExp(
      `\\b(?:el(?: dia)?\\s+)?${numberPattern}\\s+de\\s+[a-z]+\\b`,
      "g",
    ),
    () =>
      reject("date", "No se reconoció el mes. Selecciona una fecha completa."),
  );
  consume(
    new RegExp(
      `\\b(?:en|dentro de)\\s+(${numberPattern})\\s+(dias?|semanas?)\\b`,
      "g",
    ),
    (match) =>
      relative(number(match[1]) * (match[2].startsWith("semana") ? 7 : 1)),
  );
  consume(/\b(?:pasado manana|manana|hoy|anteayer|ayer)\b/g, (match) => {
    const days: Record<string, number> = {
      "pasado manana": 2,
      manana: 1,
      hoy: 0,
      ayer: -1,
      anteayer: -2,
    };
    relative(days[match[0]]);
  });
  consume(
    new RegExp(
      `\\b(?:el\\s+)?(?:(?:proximo|este)\\s+)?(${weekdayPattern})\\b`,
      "g",
    ),
    (match) => relative((weekdays.indexOf(match[1]) - today.getDay() + 7) % 7),
  );
  consume(
    /\b(?:(?:el|la)\s+proxim[oa]\s+(?:mes|semana|ano)|fecha\s+[^,;.]+|el dia\s+[^,;.]+)\b/g,
    () =>
      reject(
        "date",
        "No se entendió una fecha concreta. Selecciónala en el formulario.",
      ),
  );

  // Procesar las cláusulas desconocidas después de extraer los campos conocidos, para que una recurrencia no admitida
  // no oculte una fecha u hora válida que aparezca después en la misma frase.
  consume(
    /\b(?:(?:con )?recordatorio|recuerdame|avisame|notificame)\b[^,;.]*/g,
    () =>
      reject(
        "reminder",
        "No se entendió el recordatorio. Selecciónalo en el formulario.",
      ),
  );
  consume(
    /\b(?:cada|todos los|todas las|repetir|repite|quincenal(?:mente)?|entre semana)\b[^,;.]*/g,
    () =>
      reject(
        "recurrence",
        "No se reconoce esa repetición entre las opciones disponibles. Selecciona una recurrencia.",
      ),
  );
  consume(/\b(?:a las?|hora)\s+[^,;.]*/g, () =>
    reject("time", "No se entendió la hora. Selecciónala en el formulario."),
  );

  if (recurrenceDay !== null && !issues.recurrence) {
    if (!mentioned.has("date"))
      relative((recurrenceDay - today.getDay() + 7) % 7);
    else if (
      fields.date &&
      new Date(`${fields.date}T12:00:00`).getDay() !== recurrenceDay
    ) {
      reject(
        "recurrence",
        "La fecha y el día de repetición no coinciden. Revisa la recurrencia.",
      );
    }
  }
  const title = original
    .split("")
    .filter((_, index) => !removed.has(index))
    .join("")
    .replace(/^[\s,;:.¡!¿?]+|[\s,;:.¡!¿?]+$/g, "")
    .replace(
      /^(?:(?:crea|crear|agrega|agregar|anade|añade|programa|programar)\s+(?:(?:una|la)\s+)?actividad\s*:?\s*)/i,
      "",
    )
    .replace(/\s+/g, " ")
    .replace(/(?:\s+(?:para|el|a|y|con))+$/i, "")
    .trim();
  if (!title) reject("title", "Escribe el nombre de la actividad.");
  else if (title.length > 120)
    reject(
      "title",
      "El título supera los 120 caracteres. Escribe un título más corto.",
    );
  else put("title", title);
  if (!mentioned.has("time")) reject("time", "La hora es obligatoria");
  const defaults = {
    date: dateKey(today),
    reminder: "A la hora",
    recurrence: "No repetir",
    list: "Personal",
  } as const;
  for (const field of Object.keys(defaults) as (keyof typeof defaults)[]) {
    if (!mentioned.has(field)) {
      Object.assign(fields, { [field]: defaults[field] });
      defaulted.push(field);
    }
  }
  return { fields, issues, defaulted };
}
