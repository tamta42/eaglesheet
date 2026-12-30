// The data toolkit as it ran on eaglesheet.com until December 2026, recovered from the
// deployed Worker. The hub moved from / to /tools. Every tool keeps its address.
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/engine.ts
function createScaffoldEngine() {
  const MAX_INPUT_CHARACTERS = 5e6;
  const MAX_COLUMNS = 1e3;
  const MAX_DATA_ROWS = 1e5;
  const MAX_CELLS = 1e6;
  const RESERVED = new Set(
    `ACCOUNT ALL ALTER AND ANY AS BETWEEN BY CASE CAST CHECK COLUMN CONNECT CONNECTION
  CONSTRAINT CREATE CROSS CURRENT CURRENT_DATE CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER
  DATABASE DELETE DISTINCT DROP ELSE END EXISTS FALSE FOLLOWING FOR FROM FULL GRANT GROUP
  GSCLUSTER HAVING ILIKE IN INCREMENT INNER INSERT INTERSECT INTO IS ISSUE JOIN LATERAL LEFT
  LIKE LIMIT LOCALTIME LOCALTIMESTAMP MERGE MINUS NATURAL NOT NULL OF ON OR ORDER ORGANIZATION
  OUTER QUALIFY REGEXP REVOKE RIGHT RLIKE ROW ROWS SAMPLE SCHEMA SELECT SET SOME START TABLE
  TABLESAMPLE THEN TO TRIGGER TRUE TRY_CAST UNION UNIQUE UPDATE USING VALUES VIEW WHEN WHENEVER
  WHERE WINDOW WITH`.split(/\s+/u)
  );
  const MISSING = /* @__PURE__ */ new Set(["", "NULL", "null", "\\N"]);
  function detectFormat2(input) {
    const trimmed = input.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
    return "csv";
  }
  __name(detectFormat2, "detectFormat");
  function isMissing2(value) {
    return MISSING.has(value);
  }
  __name(isMissing2, "isMissing");
  function normalizeIdentifier2(raw, index) {
    let result = raw.normalize("NFKD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    if (!result) result = `COL_${String(index)}`;
    if (/^[0-9]/.test(result)) result = `C_${result}`;
    if (RESERVED.has(result)) result = `${result}_COL`;
    return result.slice(0, 255);
  }
  __name(normalizeIdentifier2, "normalizeIdentifier");
  function dedupeNames(bases) {
    const used = /* @__PURE__ */ new Set();
    return bases.map((base) => {
      if (!used.has(base)) {
        used.add(base);
        return base;
      }
      let suffix = 2;
      let tail = `_${String(suffix)}`;
      while (used.has(`${base.slice(0, 255 - tail.length)}${tail}`)) {
        suffix += 1;
        tail = `_${String(suffix)}`;
      }
      const name = `${base.slice(0, 255 - tail.length)}${tail}`;
      used.add(name);
      return name;
    });
  }
  __name(dedupeNames, "dedupeNames");
  function normalizeHeaderNames2(headers) {
    const bases = headers.map(
      (header, index) => normalizeIdentifier2(header, index)
    );
    const names = dedupeNames(bases);
    const renamed = headers.map((header, index) => names[index] !== header);
    return { names, renamed };
  }
  __name(normalizeHeaderNames2, "normalizeHeaderNames");
  function parseCsvRecords2(input, firstRecordOnly = false) {
    if (input.length > MAX_INPUT_CHARACTERS)
      return { rows: [], error: "Use 5,000,000 characters or fewer." };
    const text = input.replace(/^\uFEFF/, "");
    const rows = [];
    let cells = 0;
    let fields = [];
    let field = "";
    let quoted = false;
    let closedQuote = false;
    let recordStarted = false;
    for (let i = 0; i < text.length; i++) {
      const character = text.charAt(i);
      if (quoted) {
        if (character === '"') {
          if (text.charAt(i + 1) === '"') {
            field += '"';
            i += 1;
          } else {
            quoted = false;
            closedQuote = true;
          }
        } else {
          field += character;
        }
        continue;
      }
      if (closedQuote && character !== "," && character !== "\r" && character !== "\n") {
        return {
          rows: [],
          error: `Unexpected text after a closing quote in record ${String(rows.length + 1)}.`
        };
      }
      if (character === '"') {
        if (field.length > 0)
          return {
            rows: [],
            error: `Unexpected quote in record ${String(rows.length + 1)}.`
          };
        quoted = true;
        recordStarted = true;
      } else if (character === ",") {
        if (fields.length >= MAX_COLUMNS - 1)
          return { rows: [], error: "Use 1,000 columns or fewer." };
        fields.push(field);
        field = "";
        closedQuote = false;
        recordStarted = true;
      } else if (character === "\r" || character === "\n") {
        if (recordStarted || fields.length > 0 || field.length > 0) {
          fields.push(field);
          cells += fields.length;
          if (cells > MAX_CELLS)
            return {
              rows: [],
              error: "Use 1,000,000 cells or fewer, including headers."
            };
          if (rows.length >= MAX_DATA_ROWS + 1)
            return { rows: [], error: "Use 100,000 data rows or fewer." };
          rows.push(fields);
          if (firstRecordOnly) return { rows, error: null };
        }
        fields = [];
        field = "";
        closedQuote = false;
        recordStarted = false;
        if (character === "\r" && text.charAt(i + 1) === "\n") i += 1;
      } else {
        field += character;
        recordStarted = true;
      }
    }
    if (quoted)
      return {
        rows: [],
        error: `Unclosed quote in record ${String(rows.length + 1)}.`
      };
    if (recordStarted || fields.length > 0 || field.length > 0) {
      fields.push(field);
      cells += fields.length;
      if (cells > MAX_CELLS)
        return {
          rows: [],
          error: "Use 1,000,000 cells or fewer, including headers."
        };
      if (rows.length >= MAX_DATA_ROWS + 1)
        return { rows: [], error: "Use 100,000 data rows or fewer." };
      rows.push(fields);
    }
    return { rows, error: null };
  }
  __name(parseCsvRecords2, "parseCsvRecords");
  function parseCsvLine2(line) {
    return parseCsvRecords2(line, true).rows[0] ?? [];
  }
  __name(parseCsvLine2, "parseCsvLine");
  function parseCsv3(input) {
    const parsed = parseCsvRecords2(input);
    if (parsed.error) return { columns: [], rows: [], error: parsed.error };
    const records = parsed.rows;
    if (records.length === 0) {
      return { columns: [], rows: [], error: null };
    }
    const headerFields = records[0] ?? [];
    if (headerFields.length === 0 || headerFields.every((h) => h === "")) {
      return { columns: [], rows: [], error: "Header row is empty." };
    }
    const { names, renamed } = normalizeHeaderNames2(headerFields);
    const rows = [];
    for (let r = 1; r < records.length; r++) {
      const fields = records[r] ?? [];
      if (fields.length !== headerFields.length) {
        return {
          columns: [],
          rows: [],
          error: `Row ${String(r + 1)} has ${String(fields.length)} fields but the header has ${String(headerFields.length)}.`
        };
      }
      rows.push(fields);
    }
    const columns = names.map((name, index) => {
      const values = rows.map((row) => row[index] ?? "");
      const inferredType = inferColumnType2(values);
      return {
        originalName: headerFields[index] ?? "",
        name,
        inferredType,
        type: inferredType,
        renamed: renamed[index] ?? false
      };
    });
    return { columns, rows, error: null };
  }
  __name(parseCsv3, "parseCsv");
  const VARIANT_MARKER = "__EAGLESHEET_VARIANT__";
  function jsonScalarToSample(value) {
    if (value === null || value === void 0) return "";
    if (typeof value === "object") return VARIANT_MARKER;
    if (typeof value === "boolean") return value ? "true" : "false";
    if (typeof value === "number") return String(value);
    if (typeof value === "string") return value;
    if (typeof value === "bigint") return value.toString();
    return "";
  }
  __name(jsonScalarToSample, "jsonScalarToSample");
  function validateJsonForLoad(text) {
    const stack = [];
    for (let i = 0; i < text.length; i += 1) {
      const character = text.charAt(i);
      if (character === '"') {
        const start = i;
        for (i += 1; i < text.length; i += 1) {
          if (text.charAt(i) === "\\") i += 1;
          else if (text.charAt(i) === '"') break;
        }
        const object = stack[stack.length - 1];
        if (object?.expectsKey) {
          const key = JSON.parse(text.slice(start, i + 1));
          if (object.keys.has(key))
            throw new Error(
              "Duplicate JSON property name. Rename it before generating load SQL."
            );
          object.keys.add(key);
        }
      } else if (character === "{" || character === "[") {
        stack.push(
          character === "{" ? { keys: /* @__PURE__ */ new Set(), expectsKey: true } : null
        );
      } else if (character === "}" || character === "]") {
        stack.pop();
      } else if (character === ":" || character === ",") {
        const object = stack[stack.length - 1];
        if (object) object.expectsKey = character === ",";
      } else if (character === "-" || /[0-9]/u.test(character)) {
        const start = i;
        while (i + 1 < text.length && /[0-9.eE+-]/u.test(text.charAt(i + 1)))
          i += 1;
        const number = text.slice(start, i + 1);
        const coefficient = number.replace(/^-/, "").split(/[eE]/u)[0] ?? "";
        const significant = coefficient.replace(".", "").replace(/^0+|0+$/gu, "");
        let unsafe;
        if (/[eE]/u.test(number)) {
          const numeric = Number(number);
          unsafe = !Number.isFinite(numeric) || numeric === 0 && significant !== "" || significant.length > 15;
        } else {
          const [integer = "", fraction = ""] = coefficient.split(".");
          const digits = integer.replace(/^0+/u, "").length + fraction.length;
          unsafe = digits > 38 || fraction.length > 37;
        }
        if (unsafe)
          throw new Error(
            "A JSON number exceeds Snowflake's exact loading range. Quote large or high-precision values before generating load SQL."
          );
      }
    }
  }
  __name(validateJsonForLoad, "validateJsonForLoad");
  function preserveJsonNumbers(input) {
    let output = "";
    let inString = false;
    for (let index = 0; index < input.length; index += 1) {
      const character = input.charAt(index);
      if (inString) {
        output += character;
        if (character === "\\") {
          index += 1;
          output += input.charAt(index);
        } else if (character === '"') inString = false;
      } else if (character === '"') {
        inString = true;
        output += character;
      } else if (character === "-" || /[0-9]/u.test(character)) {
        let number = character;
        while (index + 1 < input.length && /[0-9.eE+-]/u.test(input.charAt(index + 1))) {
          index += 1;
          number += input.charAt(index);
        }
        output += JSON.stringify(number);
      } else output += character;
    }
    return output;
  }
  __name(preserveJsonNumbers, "preserveJsonNumbers");
  function parseJson2(input) {
    if (input.length > MAX_INPUT_CHARACTERS)
      return {
        columns: [],
        rows: [],
        error: "Use 5,000,000 characters or fewer."
      };
    let parsed;
    try {
      const text = input.replace(/^\uFEFF/u, "");
      JSON.parse(text);
    } catch {
      return { columns: [], rows: [], error: "Sample is not valid JSON." };
    }
    try {
      const text = input.replace(/^\uFEFF/u, "");
      validateJsonForLoad(text);
      parsed = JSON.parse(preserveJsonNumbers(text));
    } catch (error) {
      return {
        columns: [],
        rows: [],
        error: error instanceof Error ? error.message : "Sample is not valid JSON."
      };
    }
    const records = [];
    if (Array.isArray(parsed)) {
      if (parsed.length > MAX_DATA_ROWS)
        return {
          columns: [],
          rows: [],
          error: "Use 100,000 data rows or fewer."
        };
      for (let i = 0; i < parsed.length; i++) {
        const item = parsed[i];
        if (item === null || typeof item !== "object" || Array.isArray(item)) {
          return {
            columns: [],
            rows: [],
            error: `Array item ${String(i)} is not a JSON object.`
          };
        }
        records.push(item);
      }
    } else if (parsed !== null && typeof parsed === "object") {
      records.push(parsed);
    } else {
      return {
        columns: [],
        rows: [],
        error: "JSON sample must be an object or an array of objects."
      };
    }
    if (records.length === 0) {
      return { columns: [], rows: [], error: "JSON array is empty." };
    }
    const headerFields = [];
    const seen = /* @__PURE__ */ new Set();
    for (const record of records) {
      for (const key of Object.keys(record)) {
        if (!seen.has(key)) {
          if (headerFields.length >= MAX_COLUMNS)
            return {
              columns: [],
              rows: [],
              error: "Use 1,000 columns or fewer."
            };
          seen.add(key);
          headerFields.push(key);
        }
      }
    }
    if (headerFields.length === 0) {
      return { columns: [], rows: [], error: "JSON objects have no fields." };
    }
    if (headerFields.some((key) => key === "")) {
      return {
        columns: [],
        rows: [],
        error: "JSON contains an empty property name. Rename it before generating load SQL."
      };
    }
    if ((records.length + 1) * headerFields.length > MAX_CELLS)
      return {
        columns: [],
        rows: [],
        error: "Use 1,000,000 cells or fewer, including headers."
      };
    const { names, renamed } = normalizeHeaderNames2(headerFields);
    const rows = records.map(
      (record) => headerFields.map(
        (key) => jsonScalarToSample(
          Object.hasOwn(record, key) ? record[key] : void 0
        )
      )
    );
    const columns = names.map((name, index) => {
      const values = rows.map((row) => row[index] ?? "");
      const inferredType = records.some((record) => {
        const value = record[headerFields[index] ?? ""];
        return Object.hasOwn(record, headerFields[index] ?? "") && value !== null && typeof value === "object";
      }) ? "VARIANT" : inferColumnType2(
        values.filter((_, rowIndex) => {
          const record = records[rowIndex];
          if (!record) return false;
          const value = Object.hasOwn(
            record,
            headerFields[index] ?? ""
          ) ? record[headerFields[index] ?? ""] : void 0;
          return value !== null && value !== void 0;
        }),
        false
      );
      return {
        originalName: headerFields[index] ?? "",
        name,
        inferredType,
        type: inferredType,
        renamed: renamed[index] ?? false
      };
    });
    return { columns, rows, error: null };
  }
  __name(parseJson2, "parseJson");
  function parseSample2(input, format) {
    if (input.length > MAX_INPUT_CHARACTERS)
      return {
        columns: [],
        rows: [],
        error: "Use 5,000,000 characters or fewer."
      };
    if (!input.trim()) return { columns: [], rows: [], error: null };
    return format === "json" ? parseJson2(input) : parseCsv3(input);
  }
  __name(parseSample2, "parseSample");
  const INT_RE = /^[+-]?\d{1,38}$/;
  const DEC_RE = /^[+-]?(?:\d+\.\d*|\.\d+)$/;
  const SCI_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)[eE][+-]?\d+$/;
  const BOOL_RE = /^(true|false|t|f|yes|no)$/i;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME_RE = /^\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;
  const TS_NTZ_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;
  const TS_TZ_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
  function validDate(value) {
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const day = Number(value.slice(8, 10));
    if (year < 1 || month < 1 || month > 12 || day < 1) return false;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day <= (days[month - 1] ?? 0);
  }
  __name(validDate, "validDate");
  function validTime(value) {
    return Number(value.slice(0, 2)) < 24 && Number(value.slice(3, 5)) < 60 && Number(value.slice(6, 8)) < 60 && (value.split(".")[1]?.length ?? 0) <= 9;
  }
  __name(validTime, "validTime");
  function validTimestamp(value, zoned) {
    if (!validDate(value.slice(0, 10))) return false;
    const time = value.slice(11).replace(/(?:Z|[+-]\d{2}:\d{2})$/u, "");
    if (!validTime(time)) return false;
    if (!zoned || value.endsWith("Z")) return true;
    const zone = value.slice(-5);
    const hour = Number(zone.slice(0, 2));
    const minute = Number(zone.slice(3));
    return hour <= 14 && minute < 60 && (hour < 14 || minute === 0);
  }
  __name(validTimestamp, "validTimestamp");
  function classify(value) {
    if (value === "Infinity" || value === "-Infinity" || value === "NaN") {
      return "float";
    }
    if (/^[+-]?0\d/u.test(value)) return "varchar";
    if (SCI_RE.test(value)) {
      const numeric = Number(value);
      const significant = value.split(/[eE]/u)[0]?.replace(/[^0-9]/gu, "").replace(/^0+/u, "") ?? "";
      return Number.isFinite(numeric) && significant.length <= 15 && (numeric !== 0 || /^[-+]?0+(?:\.0+)?[eE]/u.test(value)) ? "float" : "varchar";
    }
    if (INT_RE.test(value)) return "int";
    if (DEC_RE.test(value)) return "dec";
    if (BOOL_RE.test(value)) return "bool";
    if (DATE_RE.test(value) && validDate(value)) return "date";
    if (TIME_RE.test(value) && validTime(value)) return "time";
    if (TS_TZ_RE.test(value) && validTimestamp(value, true)) return "ts_tz";
    if (TS_NTZ_RE.test(value) && validTimestamp(value, false)) return "ts_ntz";
    return "varchar";
  }
  __name(classify, "classify");
  function decimalParts(value) {
    const raw = value.replace(/^[+-]/, "");
    const pieces = raw.split(".");
    const intPart = pieces[0] ?? "";
    const fracPart = pieces[1] ?? "";
    return {
      intDigits: intPart.replace(/^0+/u, "").length,
      scale: fracPart.length
    };
  }
  __name(decimalParts, "decimalParts");
  function inferColumnType2(values, useMissingTokens = true) {
    const present = useMissingTokens ? values.filter((value) => !isMissing2(value)) : values;
    if (present.length === 0) return "VARCHAR";
    const kinds = present.map(classify);
    if (kinds.every((k) => k === "bool")) return "BOOLEAN";
    if (kinds.every((k) => k === "date")) return "DATE";
    if (kinds.every((k) => k === "time")) return "TIME";
    if (kinds.every((k) => k === "ts_tz")) return "TIMESTAMP_TZ";
    if (kinds.every((k) => k === "ts_ntz")) return "TIMESTAMP_NTZ";
    if (kinds.every((k) => k === "ts_ntz" || k === "ts_tz")) {
      return "VARCHAR";
    }
    if (kinds.every((k) => k === "float" || k === "int" || k === "dec")) {
      if (kinds.some((k) => k === "float")) {
        const tooPrecise = present.some(
          (value, index) => kinds[index] !== "float" && value.replace(/[^0-9]/gu, "").replace(/^0+/u, "").length > 15
        );
        return tooPrecise ? "VARCHAR" : "FLOAT";
      }
      if (kinds.every((k) => k === "int")) return "NUMBER(38,0)";
      let maxInt = 0;
      let maxScale = 0;
      for (const value of present) {
        if (classify(value) === "int") {
          const digits = value.replace(/^[+-]/, "").length;
          maxInt = Math.max(maxInt, digits);
        } else {
          const parts = decimalParts(value);
          maxInt = Math.max(maxInt, parts.intDigits);
          maxScale = Math.max(maxScale, parts.scale);
        }
      }
      const precision = Math.max(1, maxInt + maxScale);
      if (precision > 38 || maxScale > 37) return "VARCHAR";
      return `NUMBER(${String(precision)},${String(maxScale)})`;
    }
    return "VARCHAR";
  }
  __name(inferColumnType2, "inferColumnType");
  const BASE_OVERRIDE_TYPES2 = [
    "NUMBER(38,0)",
    "NUMBER(18,2)",
    "NUMBER(12,2)",
    "FLOAT",
    "BOOLEAN",
    "DATE",
    "TIME",
    "TIMESTAMP_NTZ",
    "TIMESTAMP_TZ",
    "VARIANT",
    "VARCHAR"
  ];
  function typeOptionsFor2(inferred) {
    const options = /* @__PURE__ */ new Set([inferred, ...BASE_OVERRIDE_TYPES2]);
    return [...options];
  }
  __name(typeOptionsFor2, "typeOptionsFor");
  function alignCreateTable2(tableName, columns) {
    const nameWidth = columns.reduce(
      (width, column) => Math.max(width, column.name.length),
      1
    );
    const lines = columns.map((column) => {
      const padding = " ".repeat(nameWidth - column.name.length);
      return `  ${column.name}${padding} ${column.type}`;
    });
    return `CREATE OR REPLACE TABLE ${tableName} (
${lines.join(",\n")}
);`;
  }
  __name(alignCreateTable2, "alignCreateTable");
  function generateCreateTableSql2(tableNameRaw, columns) {
    if (columns.length === 0) return "";
    const tableName = normalizeHeaderNames2([tableNameRaw || "MY_TABLE"]).names[0] ?? "MY_TABLE";
    return alignCreateTable2(
      tableName,
      columns.map((column) => ({ name: column.name, type: column.type }))
    );
  }
  __name(generateCreateTableSql2, "generateCreateTableSql");
  function derivedObjectName(tableName, suffix) {
    return `${tableName.slice(0, 255 - suffix.length)}${suffix}`;
  }
  __name(derivedObjectName, "derivedObjectName");
  function resolvedTableName2(tableNameRaw) {
    return normalizeHeaderNames2([tableNameRaw || "MY_TABLE"]).names[0] ?? "MY_TABLE";
  }
  __name(resolvedTableName2, "resolvedTableName");
  function generateCsvLoadSql2(tableNameRaw) {
    const tableName = resolvedTableName2(tableNameRaw);
    const formatName = derivedObjectName(tableName, "_CSV_FORMAT");
    return [
      `CREATE OR REPLACE FILE FORMAT ${formatName}`,
      `  TYPE = CSV`,
      `  FIELD_DELIMITER = ','`,
      `  SKIP_HEADER = 1`,
      `  FIELD_OPTIONALLY_ENCLOSED_BY = '"'`,
      `  TRIM_SPACE = FALSE`,
      `  ESCAPE_UNENCLOSED_FIELD = NONE`,
      `  NULL_IF = ('', 'NULL', 'null', '\\\\N')`,
      `  EMPTY_FIELD_AS_NULL = TRUE;`,
      ``,
      `COPY INTO ${tableName}`,
      `FROM @MY_STAGE/path/`,
      `FILE_FORMAT = (FORMAT_NAME = ${formatName})`,
      `ON_ERROR = ABORT_STATEMENT;`
    ].join("\n");
  }
  __name(generateCsvLoadSql2, "generateCsvLoadSql");
  function jsonPath(originalKey) {
    if (/^[A-Za-z_][A-Za-z0-9_$]*$/.test(originalKey)) {
      return `RAW_DATA:${originalKey}`;
    }
    if (originalKey === "") return `RAW_DATA:""`;
    const escaped = originalKey.replace(/\\/gu, "\\\\").replace(/'/gu, "''");
    return `GET(RAW_DATA, '${escaped}')`;
  }
  __name(jsonPath, "jsonPath");
  function generateJsonLoadSql2(tableNameRaw, columns) {
    if (columns.length === 0) return "";
    const tableName = resolvedTableName2(tableNameRaw);
    const formatName = derivedObjectName(tableName, "_JSON_FORMAT");
    const rawTable = derivedObjectName(tableName, "_RAW");
    const insertCols = columns.map((column) => column.name).join(", ");
    const selectCols = columns.map(
      (column) => `  STRIP_NULL_VALUE(${jsonPath(column.originalName)})::${column.type}`
    ).join(",\n");
    return [
      `CREATE OR REPLACE FILE FORMAT ${formatName}`,
      `  TYPE = JSON`,
      `  STRIP_OUTER_ARRAY = TRUE;`,
      ``,
      `CREATE OR REPLACE TABLE ${rawTable} (RAW_DATA VARIANT);`,
      ``,
      `COPY INTO ${rawTable} (RAW_DATA)`,
      `FROM @MY_STAGE/path/`,
      `FILE_FORMAT = (FORMAT_NAME = ${formatName})`,
      `ON_ERROR = ABORT_STATEMENT;`,
      ``,
      `INSERT INTO ${tableName} (${insertCols})`,
      `SELECT`,
      selectCols,
      `FROM ${rawTable};`
    ].join("\n");
  }
  __name(generateJsonLoadSql2, "generateJsonLoadSql");
  function generateLoadSql2(tableNameRaw, columns, format) {
    return format === "json" ? generateJsonLoadSql2(tableNameRaw, columns) : generateCsvLoadSql2(tableNameRaw);
  }
  __name(generateLoadSql2, "generateLoadSql");
  function defaultKeyColumnNames2(columns) {
    const idColumn = columns.find((column) => column.name.endsWith("_ID"));
    if (idColumn) return [idColumn.name];
    if (columns[0]) return [columns[0].name];
    return [];
  }
  __name(defaultKeyColumnNames2, "defaultKeyColumnNames");
  function generateMergeSql2(tableNameRaw, columns, keyNames) {
    const tableName = resolvedTableName2(tableNameRaw);
    const staging = derivedObjectName(tableName, "_STAGING");
    const keys = columns.filter((column) => keyNames.includes(column.name));
    const nonKeys = columns.filter((column) => !keyNames.includes(column.name));
    if (columns.length === 0 || keys.length === 0) return "";
    const onClause = keys.map((column) => `t.${column.name} = s.${column.name}`).join(" AND ");
    const lines = [
      `MERGE INTO ${tableName} AS t`,
      `USING ${staging} AS s`,
      `  ON ${onClause}`
    ];
    if (nonKeys.length > 0) {
      const nameWidth = nonKeys.reduce(
        (width, column) => Math.max(width, column.name.length),
        1
      );
      const updates = nonKeys.map((column) => {
        const padding = " ".repeat(nameWidth - column.name.length);
        return `  t.${column.name}${padding} = s.${column.name}`;
      });
      lines.push(`WHEN MATCHED THEN UPDATE SET`);
      lines.push(updates.join(",\n"));
    }
    const insertCols = columns.map((column) => column.name).join(", ");
    const insertVals = columns.map((column) => `s.${column.name}`).join(", ");
    lines.push(`WHEN NOT MATCHED THEN INSERT (`);
    lines.push(`  ${insertCols}`);
    lines.push(`) VALUES (`);
    lines.push(`  ${insertVals}`);
    lines.push(`);`);
    return lines.join("\n");
  }
  __name(generateMergeSql2, "generateMergeSql");
  return {
    detectFormat: detectFormat2,
    isMissing: isMissing2,
    normalizeIdentifier: normalizeIdentifier2,
    normalizeHeaderNames: normalizeHeaderNames2,
    parseCsvRecords: parseCsvRecords2,
    parseCsvLine: parseCsvLine2,
    parseCsv: parseCsv3,
    parseJson: parseJson2,
    parseSample: parseSample2,
    inferColumnType: inferColumnType2,
    BASE_OVERRIDE_TYPES: BASE_OVERRIDE_TYPES2,
    typeOptionsFor: typeOptionsFor2,
    alignCreateTable: alignCreateTable2,
    generateCreateTableSql: generateCreateTableSql2,
    resolvedTableName: resolvedTableName2,
    generateCsvLoadSql: generateCsvLoadSql2,
    generateJsonLoadSql: generateJsonLoadSql2,
    generateLoadSql: generateLoadSql2,
    defaultKeyColumnNames: defaultKeyColumnNames2,
    generateMergeSql: generateMergeSql2
  };
}
__name(createScaffoldEngine, "createScaffoldEngine");
var {
  detectFormat,
  isMissing,
  normalizeIdentifier,
  normalizeHeaderNames,
  parseCsvRecords,
  parseCsvLine,
  parseCsv,
  parseJson,
  parseSample,
  inferColumnType,
  BASE_OVERRIDE_TYPES,
  typeOptionsFor,
  alignCreateTable,
  generateCreateTableSql,
  resolvedTableName,
  generateCsvLoadSql,
  generateJsonLoadSql,
  generateLoadSql,
  defaultKeyColumnNames,
  generateMergeSql
} = createScaffoldEngine();

// src/client-script.ts
var CLIENT_SCRIPT = `
(function () {
  var __name = function (target) { return target; };
  var engine = (${createScaffoldEngine.toString()})();
  var detectFormat = engine.detectFormat;
  var parseSample = engine.parseSample;
  var generateCreateTableSql = engine.generateCreateTableSql;
  var generateLoadSql = engine.generateLoadSql;
  var generateMergeSql = engine.generateMergeSql;
  var defaultKeyColumnNames = engine.defaultKeyColumnNames;
  var BASE_TYPES = engine.BASE_OVERRIDE_TYPES;
  var sample = document.getElementById("sample");
  var tableNameInput = document.getElementById("table-name");
  var formatInputs = document.querySelectorAll('input[name="format"]');
  var formatHint = document.getElementById("format-hint");
  var errorEl = document.getElementById("parse-error");
  var mappingEl = document.getElementById("column-mapping");
  var keysEl = document.getElementById("key-columns");
  var createSqlEl = document.getElementById("create-sql");
  var loadSqlEl = document.getElementById("load-sql");
  var mergeSqlEl = document.getElementById("merge-sql");
  var emptyState = document.getElementById("empty-state");
  var outputs = document.getElementById("outputs");
  var loadExampleBtn = document.getElementById("load-example");
  var sampleFile = document.getElementById("sample-file");
  var sampleFileBtn = document.getElementById("sample-file-btn");
  var fileNameEl = document.getElementById("file-name");
  var sampleUrlInput = document.getElementById("sample-url");
  var loadUrlBtn = document.getElementById("load-url");
  var seedUrlBtn = document.getElementById("seed-url");
  var userPickedFormat = false;
  var columnState = [];
  var keyNames = [];
  var debounceTimer = null;
  var sourceRevision = 0;
  var fetchController = null;
  var typeOverrides = Object.create(null);
  var MAX_FILE_BYTES = 2 * 1024 * 1024;
  var EXAMPLE_SAMPLE_URL = "https://cdn.jsdelivr.net/gh/plotly/datasets@master/iris.csv";

  var WORKED_EXAMPLE = [
    "order_id,customer_name,order_total,is_priority,ordered_at",
    "1001,Acme Corp,1234567890.12,true,2024-01-15 10:30:00",
    "1002,Beta Ltd,45.00,false,2024-01-16T14:22:01"
  ].join("\\n");

  function selectedFormat() {
    for (var i = 0; i < formatInputs.length; i++) {
      if (formatInputs[i].checked) return formatInputs[i].value;
    }
    return "csv";
  }

  function setFormat(format, fromAuto) {
    for (var i = 0; i < formatInputs.length; i++) {
      formatInputs[i].checked = formatInputs[i].value === format;
    }
    if (formatHint) {
      formatHint.textContent = fromAuto
        ? "Detected as " + format.toUpperCase() + "."
        : "Format set to " + format.toUpperCase() + ".";
    }
  }

  function typeOptions(inferred) {
    var seen = Object.create(null);
    var options = [];
    [inferred].concat(BASE_TYPES).forEach(function (type) {
      if (!seen[type]) { seen[type] = 1; options.push(type); }
    });
    return options;
  }

  function renderMapping(columns) {
    if (!columns.length) {
      mappingEl.innerHTML = "";
      mappingEl.hidden = true;
      keysEl.innerHTML = "";
      keysEl.hidden = true;
      return;
    }
    mappingEl.hidden = false;
    var renamed = columns.filter(function (c) { return c.renamed; });
    var html = '<h2>Columns</h2>';
    if (renamed.length) {
      html += '<p class="mapping-note">Renamed for Snowflake identifiers: ' +
        renamed.map(function (c) {
          return '<span class="mono">' + escapeHtml(c.originalName) + '</span> \u2192 <span class="mono">' + escapeHtml(c.name) + '</span>';
        }).join("; ") + '.</p>';
    }
    html += '<div class="column-list">';
    columns.forEach(function (column, index) {
      html += '<div class="column-row">' +
        '<span class="mono col-name">' + escapeHtml(column.name) + '</span>' +
        '<label class="sr-only" for="type-' + index + '">Type for ' + escapeHtml(column.name) + '</label>' +
        '<select id="type-' + index + '" data-index="' + index + '">' +
        typeOptions(column.inferredType).map(function (type) {
          return '<option value="' + escapeHtml(type) + '"' + (type === column.type ? ' selected' : '') + '>' + escapeHtml(type) + '</option>';
        }).join("") +
        '</select></div>';
    });
    html += '</div>';
    mappingEl.innerHTML = html;
    mappingEl.querySelectorAll("select").forEach(function (select) {
      select.addEventListener("change", function () {
        var idx = Number(select.getAttribute("data-index"));
        columnState[idx].type = select.value;
        typeOverrides[columnState[idx].name] = select.value;
        renderOutputs();
      });
    });

    keysEl.hidden = false;
    var keyHtml = '<h2>MERGE keys</h2><div class="key-list">';
    columns.forEach(function (column) {
      var checked = keyNames.indexOf(column.name) !== -1 ? " checked" : "";
      keyHtml += '<label class="key-option"><input type="checkbox" data-key="' +
        escapeHtml(column.name) + '"' + checked + ' /> <span class="mono">' +
        escapeHtml(column.name) + '</span></label>';
    });
    keyHtml += '</div>';
    keysEl.innerHTML = keyHtml;
    keysEl.querySelectorAll('input[type="checkbox"]').forEach(function (box) {
      box.addEventListener("change", function () {
        keyNames = [];
        keysEl.querySelectorAll('input[type="checkbox"]').forEach(function (item) {
          if (item.checked) keyNames.push(item.getAttribute("data-key"));
        });
        if (!keyNames.length && columnState[0]) {
          keyNames = [columnState[0].name];
          renderMapping(columnState);
          return;
        }
        renderOutputs();
      });
    });
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" })[ch];
    });
  }

  function setOutputVisibility(hasOutput) {
    outputs.hidden = !hasOutput;
    emptyState.hidden = hasOutput || Boolean(sample.value.trim());
  }

  function renderOutputs() {
    if (!columnState.length) {
      createSqlEl.textContent = "";
      loadSqlEl.textContent = "";
      mergeSqlEl.textContent = "";
      setOutputVisibility(false);
      return;
    }
    createSqlEl.textContent = generateCreateTableSql(tableNameInput.value, columnState);
    loadSqlEl.textContent = generateLoadSql(tableNameInput.value, columnState, selectedFormat());
    mergeSqlEl.textContent = generateMergeSql(tableNameInput.value, columnState, keyNames);
    setOutputVisibility(true);
  }

  function regenerate() {
    clearTimeout(debounceTimer);
    var format = selectedFormat();
    errorEl.hidden = true;
    errorEl.textContent = "";
    if (!sample.value.trim()) {
      columnState = [];
      keyNames = [];
      renderMapping([]);
      renderOutputs();
      return;
    }
    var parsed = parseSample(sample.value, format);
    if (parsed.error) {
      columnState = [];
      keyNames = [];
      renderMapping([]);
      createSqlEl.textContent = "";
      loadSqlEl.textContent = "";
      mergeSqlEl.textContent = "";
      setOutputVisibility(false);
      errorEl.hidden = false;
      errorEl.textContent = parsed.error;
      return;
    }
    var previousKeys = keyNames.slice();
    columnState = parsed.columns.map(function (column) {
      if (Object.prototype.hasOwnProperty.call(typeOverrides, column.name)) {
        column.type = typeOverrides[column.name];
      }
      return column;
    });
    var available = Object.create(null);
    columnState.forEach(function (column) { available[column.name] = 1; });
    keyNames = previousKeys.filter(function (name) { return available[name]; });
    if (!keyNames.length) keyNames = defaultKeyColumnNames(columnState);
    renderMapping(columnState);
    renderOutputs();
  }

  function scheduleRegenerate() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(regenerate, 180);
  }

  function onSampleInput() {
    if (!userPickedFormat) setFormat(detectFormat(sample.value), true);
    scheduleRegenerate();
  }

  for (var i = 0; i < formatInputs.length; i++) {
    formatInputs[i].addEventListener("change", function () {
      cancelPendingSource();
      userPickedFormat = true;
      setFormat(selectedFormat(), false);
      scheduleRegenerate();
    });
  }

  function formatFromFilename(name) {
    var lower = String(name || "").toLowerCase();
    if (lower.endsWith(".json")) return "json";
    if (lower.endsWith(".csv") || lower.endsWith(".txt")) return "csv";
    return null;
  }

  function showError(message) {
    errorEl.hidden = false;
    errorEl.textContent = message;
  }

  function clearError() {
    errorEl.hidden = true;
    errorEl.textContent = "";
  }

  function loadSampleText(text, filename) {
    typeOverrides = Object.create(null);
    sample.value = text;
    if (fileNameEl) fileNameEl.textContent = filename || "";
    var fromName = formatFromFilename(filename);
    var format = fromName || detectFormat(text);
    userPickedFormat = false;
    setFormat(format, true);
    regenerate();
  }

  function onFileSelected(file) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      showError("File is larger than 2 MB. Use a smaller sample.");
      sampleFile.value = "";
      return;
    }
    cancelPendingSource();
    var revision = sourceRevision;
    var reader = new FileReader();
    reader.onload = function () {
      if (revision !== sourceRevision) return;
      var text = typeof reader.result === "string" ? reader.result : "";
      clearError();
      loadSampleText(text, file.name);
      sampleFile.value = "";
    };
    reader.onerror = function () {
      if (revision !== sourceRevision) return;
      showError("Could not read that file.");
      sampleFile.value = "";
    };
    reader.readAsText(file);
  }

  function filenameFromUrl(url) {
    var parts = url.pathname.split("/").filter(Boolean);
    return parts.length ? parts[parts.length - 1] : "remote";
  }

  function cancelPendingSource() {
    sourceRevision += 1;
    if (fetchController) fetchController.abort();
    fetchController = null;
    setUrlBusy(false);
  }

  function setUrlBusy(busy) {
    if (loadUrlBtn) loadUrlBtn.disabled = busy;
    if (seedUrlBtn) seedUrlBtn.disabled = busy;
    if (loadUrlBtn) loadUrlBtn.textContent = busy ? "Loading\u2026" : "Load URL";
  }

  function loadFromUrl(rawUrl) {
    var trimmed = String(rawUrl || "").trim();
    if (!trimmed) {
      showError("Enter a public https URL to a CSV or JSON file.");
      return;
    }
    var url;
    try {
      url = new URL(trimmed);
    } catch (e) {
      showError("That is not a valid URL.");
      return;
    }
    if (url.protocol !== "https:") {
      showError("Use an https URL. http and other schemes are blocked.");
      return;
    }
    cancelPendingSource();
    var revision = sourceRevision;
    fetchController = new AbortController();
    setUrlBusy(true);
    clearError();
    fetch(url.toString(), { method: "GET", redirect: "follow", credentials: "omit", signal: fetchController.signal })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("URL returned status " + response.status + ".");
        }
        var declared = Number(response.headers.get("content-length") || "0");
        if (Number.isFinite(declared) && declared > MAX_FILE_BYTES) {
          throw new Error("File is larger than 2 MB. Use a smaller sample.");
        }
        return response.text().then(function (text) {
          var bytes = new TextEncoder().encode(text).byteLength;
          if (bytes > MAX_FILE_BYTES) {
            throw new Error("File is larger than 2 MB. Use a smaller sample.");
          }
          if (!text.trim()) {
            throw new Error("URL returned an empty body.");
          }
          return { text: text, name: filenameFromUrl(url) };
        });
      })
      .then(function (result) {
        if (revision !== sourceRevision) return;
        if (sampleUrlInput) sampleUrlInput.value = url.toString();
        loadSampleText(result.text, result.name);
      })
      .catch(function (err) {
        if (revision !== sourceRevision) return;
        var message = err && err.message ? err.message : "Could not fetch that URL.";
        if (/Failed to fetch|NetworkError|TypeError/i.test(String(message))) {
          message = "Could not fetch that URL. It may block browser requests (CORS) or be unreachable.";
        }
        showError(message);
      })
      .then(function () {
        if (revision !== sourceRevision) return;
        fetchController = null;
        setUrlBusy(false);
      });
  }

  sample.addEventListener("input", function () {
    cancelPendingSource();
    if (fileNameEl) fileNameEl.textContent = "";
    onSampleInput();
  });
  tableNameInput.addEventListener("input", scheduleRegenerate);
  if (sampleFileBtn && sampleFile) {
    sampleFileBtn.addEventListener("click", function () { sampleFile.click(); });
    sampleFile.addEventListener("change", function () {
      var file = sampleFile.files && sampleFile.files[0];
      onFileSelected(file);
    });
  }
  if (loadUrlBtn) {
    loadUrlBtn.addEventListener("click", function () {
      loadFromUrl(sampleUrlInput ? sampleUrlInput.value : "");
    });
  }
  if (sampleUrlInput) {
    sampleUrlInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        loadFromUrl(sampleUrlInput.value);
      }
    });
  }
  if (seedUrlBtn) {
    seedUrlBtn.addEventListener("click", function () {
      if (sampleUrlInput) sampleUrlInput.value = EXAMPLE_SAMPLE_URL;
      loadFromUrl(EXAMPLE_SAMPLE_URL);
    });
  }
  loadExampleBtn.addEventListener("click", function () {
    cancelPendingSource();
    typeOverrides = Object.create(null);
    userPickedFormat = false;
    tableNameInput.value = "MY_TABLE";
    if (fileNameEl) fileNameEl.textContent = "";
    sample.value = WORKED_EXAMPLE;
    setFormat("csv", true);
    regenerate();
  });
  document.querySelectorAll("[data-copy]").forEach(function (button) {
    button.setAttribute("aria-live", "polite");
    button.addEventListener("click", async function () {
      regenerate();
      var targetId = button.getAttribute("data-copy");
      var target = document.getElementById(targetId);
      var text = target ? target.textContent || "" : "";
      if (!text) return;
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(text);
        button.textContent = "Copied";
      } catch (_) {
        button.textContent = "Copy failed";
      }
      setTimeout(function () { button.textContent = "Copy"; }, 1600);
    });
  });
  setFormat(detectFormat(sample.value), true);
  regenerate();
})();
`;

// src/convert-page.ts
function renderConvertBody() {
  return `
    <h1>CSV \u2194 JSON</h1>
    <div class="format-row">
      <div class="format-toggle" role="group" aria-label="Conversion direction">
        <label><input type="radio" name="convert-direction" value="csv-json" checked /> CSV \u2192 JSON</label>
        <label><input type="radio" name="convert-direction" value="json-csv" /> JSON \u2192 CSV</label>
      </div>
      <label for="convert-delimiter">Separator
        <select id="convert-delimiter">
          <option value="comma">Comma (,)</option>
          <option value="tab">Tab</option>
          <option value="semicolon">Semicolon (;)</option>
        </select>
      </label>
    </div>
    <div class="tool-workspace">
      <section class="tool-panel">
        <div class="output-head">
          <label class="field-label" for="convert-input" id="convert-input-label">CSV</label>
          <button type="button" class="copy-btn" id="convert-clear">Clear</button>
        </div>
        <textarea id="convert-input" class="tool-input" spellcheck="false" placeholder="id,name&#10;1,Ada&#10;2,Grace"></textarea>
        <div class="sample-actions">
          <button type="button" class="example-btn" id="convert-example">Example</button>
          <input id="convert-file" type="file" accept=".csv,.tsv,.json,.txt,text/csv,text/tab-separated-values,application/json,text/plain" hidden />
          <button type="button" class="file-upload-btn" id="convert-file-button">Open file</button>
          <span id="convert-file-name" class="tool-status"></span>
        </div>
      </section>
      <section class="tool-panel">
        <div class="output-head">
          <h2 id="convert-output-label">JSON</h2>
          <div class="sample-actions" style="margin:0">
            <button type="button" class="copy-btn" id="convert-copy" disabled>Copy</button>
            <button type="button" class="copy-btn" id="convert-download" disabled>Download</button>
          </div>
        </div>
        <pre id="convert-output" class="tool-output" tabindex="0" aria-labelledby="convert-output-label"></pre>
      </section>
    </div>
    <p id="convert-error" class="error" role="alert" hidden></p>
    <p id="convert-status" class="tool-status" role="status" aria-live="polite"></p>
  `;
}
__name(renderConvertBody, "renderConvertBody");

// src/convert.ts
function createConverter() {
  const maxBytes = 5 * 1024 * 1024;
  const maxRows = 1e5;
  const maxCells = 1e6;
  function validateInputSize(input) {
    if (input.length > maxBytes || new TextEncoder().encode(input).byteLength > maxBytes) {
      throw new Error("Use 5 MB of text or less.");
    }
  }
  __name(validateInputSize, "validateInputSize");
  function validateDelimiter(delimiter) {
    if (delimiter !== "," && delimiter !== "	" && delimiter !== ";") {
      throw new Error("Choose comma, tab or semicolon as the separator.");
    }
  }
  __name(validateDelimiter, "validateDelimiter");
  function parseCsv3(input, delimiter = ",") {
    validateInputSize(input);
    validateDelimiter(delimiter);
    const text = input.replace(/^\uFEFF/u, "");
    if (!text) return [];
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    let closed = false;
    let fieldStarted = false;
    function finishField() {
      row.push(field);
      field = "";
      closed = false;
      fieldStarted = false;
    }
    __name(finishField, "finishField");
    for (let i = 0; i < text.length; i += 1) {
      const ch = text.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 1;
          } else {
            quoted = false;
            closed = true;
          }
        } else field += ch;
        continue;
      }
      if (ch === delimiter) {
        finishField();
      } else if (ch === "\n" || ch === "\r") {
        if (row.length || fieldStarted || closed) {
          finishField();
          rows.push(row);
          if (rows.length > maxRows + 1)
            throw new Error("Use 100,000 rows or fewer.");
        }
        row = [];
        if (ch === "\r" && text[i + 1] === "\n") i += 1;
      } else if (ch === '"' && !fieldStarted && !closed) {
        quoted = true;
        fieldStarted = true;
      } else {
        if (closed || ch === '"') {
          throw new Error(
            `Unexpected character in CSV row ${String(rows.length + 1)}.`
          );
        }
        field += ch;
        fieldStarted = true;
      }
    }
    if (quoted) throw new Error("Unclosed quoted CSV field.");
    if (row.length || fieldStarted || closed) {
      finishField();
      rows.push(row);
    }
    if (rows.length > maxRows + 1)
      throw new Error("Use 100,000 rows or fewer.");
    return rows;
  }
  __name(parseCsv3, "parseCsv");
  function csvField(value, delimiter) {
    const text = value === null || value === void 0 ? "" : typeof value === "string" ? value : typeof value === "number" || typeof value === "boolean" ? String(value) : JSON.stringify(value);
    return text.includes(delimiter) || /["\r\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text;
  }
  __name(csvField, "csvField");
  function decimalValue(token) {
    const [coefficient = "", power = "0"] = token.toLowerCase().split("e");
    const negative = coefficient.startsWith("-");
    const unsigned = negative ? coefficient.slice(1) : coefficient;
    const dot = unsigned.indexOf(".");
    const fractionLength = dot < 0 ? 0 : unsigned.length - dot - 1;
    const digits = unsigned.replace(".", "").replace(/^0+/u, "");
    if (!digits) return "0";
    const significant = digits.replace(/0+$/u, "");
    const exponent = Number(power) - fractionLength + digits.length - significant.length;
    if (!Number.isSafeInteger(exponent)) return null;
    return `${negative ? "-" : ""}${significant}e${String(exponent)}`;
  }
  __name(decimalValue, "decimalValue");
  function validateJsonValues(text) {
    const stack = [];
    for (let i = 0; i < text.length; i += 1) {
      const ch = text.charAt(i);
      if (ch === '"') {
        const start = i;
        for (i += 1; i < text.length; i += 1) {
          if (text.charAt(i) === "\\") i += 1;
          else if (text.charAt(i) === '"') break;
        }
        const object = stack[stack.length - 1];
        if (object?.expectsKey) {
          const key = JSON.parse(text.slice(start, i + 1));
          if (object.keys.has(key))
            throw new Error("Duplicate JSON key. Rename it before converting.");
          object.keys.add(key);
        }
      } else if (ch === "{" || ch === "[") {
        stack.push(ch === "{" ? { keys: /* @__PURE__ */ new Set(), expectsKey: true } : null);
        if (stack.length > 128)
          throw new Error("Use JSON nested 128 levels or fewer.");
      } else if (ch === "}" || ch === "]") {
        stack.pop();
      } else if (ch === ":" || ch === ",") {
        const object = stack[stack.length - 1];
        if (object) object.expectsKey = ch === ",";
      } else if (ch === "-" || ch >= "0" && ch <= "9") {
        const start = i;
        while (i + 1 < text.length && /[0-9eE+.-]/u.test(text.charAt(i + 1)))
          i += 1;
        const literal = text.slice(start, i + 1);
        const value = Number(literal);
        if (!Number.isFinite(value) || Number.isInteger(value) && !Number.isSafeInteger(value)) {
          throw new Error(
            "A JSON number exceeds the safe range. Quote large IDs to preserve their digits."
          );
        }
        const original = decimalValue(literal);
        if (original === null || original !== decimalValue(String(value))) {
          throw new Error(
            "A JSON number would lose precision. Quote it to preserve its digits."
          );
        }
      }
    }
  }
  __name(validateJsonValues, "validateJsonValues");
  function convertData2(input, direction = "csv-json", delimiter = ",") {
    validateInputSize(input);
    validateDelimiter(delimiter);
    if (!input.trim()) return { output: "", rows: 0, columns: 0 };
    if (direction === "csv-json") {
      const records2 = parseCsv3(input, delimiter);
      const headers2 = records2[0] ?? [];
      if (headers2.some((header) => !header.trim())) {
        throw new Error("Every CSV column needs a header.");
      }
      if (new Set(headers2).size !== headers2.length) {
        throw new Error(
          "Duplicate CSV headers. Rename them before converting."
        );
      }
      if ((records2.length - 1) * headers2.length > maxCells)
        throw new Error("Use 1,000,000 cells or fewer.");
      const data = records2.slice(1).map((values, index) => {
        if (values.length !== headers2.length) {
          throw new Error(
            `CSV row ${String(index + 2)} has ${String(values.length)} fields; expected ${String(headers2.length)}.`
          );
        }
        return Object.fromEntries(
          headers2.map((header, column) => [header, values[column] ?? ""])
        );
      });
      return {
        output: JSON.stringify(data, null, 2),
        rows: data.length,
        columns: headers2.length
      };
    }
    const parsed = JSON.parse(input.replace(/^\uFEFF/u, ""));
    validateJsonValues(input);
    if (!Array.isArray(parsed)) {
      throw new Error('Use a JSON array of objects, such as [{"id":1}].');
    }
    const records = parsed;
    if (records.length > maxRows) throw new Error("Use 100,000 rows or fewer.");
    const headers = [];
    const known = /* @__PURE__ */ new Set();
    for (const record of records) {
      if (!record || typeof record !== "object" || Array.isArray(record)) {
        throw new Error("Each JSON row must be an object.");
      }
      for (const key of Object.keys(record)) {
        if (!key.trim()) {
          throw new Error("Every JSON column needs a non-empty name.");
        }
        if (!known.has(key)) {
          known.add(key);
          headers.push(key);
        }
      }
    }
    if (records.length && !headers.length) {
      throw new Error("The JSON objects have no columns.");
    }
    if (!headers.length) return { output: "", rows: 0, columns: 0 };
    if (records.length * headers.length > maxCells)
      throw new Error("Use 1,000,000 cells or fewer.");
    const lines = [
      headers.map((header) => csvField(header, delimiter)).join(delimiter)
    ];
    for (const record of records) {
      const values = record;
      const cells = headers.map(
        (header) => csvField(
          Object.prototype.hasOwnProperty.call(values, header) ? values[header] : "",
          delimiter
        )
      );
      lines.push(
        cells.length === 1 && cells[0] === "" ? '""' : cells.join(delimiter)
      );
    }
    return {
      output: lines.join("\r\n") + "\r\n",
      rows: records.length,
      columns: headers.length
    };
  }
  __name(convertData2, "convertData");
  return { parseCsv: parseCsv3, convertData: convertData2 };
}
__name(createConverter, "createConverter");
var { parseCsv: parseCsv2, convertData } = createConverter();

// src/convert-script.ts
var CONVERT_SCRIPT = `
(function () {
  var __name = function (fn) { return fn; };
  var converter = (${createConverter.toString()})();
  var input = document.getElementById("convert-input");
  var output = document.getElementById("convert-output");
  var error = document.getElementById("convert-error");
  var status = document.getElementById("convert-status");
  var copy = document.getElementById("convert-copy");
  var download = document.getElementById("convert-download");
  var file = document.getElementById("convert-file");
  var fileName = document.getElementById("convert-file-name");
  var separator = document.getElementById("convert-delimiter");
  var timer;
  var copyTimer;
  var revision = 0;
  var resultRevision = -1;

  function direction() {
    return document.querySelector('input[name="convert-direction"]:checked').value;
  }
  function delimiter() {
    return separator.value === "tab" ? "\\t" : separator.value === "semicolon" ? ";" : ",";
  }
  function invalidate(message) {
    clearTimeout(timer);
    clearTimeout(copyTimer);
    output.textContent = "";
    output.setAttribute("aria-busy", "true");
    error.hidden = true;
    copy.disabled = true;
    copy.textContent = "Copy";
    download.disabled = true;
    resultRevision = -1;
    status.textContent = message;
  }
  function render() {
    clearTimeout(timer);
    error.hidden = true;
    output.setAttribute("aria-busy", "false");
    var toJson = direction() === "csv-json";
    var tableLabel = delimiter() === "\\t" ? "TSV" : "CSV";
    document.getElementById("convert-input-label").textContent = toJson ? tableLabel : "JSON";
    document.getElementById("convert-output-label").textContent = toJson ? "JSON" : tableLabel;
    input.placeholder = toJson ? "id" + delimiter() + "name\\n1" + delimiter() + "Ada" : '[{"id":1,"name":"Ada"}]';
    try {
      var result = converter.convertData(input.value, direction(), delimiter());
      output.textContent = result.output;
      resultRevision = revision;
      copy.disabled = !result.output;
      download.disabled = !result.output;
      status.textContent = input.value.trim()
        ? result.rows + " rows \xB7 " + result.columns + " columns" + (toJson ? " \xB7 values stay strings" : " \xB7 null / missing \u2192 empty cells \xB7 nested values \u2192 JSON")
        : "";
    } catch (e) {
      output.textContent = "";
      resultRevision = -1;
      copy.disabled = true;
      download.disabled = true;
      error.textContent = e instanceof Error ? e.message : "Could not convert this input.";
      error.hidden = false;
      status.textContent = "Fix the input to continue.";
    }
  }
  input.addEventListener("input", function () {
    revision += 1;
    fileName.textContent = "";
    invalidate("Converting\u2026");
    timer = setTimeout(render, 150);
  });
  document.querySelectorAll('input[name="convert-direction"]').forEach(function (control) {
    control.addEventListener("change", function () {
      revision += 1;
      invalidate("Converting\u2026");
      render();
    });
  });
  separator.addEventListener("change", function () {
    revision += 1;
    invalidate("Converting\u2026");
    render();
  });
  document.getElementById("convert-example").addEventListener("click", function () {
    revision += 1;
    fileName.textContent = "";
    invalidate("Converting\u2026");
    var example = [{ id: "001", name: "Ada", active: true }, { id: "002", name: "Grace, Hopper", active: false }];
    input.value = direction() === "csv-json"
      ? converter.convertData(JSON.stringify(example), "json-csv", delimiter()).output
      : JSON.stringify(example, null, 2);
    render();
  });
  document.getElementById("convert-clear").addEventListener("click", function () {
    revision += 1;
    input.value = "";
    file.value = "";
    fileName.textContent = "";
    invalidate("");
    render();
    input.focus();
  });
  document.getElementById("convert-file-button").addEventListener("click", function () { file.click(); });
  file.addEventListener("change", async function () {
    var selected = file.files && file.files[0];
    if (!selected) return;
    var current = ++revision;
    file.value = "";
    fileName.textContent = "";
    invalidate("Reading file\u2026");
    try {
      if (selected.size > 5 * 1024 * 1024) throw new Error("Choose a file no larger than 5 MB.");
      var bytes = new Uint8Array(await selected.arrayBuffer());
      if (current !== revision) return;
      var encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
      var text;
      try { text = new TextDecoder(encoding, { fatal: true }).decode(bytes); }
      catch (_) { throw new Error("Use a UTF-8 or UTF-16 text file."); }
      if (current !== revision) return;
      input.value = text;
      var mode = /\\.json$/i.test(selected.name) ? "json-csv" : /\\.(csv|tsv)$/i.test(selected.name) ? "csv-json" : direction();
      if (/\\.tsv$/i.test(selected.name)) separator.value = "tab";
      document.querySelector('input[name="convert-direction"][value="' + mode + '"]').checked = true;
      fileName.textContent = selected.name;
      render();
    } catch (e) {
      if (current !== revision) return;
      output.setAttribute("aria-busy", "false");
      error.textContent = e instanceof Error ? e.message : "Could not read this file.";
      error.hidden = false;
      status.textContent = "File was not loaded.";
    }
  });
  copy.addEventListener("click", async function () {
    if (copy.disabled || resultRevision !== revision) return;
    var copiedRevision = revision;
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(output.textContent);
      if (copiedRevision !== revision) return;
      copy.textContent = "Copied";
      clearTimeout(copyTimer);
      copyTimer = setTimeout(function () { copy.textContent = "Copy"; }, 1200);
    } catch (_) {
      if (copiedRevision !== revision) return;
      status.textContent = "Clipboard unavailable. Select the output and copy it.";
      var selection = window.getSelection();
      if (selection) {
        var range = document.createRange();
        range.selectNodeContents(output);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      output.focus();
    }
  });
  download.addEventListener("click", function () {
    if (download.disabled || resultRevision !== revision) return;
    var toJson = direction() === "csv-json";
    var isTsv = delimiter() === "\\t";
    var mime = toJson ? "application/json" : isTsv ? "text/tab-separated-values" : "text/csv";
    var url = URL.createObjectURL(new Blob([output.textContent], { type: mime + ";charset=utf-8" }));
    var link = document.createElement("a");
    link.href = url;
    link.download = toJson ? "converted.json" : isTsv ? "converted.tsv" : "converted.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });
  render();
})();
`;

// src/lint.ts
function createSqlScanner() {
  function scan(sql) {
    const tokens = [];
    let i = 0;
    while (i < sql.length) {
      const start = i;
      const ch = sql.charAt(i);
      const next = sql.charAt(i + 1);
      let kind = "punct";
      let closed = true;
      if (/\s/u.test(ch)) {
        kind = "space";
        while (i < sql.length && /\s/u.test(sql.charAt(i))) i += 1;
      } else if (ch === "-" && next === "-") {
        kind = "comment";
        i += 2;
        while (i < sql.length && !/[\r\n]/u.test(sql.charAt(i))) i += 1;
      } else if (ch === "/" && next === "*") {
        kind = "comment";
        const end = sql.indexOf("*/", i + 2);
        closed = end >= 0;
        i = closed ? end + 2 : sql.length;
      } else if (ch === "$" && next === "$") {
        kind = "string";
        const end = sql.indexOf("$$", i + 2);
        closed = end >= 0;
        i = closed ? end + 2 : sql.length;
      } else if (ch === "'" || ch === '"') {
        kind = ch === "'" ? "string" : "identifier";
        closed = false;
        i += 1;
        while (i < sql.length) {
          if (ch === "'" && sql.charAt(i) === "\\") {
            i = Math.min(i + 2, sql.length);
          } else if (sql.charAt(i) === ch && sql.charAt(i + 1) === ch) {
            i += 2;
          } else if (sql.charAt(i) === ch) {
            i += 1;
            closed = true;
            break;
          } else i += 1;
        }
      } else if (ch === "@") {
        kind = "stage";
        let inQuote = false;
        i += 1;
        while (i < sql.length) {
          const part = sql.charAt(i);
          if (part === '"') {
            if (inQuote && sql.charAt(i + 1) === '"') {
              i += 2;
              continue;
            }
            inQuote = !inQuote;
          }
          if (!inQuote && /[\s,;()]/u.test(part)) break;
          i += 1;
        }
        closed = !inQuote;
      } else if (/[A-Za-z_$]/u.test(ch)) {
        kind = "word";
        i += 1;
        while (i < sql.length && /[A-Za-z0-9_$]/u.test(sql.charAt(i))) i += 1;
      } else if (/[0-9]/u.test(ch) || ch === "." && /[0-9]/u.test(next)) {
        kind = "number";
        const match = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/u.exec(
          sql.slice(i)
        );
        i += match?.[0].length ?? 1;
      } else {
        const operator = /^(?:!~\*|->>|::|>=|<=|<>|!=|\|\||=>|:=|->|\*\*|!~|~\*|&&|[-+*/%=<>!~^|&?:])/u.exec(
          sql.slice(i)
        );
        if (operator) {
          kind = "operator";
          i += operator[0].length;
        } else i += 1;
      }
      tokens.push({ kind, value: sql.slice(start, i), start, end: i, closed });
    }
    return tokens;
  }
  __name(scan, "scan");
  return { scan };
}
__name(createSqlScanner, "createSqlScanner");
function createLintEngine(scanner2) {
  function positionAt2(sql, index) {
    let line = 1;
    let column = 1;
    const end = Math.min(Math.max(index, 0), sql.length);
    for (let i = 0; i < end; i++) {
      if (sql.charAt(i) === "\r") {
        line += 1;
        column = 1;
        if (sql.charAt(i + 1) === "\n" && i + 1 < end) i += 1;
      } else if (sql.charAt(i) === "\n") {
        line += 1;
        column = 1;
      } else column += 1;
    }
    return { line, column };
  }
  __name(positionAt2, "positionAt");
  function stripSqlNoise2(sql) {
    return scanner2.scan(sql).map(
      (token) => ["string", "identifier", "comment", "stage"].includes(token.kind) ? token.value.replace(/[^\r\n]/g, " ") : token.value
    ).join("");
  }
  __name(stripSqlNoise2, "stripSqlNoise");
  function lintSql2(sql) {
    if (!sql.trim()) return [];
    const findings = [];
    const lineStarts = [0];
    for (let i = 0; i < sql.length; i++) {
      if (sql.charAt(i) === "\r") {
        if (sql.charAt(i + 1) === "\n") i += 1;
        lineStarts.push(i + 1);
      } else if (sql.charAt(i) === "\n") lineStarts.push(i + 1);
    }
    const locate = /* @__PURE__ */ __name((index) => {
      let low = 0;
      let high = lineStarts.length;
      while (low + 1 < high) {
        const middle = Math.floor((low + high) / 2);
        if ((lineStarts[middle] ?? 0) <= index) low = middle;
        else high = middle;
      }
      return { line: low + 1, column: index - (lineStarts[low] ?? 0) + 1 };
    }, "locate");
    const allTokens = scanner2.scan(sql);
    const tokens = allTokens.filter(
      (token) => token.kind !== "space" && token.kind !== "comment"
    );
    const add = /* @__PURE__ */ __name((token, severity, rule, message) => {
      findings.push({ severity, rule, message, ...locate(token.start) });
    }, "add");
    for (const token of allTokens) {
      if (!token.closed) {
        const rule = token.kind === "comment" ? "unclosed-comment" : token.kind === "identifier" || token.kind === "stage" ? "unbalanced-double-quote" : token.value.startsWith("$$") ? "unbalanced-dollar-quote" : "unbalanced-single-quote";
        add(
          token,
          "error",
          rule,
          token.kind === "comment" ? "Block comment never closed." : "String or quoted identifier never closed."
        );
      }
      if (token.kind === "identifier" && token.closed) {
        add(
          token,
          "info",
          "quoted-identifier",
          "Double-quoted identifier. Snowflake preserves its case; references must match the quoted name."
        );
      }
    }
    const depths = [];
    const opens = [];
    let depth = 0;
    let reportedClose = false;
    for (const token of tokens) {
      if (token.value === ")") {
        if (!opens.length) {
          if (!reportedClose)
            add(
              token,
              "error",
              "unbalanced-parens",
              "Unbalanced parentheses: extra closing )."
            );
          reportedClose = true;
        } else {
          opens.pop();
          depth -= 1;
        }
      }
      depths.push(depth);
      if (token.value === "(") {
        opens.push(token);
        depth += 1;
      }
    }
    const firstOpen = opens[0];
    if (firstOpen)
      add(
        firstOpen,
        "error",
        "unbalanced-parens",
        `Unbalanced parentheses: missing ${String(opens.length)} closing ).`
      );
    const upper = /* @__PURE__ */ __name((index) => {
      const token = tokens[index];
      return token?.kind === "word" ? token.value.toUpperCase() : "";
    }, "upper");
    const isNamePart = /* @__PURE__ */ __name((index) => [".", ":", "::"].includes(tokens[index - 1]?.value ?? ""), "isNamePart");
    const clauseWords = /* @__PURE__ */ new Set([
      "FROM",
      "WHERE",
      "GROUP",
      "ORDER",
      "HAVING",
      "LIMIT",
      "OFFSET",
      "QUALIFY",
      "UNION",
      "INTERSECT",
      "EXCEPT",
      "JOIN",
      "LEFT",
      "RIGHT",
      "INNER",
      "FULL",
      "CROSS",
      "NATURAL",
      "VALUES",
      "SET",
      "RETURNING"
    ]);
    const orderedAtDepth = /* @__PURE__ */ new Map();
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!token) continue;
      const word = upper(i);
      const tokenDepth = depths[i] ?? 0;
      if (token.value === ";" && tokenDepth === 0) orderedAtDepth.clear();
      if (word === "SELECT" && !isNamePart(i))
        orderedAtDepth.set(tokenDepth, false);
      if (word === "ORDER" && upper(i + 1) === "BY" && !isNamePart(i))
        orderedAtDepth.set(tokenDepth, true);
      const nextIsFunction = ["LEFT", "RIGHT"].includes(upper(i + 1)) && tokens[i + 2]?.value === "(";
      if (token.value === "," && clauseWords.has(upper(i + 1)) && !nextIsFunction) {
        let selectProjection = false;
        if (upper(i + 1) === "FROM") {
          for (let j = i - 1; j >= 0; j--) {
            if ((depths[j] ?? 0) < tokenDepth || tokens[j]?.value === ";")
              break;
            if ((depths[j] ?? 0) !== tokenDepth || isNamePart(j)) continue;
            if (["SELECT", "SET", "FROM", "WHERE", "VALUES"].includes(upper(j))) {
              selectProjection = upper(j) === "SELECT";
              break;
            }
          }
        }
        if (!selectProjection)
          add(
            token,
            "error",
            "trailing-comma",
            "Comma before a clause keyword. Remove it or supply the missing expression."
          );
      }
      if (word === "SELECT" && !isNamePart(i)) {
        let j = i + 1;
        if (["ALL", "DISTINCT"].includes(upper(j))) j += 1;
        if (tokens[j]?.value === "*" || tokens[j + 1]?.value === "." && tokens[j + 2]?.value === "*") {
          add(
            token,
            "warn",
            "select-star",
            "SELECT * pulls every column. Prefer an explicit column list for stable contracts and cheaper scans."
          );
        }
      }
      if (word === "JOIN" && !isNamePart(i)) {
        let prefix = i - 1;
        while (["OUTER", "LEFT", "RIGHT", "FULL", "INNER", "DIRECTED"].includes(
          upper(prefix)
        ))
          prefix -= 1;
        const natural = upper(prefix) === "NATURAL";
        const cross = upper(prefix) === "CROSS";
        if (cross) {
          add(
            tokens[prefix] ?? token,
            "warn",
            "cross-join",
            "CROSS JOIN produces a cartesian product. Confirm that is intentional."
          );
          continue;
        }
        if (natural || upper(i + 1) === "LATERAL" || upper(i + 1) === "TABLE" && tokens[i + 2]?.value === "(")
          continue;
        let hasCondition = false;
        const joinDepth = depths[i] ?? 0;
        for (let j = i + 1; j < tokens.length; j++) {
          if ((depths[j] ?? 0) < joinDepth || tokens[j]?.value === ";" && (depths[j] ?? 0) === joinDepth)
            break;
          if ((depths[j] ?? 0) !== joinDepth) continue;
          const nextWord = upper(j);
          if (["ON", "USING", "MATCH_CONDITION"].includes(nextWord) && !isNamePart(j)) {
            hasCondition = true;
            break;
          }
          if (clauseWords.has(nextWord) && !isNamePart(j)) break;
        }
        if (!hasCondition)
          add(
            token,
            "warn",
            "join-missing-on",
            "JOIN without ON or USING. This can produce an accidental cartesian product."
          );
      }
      if (word === "LIMIT" && !isNamePart(i)) {
        const ordered = orderedAtDepth.get(tokenDepth) === true;
        if (!ordered)
          add(
            token,
            "warn",
            "limit-without-order",
            "LIMIT without ORDER BY is non-deterministic. Rows returned can change between runs."
          );
      }
      if (word === "ORDER" && upper(i + 1) === "BY" && ["RANDOM", "RAND", "UUID_STRING"].includes(upper(i + 2)) && tokens[i + 3]?.value === "(" && !isNamePart(i)) {
        add(
          token,
          "warn",
          "order-by-random",
          "ORDER BY RANDOM()/RAND() is expensive and non-repeatable. Prefer a keyed sample."
        );
      }
    }
    let top = [];
    for (let end = 0; end <= tokens.length; end++) {
      if (end < tokens.length && !(tokens[end]?.value === ";" && (depths[end] ?? 0) === 0)) {
        if (depths[end] === 0) top.push(end);
        continue;
      }
      const firstWord = top.find((index) => tokens[index]?.kind === "word");
      const root = firstWord === void 0 ? "" : upper(firstWord);
      if ([
        "UPDATE",
        "DELETE",
        "WITH",
        "BEGIN",
        "IF",
        "ELSE",
        "ELSEIF",
        "WHILE",
        "FOR"
      ].includes(root)) {
        const dml = top.find(
          (index) => ["UPDATE", "DELETE", "MERGE", "INSERT", "SELECT"].includes(
            upper(index)
          ) && !isNamePart(index)
        );
        if (dml !== void 0 && ["UPDATE", "DELETE"].includes(upper(dml))) {
          const guarded = top.some(
            (index) => index > dml && upper(index) === "WHERE" && !isNamePart(index)
          );
          const dmlToken = tokens[dml];
          if (!guarded && dmlToken)
            add(
              dmlToken,
              "error",
              "missing-where",
              `${upper(dml)} without WHERE. This can rewrite or remove every row.`
            );
        }
      }
      top = [];
    }
    const clean = stripSqlNoise2(sql);
    const between = /\bBETWEEN\s+(-?\d+(?:\.\d+)?)\s+AND\s+(-?\d+(?:\.\d+)?)/giu;
    let match;
    while ((match = between.exec(clean)) !== null) {
      const low = Number(match[1]);
      const high = Number(match[2]);
      if (Number.isFinite(low) && Number.isFinite(high) && low > high)
        findings.push({
          severity: "warn",
          rule: "between-bounds",
          message: `BETWEEN ${String(low)} AND ${String(high)} looks reversed. BETWEEN requires low AND high.`,
          ...locate(match.index)
        });
    }
    const severityRank = {
      error: 0,
      warn: 1,
      info: 2
    };
    findings.sort(
      (a, b) => (a.line ?? 0) - (b.line ?? 0) || severityRank[a.severity] - severityRank[b.severity] || (a.column ?? 0) - (b.column ?? 0)
    );
    return findings;
  }
  __name(lintSql2, "lintSql");
  return { positionAt: positionAt2, stripSqlNoise: stripSqlNoise2, lintSql: lintSql2 };
}
__name(createLintEngine, "createLintEngine");
var scanner = createSqlScanner();
var engine = createLintEngine(scanner);
var positionAt = engine.positionAt;
var stripSqlNoise = engine.stripSqlNoise;
var lintSql = engine.lintSql;

// src/format.ts
function createFormatEngine(scanner2) {
  const keywords = new Set(
    "SELECT FROM WHERE AND OR NOT IN IS NULL AS ON JOIN LEFT RIGHT INNER OUTER FULL CROSS NATURAL USING GROUP BY ORDER HAVING LIMIT OFFSET QUALIFY UNION ALL INTERSECT EXCEPT WITH INSERT INTO VALUES UPDATE SET DELETE MERGE WHEN MATCHED THEN ELSE END CASE CREATE REPLACE TABLE VIEW FILE FORMAT COPY TYPE TRUE FALSE DISTINCT BETWEEN LIKE ILIKE EXISTS OVER PARTITION ROWS RANGE UNBOUNDED PRECEDING FOLLOWING CURRENT ROW ASC DESC NULLS FIRST LAST TOP EXCLUDE RENAME RECURSIVE LATERAL ASOF MATCH_CONDITION DIRECTED".split(
      " "
    )
  );
  const clauses = new Set(
    "SELECT FROM WHERE HAVING LIMIT OFFSET QUALIFY UNION INTERSECT EXCEPT WITH INSERT UPDATE DELETE MERGE SET VALUES CREATE COPY WHEN".split(
      " "
    )
  );
  function formatSql2(sql, options = {}) {
    if (!sql.trim()) return "";
    const allTokens = scanner2.scan(sql);
    if (allTokens.some((token) => !token.closed)) return sql;
    const tokens = allTokens.filter((token) => token.kind !== "space");
    const uppercase = options.uppercaseKeywords !== false;
    const indentUnit = options.indent !== void 0 && /^[\t ]{0,16}$/u.test(options.indent) ? options.indent : "  ";
    const lines = [];
    let line = "";
    let depth = 0;
    let list = false;
    let lineDepth = 0;
    let lineList = false;
    let previous;
    const contexts = [];
    function flush() {
      if (line)
        lines.push(
          indentUnit.repeat(
            Math.min(40, Math.max(0, lineDepth) + (lineList ? 1 : 0))
          ) + line
        );
      line = "";
    }
    __name(flush, "flush");
    function append(value, tight = false) {
      if (!line) {
        lineDepth = depth;
        lineList = list;
        line = value;
      } else line += (tight ? "" : " ") + value;
    }
    __name(append, "append");
    function word(index) {
      const token = tokens[index];
      return token?.kind === "word" ? token.value.toUpperCase() : "";
    }
    __name(word, "word");
    function namePart(index) {
      let previousIndex = index - 1;
      while (tokens[previousIndex]?.kind === "comment") previousIndex -= 1;
      return [".", ":", "::"].includes(tokens[previousIndex]?.value ?? "");
    }
    __name(namePart, "namePart");
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!token) continue;
      const value = token.value;
      const upper = word(i);
      const isKeyword = token.kind === "word" && keywords.has(upper) && !namePart(i);
      const display = isKeyword && uppercase ? upper : value;
      if (token.kind === "comment") {
        if (value.startsWith("--")) {
          append(value);
          flush();
        } else {
          append(value);
          if (/[\r\n]/u.test(value)) flush();
        }
        previous = token;
        continue;
      }
      if (value === "(") {
        const functionCall = previous && ["word", "identifier"].includes(previous.kind) && ![
          "IN",
          "VALUES",
          "AS",
          "OVER",
          "USING",
          "EXISTS",
          "FROM",
          "JOIN",
          "TABLE"
        ].includes(previous.value.toUpperCase());
        append("(", Boolean(functionCall));
        contexts.push({ list });
        flush();
        depth += 1;
        list = false;
      } else if (value === ")") {
        flush();
        depth = Math.max(0, depth - 1);
        list = contexts.pop()?.list ?? false;
        append(")");
      } else if (value === ",") {
        append(",", true);
        flush();
      } else if (value === ";") {
        append(";", true);
        flush();
        list = false;
        contexts.length = 0;
        depth = 0;
      } else if (value === "." || value === ":" || value === "::") {
        append(value, true);
      } else if (isKeyword && ["GROUP", "ORDER", "PARTITION"].includes(upper) && word(i + 1) === "BY") {
        flush();
        list = false;
        append(
          display + " " + (uppercase ? "BY" : tokens[i + 1]?.value ?? "BY")
        );
        i += 1;
      } else if (isKeyword && ["LEFT", "RIGHT", "FULL", "INNER", "CROSS", "NATURAL", "ASOF"].includes(
        upper
      )) {
        let end = i + 1;
        while (["LEFT", "RIGHT", "FULL", "INNER", "OUTER", "DIRECTED"].includes(
          word(end)
        ))
          end += 1;
        if (word(end) === "JOIN") {
          flush();
          list = false;
          append(
            tokens.slice(i, end + 1).map(
              (part) => uppercase ? part.value.toUpperCase() : part.value
            ).join(" ")
          );
          i = end;
        } else append(display, namePart(i));
      } else if (isKeyword && (clauses.has(upper) || upper === "JOIN")) {
        flush();
        list = false;
        append(display);
        if (["SELECT", "SET", "VALUES"].includes(upper)) {
          flush();
          list = true;
        }
      } else if (isKeyword && ["AND", "OR"].includes(upper) && !(upper === "OR" && previous?.value.toUpperCase() === "CREATE")) {
        flush();
        append(display);
      } else {
        const adjacentLiteral = previous?.end === token.start && (previous.kind === "word" && token.kind === "string" || previous.kind === "number" && token.kind === "word");
        const tight = namePart(i) || previous?.value === "[" || value === "]" || adjacentLiteral;
        append(display, tight);
      }
      previous = token;
    }
    flush();
    return lines.join("\n") + "\n";
  }
  __name(formatSql2, "formatSql");
  return { formatSql: formatSql2 };
}
__name(createFormatEngine, "createFormatEngine");
var { formatSql } = createFormatEngine(createSqlScanner());

// src/format-script.ts
var FORMAT_SCRIPT = `
(function () {
  var __name = function (fn) { return fn; };
  var scanner = (${createSqlScanner.toString()})();
  var formatSql = function (sql, uppercase) {
    return engine.formatSql(sql, { uppercaseKeywords: uppercase });
  };
  var engine = (${createFormatEngine.toString()})(scanner);
  var EXAMPLE = "select o.order_id, c.customer_name, o.total from orders o left join customers c on o.customer_id = c.customer_id where o.status = 'open' and o.total > 100 order by o.total desc limit 25";

  var input = document.getElementById("format-input");
  var output = document.getElementById("format-output");
  var emptyEl = document.getElementById("format-empty");
  var uppercaseToggle = document.getElementById("uppercase-keywords");
  var exampleBtn = document.getElementById("load-format-example");
  var copyBtn = document.querySelector('[data-copy="format-output"]');
  var timer = null;

  function render() {
    var formatted;
    try { formatted = formatSql(input.value, !uppercaseToggle || uppercaseToggle.checked); }
    catch (_) {
      output.textContent = input.value;
      emptyEl.hidden = false;
      emptyEl.textContent = "Unable to format this input. Original kept unchanged.";
      return;
    }
    if (!input.value.trim()) {
      output.textContent = "";
      emptyEl.hidden = true;
      emptyEl.textContent = "";
      return;
    }
    emptyEl.hidden = true;
    output.textContent = formatted;
    if (formatted === input.value && scanner.scan(input.value).some(function (token) { return !token.closed; })) {
      emptyEl.hidden = false;
      emptyEl.textContent = "Unclosed quote or comment. Original kept unchanged.";
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, 140);
  }

  input.addEventListener("input", schedule);
  if (uppercaseToggle) uppercaseToggle.addEventListener("change", render);
  if (exampleBtn) {
    exampleBtn.addEventListener("click", function () {
      input.value = EXAMPLE;
      render();
    });
  }
  if (copyBtn) {
    copyBtn.setAttribute("aria-live", "polite");
    copyBtn.addEventListener("click", async function () {
      var text = output.textContent || "";
      if (!text) return;
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = "Copied";
      } catch (_) {
        copyBtn.textContent = "Copy failed";
      }
      setTimeout(function () { copyBtn.textContent = "Copy"; }, 1600);
    });
  }
  render();
})();
`;

// src/hub-script.ts
var HUB_SCRIPT = `
(function () {
  var input = document.getElementById("tool-search");
  var cards = Array.from(document.querySelectorAll("[data-tool-card]"));
  var status = document.getElementById("search-status");
  var empty = document.getElementById("search-empty");
  var clear = document.getElementById("clear-search");
  function filter() {
    var terms = input.value.trim().toLowerCase().split(/\\s+/).filter(Boolean);
    var count = 0;
    cards.forEach(function (card) {
      var text = card.getAttribute("data-search").toLowerCase();
      card.hidden = !terms.every(function (term) { return text.includes(term); });
      if (!card.hidden) count += 1;
    });
    status.textContent = count + " tool" + (count === 1 ? "" : "s");
    empty.hidden = count !== 0;
    clear.hidden = input.value.length === 0;
    try {
      var state = history.state && typeof history.state === "object" ? history.state : {};
      history.replaceState(Object.assign({}, state, { toolSearch: input.value }), "");
    } catch (_) {}
  }
  input.addEventListener("input", filter);
  clear.addEventListener("click", function () {
    input.value = "";
    filter();
    input.focus();
  });
  document.addEventListener("keydown", function (event) {
    if (event.isComposing) return;
    var target = event.target;
    var editing = target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
    if (event.key === "/" && !editing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      input.focus();
    }
    if (event.key === "Escape" && document.activeElement === input) {
      input.value = "";
      filter();
      input.blur();
    }
  });
  function restore() {
    try {
      if (history.state && typeof history.state.toolSearch === "string") input.value = history.state.toolSearch;
    } catch (_) {}
    filter();
  }
  window.addEventListener("pageshow", restore);
  restore();
})();
`;

// src/http.ts
var HttpError = class extends Error {
  constructor(status, message, code = "request_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
  status;
  code;
  static {
    __name(this, "HttpError");
  }
};
var PAGE_CSP = [
  "default-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data:",
  "object-src 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "script-src 'unsafe-inline'",
  // Client-side sample URL loads only — the Worker never sees the response body.
  "connect-src https:"
].join("; ");
var BASE_CSP = [
  "default-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data:",
  "object-src 'none'",
  "style-src 'self' 'unsafe-inline'"
].join("; ");
function securityHeaders(requestId2, csp = `${BASE_CSP}; script-src 'none'`) {
  return new Headers({
    "Content-Security-Policy": csp,
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-Request-Id": requestId2
  });
}
__name(securityHeaders, "securityHeaders");
function json(value, requestId2, init = {}) {
  const headers = securityHeaders(requestId2);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  new Headers(init.headers).forEach((item, key) => {
    headers.set(key, item);
  });
  return Response.json(value, { ...init, headers });
}
__name(json, "json");
function html(body, requestId2, options = {}) {
  const headers = securityHeaders(requestId2, options.csp ?? PAGE_CSP);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(body, { status: options.status ?? 200, headers });
}
__name(html, "html");
function methodNotAllowed(requestId2, methods) {
  return json(
    { error: { code: "method_not_allowed", message: "Method not allowed." } },
    requestId2,
    { status: 405, headers: { Allow: methods.join(", ") } }
  );
}
__name(methodNotAllowed, "methodNotAllowed");

// src/lint-script.ts
var LINT_SCRIPT = `
(function () {
  var __name = function (fn) { return fn; };
  var scanner = (${createSqlScanner.toString()})();
  var lintSql = (${createLintEngine.toString()})(scanner).lintSql;
  var EXAMPLE = [
    "SELECT *",
    "FROM orders o",
    "JOIN customers c",
    "WHERE o.status = 'open'",
    "LIMIT 50;",
    "",
    "UPDATE orders SET status = 'closed';",
    "",
    "SELECT id FROM events ORDER BY RANDOM();"
  ].join("\\n");

  var input = document.getElementById("sql-input");
  var findingsEl = document.getElementById("findings");
  var summaryEl = document.getElementById("lint-summary");
  var emptyEl = document.getElementById("lint-empty");
  var exampleBtn = document.getElementById("load-lint-example");
  var timer = null;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" })[ch];
    });
  }

  function render() {
    var findings;
    try { findings = lintSql(input.value); }
    catch (_) {
      findingsEl.innerHTML = "";
      summaryEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.textContent = "Unable to check this input. Try a smaller SQL sample.";
      return;
    }
    if (!input.value.trim()) {
      findingsEl.innerHTML = "";
      summaryEl.hidden = true;
      emptyEl.hidden = true;
      emptyEl.textContent = "";
      return;
    }
    emptyEl.hidden = findings.length > 0;
    emptyEl.textContent = findings.length ? "" : "No issues found with the current rules.";
    var errors = findings.filter(function (f) { return f.severity === "error"; }).length;
    var warns = findings.filter(function (f) { return f.severity === "warn"; }).length;
    var infos = findings.filter(function (f) { return f.severity === "info"; }).length;
    summaryEl.hidden = false;
    summaryEl.textContent = findings.length
      ? (errors + " error" + (errors === 1 ? "" : "s") + ", " + warns + " warning" + (warns === 1 ? "" : "s") + ", " + infos + " info")
      : "Clean under current rules.";
    if (findings.length > 200) summaryEl.textContent += " \xB7 showing first 200";
    findingsEl.innerHTML = findings.slice(0, 200).map(function (f) {
      var loc = f.line ? (" \xB7 line " + f.line + (f.column ? ":" + f.column : "")) : "";
      return '<div class="finding ' + f.severity + '">' +
        '<p class="finding-meta">' + escapeHtml(f.severity) + " \xB7 " + escapeHtml(f.rule) + escapeHtml(loc) + "</p>" +
        '<p class="finding-msg">' + escapeHtml(f.message) + "</p></div>";
    }).join("");
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, 160);
  }

  input.addEventListener("input", schedule);
  if (exampleBtn) {
    exampleBtn.addEventListener("click", function () {
      input.value = EXAMPLE;
      render();
    });
  }
  render();
})();
`;

// src/list-tools-page.ts
var CONFIG = {
  "in-list": {
    title: "SQL IN list",
    label: "Values",
    placeholder: "AU\nNZ\nO'Brien"
  },
  dedupe: {
    title: "Dedupe lines",
    label: "Lines",
    placeholder: "customer_id\norder_id\ncustomer_id"
  },
  compare: {
    title: "Compare lists",
    label: "List A \xB7 before",
    placeholder: "customer_id\norder_id\nlegacy_code"
  }
};
function resultBlock(id, title, download) {
  return `<section class="output-block">
    <div class="output-head"><h2 id="${id}-label">${title}</h2><div class="sample-actions">
      <button type="button" class="copy-btn" data-list-copy="${id}" aria-label="Copy ${title}" disabled>Copy</button>
      <button type="button" class="copy-btn" data-list-download="${id}" data-filename="${download}" aria-label="Download ${title}" disabled>Download</button>
    </div></div>
    <pre id="${id}" tabindex="0" aria-labelledby="${id}-label"></pre>
    <p id="${id}-preview" class="preview-note" hidden>Preview shortened. Copy or download for the full result.</p>
  </section>`;
}
__name(resultBlock, "resultBlock");
function renderListToolBody(tool) {
  const config = CONFIG[tool];
  const compare = tool === "compare";
  const input = `<div><label class="field-label" for="list-input">${config.label}</label>
    <textarea class="workbench-input" id="list-input" spellcheck="false" placeholder="${config.placeholder}"></textarea></div>`;
  return `<section data-list-tool="${tool}">
    <div class="tool-heading"><h1>${config.title}</h1></div>
    <div${compare ? ' class="workbench-grid"' : ""}>
      ${input}
      ${compare ? '<div><label class="field-label" for="list-right">List B \xB7 after</label><textarea class="workbench-input" id="list-right" spellcheck="false" placeholder="customer_id&#10;order_id&#10;region"></textarea></div>' : ""}
    </div>
    <div class="sample-actions">
      <button type="button" class="example-btn" id="list-example">Example</button>
      <button type="button" class="example-btn" id="list-clear">Clear</button>
      <input id="list-file" type="file" hidden accept=".txt,.csv,.tsv,text/plain,text/csv,text/tab-separated-values" />
      <button type="button" class="example-btn" id="list-open">${compare ? "Open A" : "Open file"}</button>
      ${compare ? '<input id="list-file-right" type="file" hidden accept=".txt,.csv,.tsv,text/plain,text/csv,text/tab-separated-values" /><button type="button" class="example-btn" id="list-open-right">Open B</button><button type="button" class="example-btn" id="list-swap">Swap A \u2194 B</button>' : ""}
      ${tool === "in-list" ? '<label for="list-type">Values <select id="list-type"><option value="text">Text</option><option value="number">Numbers</option></select></label>' : ""}
    </div>
    <p id="list-files" class="tool-status" hidden></p>
    <div class="tool-options option-row">
      <label><input id="list-trim" type="checkbox" checked /> Trim spaces</label>
      <label><input id="list-skip-blank" type="checkbox" checked /> Skip blank lines</label>
      ${tool === "in-list" ? '<label><input id="list-dedupe" type="checkbox" checked /> Remove duplicates</label>' : '<label><input id="list-ignore-case" type="checkbox" /> Ignore case</label>'}
    </div>
    <p id="list-error" class="error" role="alert" hidden></p>
    <p id="list-status" class="tool-status" role="status" aria-live="polite"></p>
    <div id="list-results" hidden>
      ${compare ? `${resultBlock("list-added", "Added \xB7 B only", "added.txt")}${resultBlock("list-removed", "Removed \xB7 A only", "removed.txt")}${resultBlock("list-common", "Common \xB7 A \u2229 B", "common.txt")}` : resultBlock("list-output", tool === "in-list" ? "SQL" : "Unique lines", tool === "in-list" ? "in-list.sql" : "unique-lines.txt")}
    </div>
  </section>`;
}
__name(renderListToolBody, "renderListToolBody");

// src/list-tools.ts
function createListToolsEngine() {
  function lines(input, options = {}) {
    if (input.length > 5e6) {
      throw new Error("Keep each list under 5 million characters.");
    }
    if (input === "") return [];
    const result = input.replace(/^\uFEFF/u, "").split(/\r\n|\n|\r/u);
    if (result.at(-1) === "" && /[\r\n]$/u.test(input)) result.pop();
    return result.map((value) => options.trim === false ? value : value.trim()).filter((value) => options.skipBlank === false || value.trim() !== "");
  }
  __name(lines, "lines");
  function key(value, options) {
    return options.ignoreCase ? value.toLowerCase() : value;
  }
  __name(key, "key");
  function unique(values, options = {}) {
    const seen = /* @__PURE__ */ new Set();
    return values.filter((value) => {
      const normalized = key(value, options);
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
  }
  __name(unique, "unique");
  function dedupe(input, options = {}) {
    const inputValues = lines(input, options);
    const values = unique(inputValues, options);
    return {
      values,
      inputCount: inputValues.length,
      duplicatesRemoved: inputValues.length - values.length,
      text: values.join("\n")
    };
  }
  __name(dedupe, "dedupe");
  function compare(left, right, options = {}) {
    const leftRows = lines(left, options);
    const rightRows = lines(right, options);
    const leftValues = unique(leftRows, options);
    const rightValues = unique(rightRows, options);
    const leftKeys = new Set(leftValues.map((value) => key(value, options)));
    const rightKeys = new Set(rightValues.map((value) => key(value, options)));
    return {
      added: rightValues.filter((value) => !leftKeys.has(key(value, options))),
      removed: leftValues.filter(
        (value) => !rightKeys.has(key(value, options))
      ),
      common: leftValues.filter((value) => rightKeys.has(key(value, options))),
      leftCount: leftRows.length,
      rightCount: rightRows.length,
      duplicatesIgnored: leftRows.length + rightRows.length - leftValues.length - rightValues.length
    };
  }
  __name(compare, "compare");
  function inList(input, options = {}) {
    const inputValues = lines(input, options);
    const values = options.dedupe === false ? inputValues : unique(inputValues, options);
    if (!values.length) return { text: "", count: 0, duplicatesRemoved: 0 };
    const literals = values.map((value, index) => {
      if (options.type === "number") {
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u.test(value)) {
          throw new Error(
            `Value ${String(index + 1)} is not a number. Use text mode for IDs or mixed values.`
          );
        }
        return value;
      }
      const escaped = value.replace(/[\\'\u0000-\u001f]/gu, (character) => {
        if (character === "\\") return "\\\\";
        if (character === "'") return "''";
        return `\\x${character.charCodeAt(0).toString(16).padStart(2, "0")}`;
      });
      return `'${escaped}'`;
    });
    return {
      text: `IN (
  ${literals.join(",\n  ")}
)`,
      count: values.length,
      duplicatesRemoved: inputValues.length - values.length
    };
  }
  __name(inList, "inList");
  return { lines, unique, dedupe, compare, inList };
}
__name(createListToolsEngine, "createListToolsEngine");
var engine2 = createListToolsEngine();
var splitListLines = engine2.lines;
var dedupeList = engine2.dedupe;
var compareLists = engine2.compare;
var buildInList = engine2.inList;

// src/list-tools-script.ts
var LIST_TOOLS_SCRIPT = String.raw`
(function () {
  var __name = function (target) { return target; };
  var engine = (${createListToolsEngine.toString()})();
  var root = document.querySelector('[data-list-tool]');
  if (!root) return;
  var tool = root.getAttribute('data-list-tool');
  var input = root.querySelector('#list-input');
  var right = root.querySelector('#list-right');
  var status = root.querySelector('#list-status');
  var error = root.querySelector('#list-error');
  var results = root.querySelector('#list-results');
  var fileStatus = root.querySelector('#list-files');
  var versions = {}, pending = new Set(), filenames = {}, fileErrors = {};
  var timer, outputValues = {};

  function checked(id, fallback) {
    var control = root.querySelector('#' + id);
    return control ? control.checked : fallback;
  }
  function disableActions() {
    root.querySelectorAll('[data-list-copy], [data-list-download]').forEach(function (button) { button.disabled = true; });
  }
  function invalidate(message) {
    outputValues = {};
    disableActions();
    root.setAttribute('aria-busy', 'true');
    status.textContent = message || 'Updating…';
  }
  function output(id, values) {
    var node = root.querySelector('#' + id);
    var text = Array.isArray(values) ? values.join('\n') : values;
    var hasContent = Array.isArray(values) ? values.length > 0 : text.length > 0;
    outputValues[id] = text;
    var shortened = text.length > 100000;
    var preview = shortened ? text.slice(0, 100000) + '\n…' : text;
    node.textContent = hasContent ? (text === '' ? '(empty string)' : preview) : '(none)';
    root.querySelector('#' + id + '-preview').hidden = !shortened;
    root.querySelectorAll('[data-list-copy="' + id + '"], [data-list-download="' + id + '"]').forEach(function (button) { button.disabled = !hasContent; });
  }
  function render() {
    clearTimeout(timer);
    if (pending.size) { invalidate('Reading file…'); return; }
    root.setAttribute('aria-busy', 'false');
    error.hidden = true;
    error.textContent = '';
    outputValues = {};
    disableActions();
    var names = Object.values(filenames).filter(Boolean);
    fileStatus.textContent = names.join(' · ');
    fileStatus.hidden = !names.length;
    var failure = Object.values(fileErrors).find(Boolean);
    if (failure) {
      error.textContent = failure;
      error.hidden = false;
      results.hidden = true;
      status.textContent = 'Choose another file or edit the input.';
      return;
    }
    if (input.value === '' && (!right || right.value === '')) {
      results.hidden = true;
      status.textContent = '';
      return;
    }
    var options = {
      trim: checked('list-trim', true), skipBlank: checked('list-skip-blank', true),
      ignoreCase: checked('list-ignore-case', false), dedupe: checked('list-dedupe', true),
      type: root.querySelector('#list-type') ? root.querySelector('#list-type').value : 'text'
    };
    try {
      if (tool === 'compare') {
        var comparison = engine.compare(input.value, right.value, options);
        output('list-added', comparison.added);
        output('list-removed', comparison.removed);
        output('list-common', comparison.common);
        status.textContent = comparison.added.length + ' added · ' + comparison.removed.length + ' removed · ' + comparison.common.length + ' common' + (comparison.duplicatesIgnored ? ' · ' + comparison.duplicatesIgnored + ' duplicate lines ignored' : '');
      } else if (tool === 'dedupe') {
        var unique = engine.dedupe(input.value, options);
        output('list-output', unique.values);
        status.textContent = unique.inputCount + ' lines → ' + unique.values.length + ' unique · ' + unique.duplicatesRemoved + ' duplicates removed';
      } else {
        var sql = engine.inList(input.value, options);
        output('list-output', sql.text);
        status.textContent = sql.count + ' values · ' + sql.duplicatesRemoved + ' duplicates removed';
      }
      results.hidden = false;
    } catch (failure) {
      results.hidden = true;
      error.hidden = false;
      error.textContent = failure.message || 'Unable to process these values.';
      status.textContent = 'Fix the input to continue.';
    }
  }
  function cancelRead(field) {
    versions[field.id] = (versions[field.id] || 0) + 1;
    pending.delete(field.id);
    delete filenames[field.id];
    delete fileErrors[field.id];
  }
  function schedule(field) {
    cancelRead(field);
    invalidate();
    clearTimeout(timer);
    timer = setTimeout(render, 120);
  }
  input.addEventListener('input', function () { schedule(input); });
  if (right) right.addEventListener('input', function () { schedule(right); });
  root.querySelectorAll('input[type="checkbox"], select').forEach(function (control) { control.addEventListener('change', render); });
  root.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); render(); }
  });
  root.querySelector('#list-example').addEventListener('click', function () {
    cancelRead(input);
    if (right) cancelRead(right);
    if (tool === 'compare') {
      input.value = 'customer_id\norder_id\nlegacy_code';
      right.value = 'customer_id\norder_id\nregion';
    } else if (tool === 'dedupe') {
      input.value = 'customer_id\norder_id\ncustomer_id\nregion\norder_id';
    } else {
      input.value = root.querySelector('#list-type').value === 'number' ? '1001\n1002\n1001\n9007199254740993' : "AU\nNZ\nO'Brien\nAU";
    }
    render();
  });
  root.querySelector('#list-clear').addEventListener('click', function () {
    cancelRead(input); input.value = '';
    if (right) { cancelRead(right); right.value = ''; }
    render(); input.focus();
  });
  if (right) root.querySelector('#list-swap').addEventListener('click', function () {
    var leftText = input.value, leftName = filenames[input.id], rightName = filenames[right.id];
    cancelRead(input); cancelRead(right);
    input.value = right.value; right.value = leftText;
    filenames[input.id] = rightName; filenames[right.id] = leftName;
    render();
  });
  function attachFile(field, inputId, buttonId) {
    var fileInput = root.querySelector('#' + inputId);
    root.querySelector('#' + buttonId).addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', async function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      fileInput.value = '';
      cancelRead(field);
      var revision = versions[field.id];
      pending.add(field.id); invalidate('Reading file…');
      try {
        if (file.size > 5000000) throw new Error('Choose a file smaller than 5 MB.');
        var bytes = new Uint8Array(await file.arrayBuffer());
        var encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
        var text = new TextDecoder(encoding, {fatal:true}).decode(bytes);
        if (versions[field.id] !== revision) return;
        field.value = text;
        filenames[field.id] = file.name;
      } catch (failure) {
        if (versions[field.id] !== revision) return;
        fileErrors[field.id] = failure.message || 'Could not read this file.';
      }
      if (versions[field.id] !== revision) return;
      pending.delete(field.id); render();
    });
  }
  attachFile(input, 'list-file', 'list-open');
  if (right) attachFile(right, 'list-file-right', 'list-open-right');
  root.querySelectorAll('[data-list-copy]').forEach(function (button) {
    button.addEventListener('click', async function () {
      render();
      var id = button.getAttribute('data-list-copy');
      if (!(id in outputValues)) return;
      var text = outputValues[id];
      try {
        if (!navigator.clipboard) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
        status.textContent += ' · copied';
        setTimeout(function () { button.textContent = 'Copy'; }, 1200);
      } catch (_) { status.textContent = 'Clipboard unavailable. Select the output and copy manually.'; }
    });
  });
  root.querySelectorAll('[data-list-download]').forEach(function (button) {
    button.addEventListener('click', function () {
      render();
      var id = button.getAttribute('data-list-download');
      if (!(id in outputValues)) return;
      var url = URL.createObjectURL(new Blob([outputValues[id]], {type:'text/plain;charset=utf-8'}));
      var link = document.createElement('a');
      link.href = url; link.download = button.getAttribute('data-filename');
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  });
  render();
})();
`;

// src/names.ts
function createNamesEngine(scaffold) {
  function quoteSnowflakeIdent2(raw) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  __name(quoteSnowflakeIdent2, "quoteSnowflakeIdent");
  function parseNameInput2(input, mode = "auto") {
    const text = input.replace(/^\uFEFF/u, "");
    if (!text.trim()) return [];
    const nonEmptyLines = text.split(/\r\n|\n|\r/u).filter((line) => line.trim() !== "");
    const resolved = mode === "auto" ? nonEmptyLines.length === 1 && (nonEmptyLines[0]?.includes(",") ?? false) || /^\s*"/u.test(text) ? "csv" : "lines" : mode;
    if (resolved === "csv") {
      const parsed = scaffold.parseCsvRecords(text, true);
      if (parsed.error) throw new Error(parsed.error);
      return parsed.rows[0] ?? [];
    }
    return nonEmptyLines;
  }
  __name(parseNameInput2, "parseNameInput");
  function mapNames2(rawNames) {
    const { names } = scaffold.normalizeHeaderNames(rawNames);
    return rawNames.map((original, index) => {
      const name = names[index] ?? `COL_${String(index)}`;
      return {
        original,
        name,
        changed: original !== name
      };
    });
  }
  __name(mapNames2, "mapNames");
  function formatIdentifierList2(mappings) {
    if (mappings.length === 0) return "";
    return `${mappings.map((row) => row.name).join("\n")}
`;
  }
  __name(formatIdentifierList2, "formatIdentifierList");
  function formatRenameMap2(mappings) {
    if (mappings.length === 0) return "";
    return `${mappings.map((row) => `${row.original} \u2192 ${row.name}`).join("\n")}
`;
  }
  __name(formatRenameMap2, "formatRenameMap");
  function formatSelectList2(mappings) {
    if (mappings.length === 0) return "";
    const lines = mappings.map((row, index) => {
      const left = row.changed ? quoteSnowflakeIdent2(row.original) : row.original;
      const comma = index < mappings.length - 1 ? "," : "";
      return `  ${left} AS ${row.name}${comma}`;
    });
    return `${lines.join("\n")}
`;
  }
  __name(formatSelectList2, "formatSelectList");
  function normaliseNames2(input, mode = "auto") {
    let raw;
    try {
      if (input.length > 5e6)
        throw new Error("Use 5,000,000 characters or fewer.");
      raw = parseNameInput2(input, mode);
      if (raw.length > 1e4) throw new Error("Use 10,000 names or fewer.");
    } catch (error) {
      return {
        mappings: [],
        identifiers: "",
        renameMap: "",
        selectList: "",
        error: error instanceof Error ? error.message : "Invalid header input."
      };
    }
    if (raw.length === 0) {
      return {
        mappings: [],
        identifiers: "",
        renameMap: "",
        selectList: "",
        error: null
      };
    }
    if (raw.every((name) => name.length === 0)) {
      return {
        mappings: [],
        identifiers: "",
        renameMap: "",
        selectList: "",
        error: "No column names found."
      };
    }
    const mappings = mapNames2(raw);
    return {
      mappings,
      identifiers: formatIdentifierList2(mappings),
      renameMap: formatRenameMap2(mappings),
      selectList: formatSelectList2(mappings),
      error: null
    };
  }
  __name(normaliseNames2, "normaliseNames");
  return {
    quoteSnowflakeIdent: quoteSnowflakeIdent2,
    parseNameInput: parseNameInput2,
    mapNames: mapNames2,
    formatIdentifierList: formatIdentifierList2,
    formatRenameMap: formatRenameMap2,
    formatSelectList: formatSelectList2,
    normaliseNames: normaliseNames2
  };
}
__name(createNamesEngine, "createNamesEngine");
var {
  quoteSnowflakeIdent,
  parseNameInput,
  mapNames,
  formatIdentifierList,
  formatRenameMap,
  formatSelectList,
  normaliseNames
} = createNamesEngine({ normalizeHeaderNames, parseCsvRecords });

// src/names-script.ts
var NAMES_SCRIPT = `
(function () {
  var __name = function (target) { return target; };
  var scaffold = (${createScaffoldEngine.toString()})();
  var names = (${createNamesEngine.toString()})(scaffold);
  var normaliseNames = names.normaliseNames;
  var EXAMPLE = "Order Id,Customer Name,Total $,order,2024 Sales,email address";

  var input = document.getElementById("names-input");
  var emptyEl = document.getElementById("names-empty");
  var outputs = document.getElementById("names-outputs");
  var idOut = document.getElementById("names-identifiers");
  var mapOut = document.getElementById("names-rename-map");
  var selectOut = document.getElementById("names-select-list");
  var summaryEl = document.getElementById("names-summary");
  var exampleBtn = document.getElementById("load-names-example");
  var timer = null;

  function selectedMode() {
    var checked = document.querySelector('input[name="names-mode"]:checked');
    return checked ? checked.value : "auto";
  }

  function render() {
    clearTimeout(timer);
    var result = normaliseNames(input.value, selectedMode());
    if (!input.value.trim()) {
      outputs.hidden = true;
      emptyEl.hidden = true;
      emptyEl.textContent = "";
      emptyEl.removeAttribute("role");
      summaryEl.hidden = true;
      idOut.textContent = "";
      mapOut.textContent = "";
      selectOut.textContent = "";
      return;
    }
    if (result.error) {
      emptyEl.hidden = false;
      emptyEl.textContent = result.error;
      emptyEl.setAttribute("role", "alert");
      outputs.hidden = true;
      summaryEl.hidden = true;
      idOut.textContent = "";
      mapOut.textContent = "";
      selectOut.textContent = "";
      return;
    }
    emptyEl.textContent = "Paste headers above to normalise them.";
    emptyEl.removeAttribute("role");
    emptyEl.hidden = true;
    outputs.hidden = false;
    idOut.textContent = result.identifiers;
    mapOut.textContent = result.renameMap;
    selectOut.textContent = result.selectList;
    var changed = result.mappings.filter(function (row) { return row.changed; }).length;
    summaryEl.hidden = false;
    summaryEl.textContent = result.mappings.length + " name" + (result.mappings.length === 1 ? "" : "s")
      + " \xB7 " + changed + " renamed";
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, 140);
  }

  input.addEventListener("input", schedule);
  document.querySelectorAll('input[name="names-mode"]').forEach(function (el) {
    el.addEventListener("change", render);
  });
  if (exampleBtn) {
    exampleBtn.addEventListener("click", function () {
      input.value = EXAMPLE;
      render();
    });
  }
  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    btn.setAttribute("aria-live", "polite");
    btn.addEventListener("click", async function () {
      render();
      var id = btn.getAttribute("data-copy");
      var el = document.getElementById(id);
      var text = el ? (el.textContent || "") : "";
      if (!text) return;
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(text);
        btn.textContent = "Copied";
      } catch (_) {
        btn.textContent = "Copy failed";
      }
      setTimeout(function () { btn.textContent = "Copy"; }, 1600);
    });
  });
  render();
})();
`;

// src/tool-catalog.ts
var TOOL_CATALOG = [
  {
    key: "scaffold",
    name: "SQL scaffold",
    description: "CSV / JSON \u2192 Snowflake DDL, load, MERGE.",
    glyph: "CREATE_",
    category: "SQL",
    keywords: "table schema generate copy into snowflake ddl csv json merge"
  },
  {
    key: "convert",
    name: "CSV \u2194 JSON",
    description: "Convert files. Keep your values intact.",
    glyph: "{ \u21C4 }",
    category: "DATA",
    keywords: "converter csv json file export records"
  },
  {
    key: "in-list",
    name: "SQL IN list",
    description: "Values \u2192 quoted, query-ready lists.",
    glyph: "IN ( )",
    category: "SQL",
    keywords: "quote strings numbers escape values query filter"
  },
  {
    key: "dedupe",
    name: "Dedupe lines",
    description: "Drop duplicates. Keep the order.",
    glyph: "A A \u2192 A",
    category: "DATA",
    keywords: "unique distinct remove duplicates text lines clean"
  },
  {
    key: "format",
    name: "SQL formatter",
    description: "Messy query \u2192 readable SQL.",
    glyph: "SELECT",
    category: "SQL",
    keywords: "format pretty print indent uppercase query snowflake"
  },
  {
    key: "lint",
    name: "SQL lint",
    description: "Catch common SQL mistakes.",
    glyph: "\u2713 SQL",
    category: "SQL",
    keywords: "linter check validate syntax mistakes where query snowflake"
  },
  {
    key: "names",
    name: "Column names",
    description: "Messy headers \u2192 clean SNAKE_CASE.",
    glyph: "a \u2192 A_B",
    category: "DATA",
    keywords: "names normalize normalise rename columns headers identifiers snake case snowflake"
  },
  {
    key: "compare",
    name: "Compare lists",
    description: "Find added, removed, and shared values.",
    glyph: "A \u2206 B",
    category: "DATA",
    keywords: "diff difference intersect intersection missing reconcile sets compare lists"
  }
];

// src/app.ts
var THEME_DEFAULT = "dark";
var THEME_BOOT = `
  <meta name="color-scheme" content="dark light" />
  <script>
    (function () {
      try {
        var t = localStorage.getItem("tt-theme");
        if (t !== "light" && t !== "dark") t = "${THEME_DEFAULT}";
        document.documentElement.setAttribute("data-theme", t);
      } catch (e) {
        document.documentElement.setAttribute("data-theme", "${THEME_DEFAULT}");
      }
    })();
  <\/script>
`;
var THEME_TOGGLE = `<button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch to light theme"><span class="theme-toggle-label" data-theme-label>Light</span></button>`;
var THEME_JS = `
(function () {
  var root = document.documentElement;
  var storageKey = "tt-theme";
  function currentTheme() {
    return root.getAttribute("data-theme") === "light" ? "light" : "dark";
  }
  function labelFor(theme) { return theme === "dark" ? "Light" : "Dark"; }
  function ariaFor(theme) {
    return theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  }
  function apply(theme) {
    root.setAttribute("data-theme", theme);
    try { localStorage.setItem(storageKey, theme); } catch (e) {}
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-label", ariaFor(theme));
      var label = btn.querySelector("[data-theme-label]");
      if (label) label.textContent = labelFor(theme);
    });
  }
  document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      apply(currentTheme() === "dark" ? "light" : "dark");
    });
  });
  apply(currentTheme());
  var menu = document.querySelector('.tool-menu');
  document.addEventListener('click', function (event) {
    if (menu && menu.open && !menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && menu && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
})();
`;
// The brand mark and colours travel with the page, so no other site can break them.
var BRAND_MARK = "data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%20160%20160%22%20width=%22160%22%20height=%22160%22%3E%3Crect%20width=%22160%22%20height=%22160%22%20rx=%2232%22%20fill=%22%231F3A5F%22/%3E%3Ccircle%20cx=%2280%22%20cy=%2252%22%20r=%2215%22%20fill=%22%23E8D9BC%22/%3E%3Crect%20x=%2252%22%20y=%2276%22%20width=%2256%22%20height=%2218%22%20rx=%229%22%20fill=%22%23E8D9BC%22/%3E%3Crect%20x=%2232%22%20y=%22103%22%20width=%2296%22%20height=%2221%22%20rx=%2210.5%22%20fill=%22%23C2703D%22/%3E%3C/svg%3E";
var BRAND_HEAD = `
  ${THEME_BOOT}
  <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="icon" href="${BRAND_MARK}">
`;
var SHARED_CSS = `
  :root {
    --tt-blue: #1f3a5f; --tt-slate: #3d5a7e; --tt-clay: #9e4c24;
    --tt-sand: #e8d9bc; --tt-ink: #17150f; --tt-paper: #fbfaf7;
    --tt-line: #ddd8cf; --tt-muted: #6b675f; --tt-radius: 10px;
    --tt-font-display: 'Space Grotesk', Helvetica, sans-serif;
    --tt-font-mono: 'IBM Plex Mono', monospace;
  }
  html { color-scheme: light; }
  html[data-theme="dark"] { color-scheme: dark; }
  [data-theme="dark"] {
    --tt-paper: #152538;
    --tt-ink: #FBFAF7;
    --tt-line: #2f4a6b;
    --tt-muted: #9aabbf;
    --tt-blue: #E8D9BC;
    --tt-slate: #9AABBF;
    --tt-clay: #e6a275;
  }
  :root { --tt-surface: color-mix(in srgb, var(--tt-ink) 4%, var(--tt-paper)); }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden] { display: none !important; }
  html, body {
    margin: 0; min-height: 100%;
    background: var(--tt-paper); color: var(--tt-ink);
    font-family: var(--tt-font-display);
  }
  .theme-toggle {
    appearance: none; margin: 0; padding: 0.4rem 0.7rem;
    border: 1px solid var(--tt-line); border-radius: var(--tt-radius);
    background: transparent; color: var(--tt-muted);
    font-family: var(--tt-font-mono); font-size: 0.7rem; font-weight: 500;
    letter-spacing: 0.1em; text-transform: uppercase; cursor: pointer;
  }
  .theme-toggle:hover { color: var(--tt-blue); border-color: var(--tt-blue); }
  .theme-toggle:focus-visible { outline: 2px solid var(--tt-clay); outline-offset: 2px; }
  a { color: var(--tt-blue); text-decoration: none; }
  a:hover { color: var(--tt-clay); }
  .shell { min-height: 100vh; display: flex; flex-direction: column; }
  .top-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 1rem;
    padding: 0.85rem max(1.25rem, calc((100vw - 1120px) / 2)); border-bottom: 1px solid var(--tt-line);
  }
  .brand {
    display: inline-flex; align-items: center; gap: 0.55rem;
    color: var(--tt-blue); text-decoration: none;
  }
  .brand img { width: 28px; height: 28px; border-radius: var(--tt-radius); }
  .brand-name { font-size: 1.1rem; font-weight: 700; letter-spacing: -0.02em; }
  .brand-tag {
    display: block; font-size: 0.72rem; font-weight: 500; color: var(--tt-muted);
  }
  .nav { display: flex; align-items: center; gap: 0.85rem; flex-wrap: wrap; justify-content: flex-end; }
  .nav a { font-size: 0.9rem; color: var(--tt-muted); }
  .nav a:hover { color: var(--tt-blue); }
  .nav a.is-active { color: var(--tt-blue); font-weight: 600; }
  .page { flex: 1; width: min(960px, 100%); margin: 0 auto; padding: 2rem 1.25rem 1.5rem; }
  .page-hub { width: min(1160px, 100%); }
  .skip-link { position: absolute; top: -6rem; left: 1rem; z-index: 20; padding: 0.7rem 1rem; background: var(--tt-paper); border: 2px solid var(--tt-blue); }
  .skip-link:focus { top: 0.5rem; }
  a:focus-visible, button:focus-visible, summary:focus-visible { outline: 2px solid var(--tt-clay); outline-offset: 4px; }
  .tool-menu { position: relative; }
  .tool-menu summary { cursor: pointer; font-size: 0.85rem; color: var(--tt-muted); padding: 0.5rem 0; }
  .tool-menu[open] summary { color: var(--tt-blue); }
  .tool-menu-links { position: absolute; right: 0; top: 2.4rem; z-index: 10; width: 210px; padding: 0.45rem; border: 1px solid var(--tt-line); border-radius: var(--tt-radius); background: var(--tt-paper); box-shadow: 0 10px 25px #0002; }
  .tool-menu-links a { display: block; padding: 0.6rem 0.65rem; border-radius: 5px; }
  .tool-menu-links a:hover, .tool-menu-links a.is-active { background: var(--tt-surface); }
  .hub-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.5rem; }
  .hub-heading h1 { margin: 0; font-size: clamp(1.8rem, 4vw, 2.3rem); }
  .local-badge { display: inline-flex; align-items: center; gap: 0.45rem; color: var(--tt-muted); font-size: 0.78rem; font-family: var(--tt-font-mono); }
  .local-badge::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #6da78a; }
  .tool-search-wrap { display: flex; align-items: center; width: min(100%, 355px); gap: 0.4rem; border: 1px solid var(--tt-line); border-radius: var(--tt-radius); padding: 0 0.7rem; background: var(--tt-surface); }
  .tool-search-wrap:focus-within { outline: 2px solid var(--tt-blue); outline-offset: 2px; }
  #tool-search { width: 100%; min-width: 0; height: 2.8rem; border: 0; outline: none; background: transparent; color: var(--tt-ink); font: inherit; font-size: 0.9rem; }
  #clear-search { border: 0; background: transparent; color: var(--tt-muted); cursor: pointer; font-size: 1.2rem; }
  .search-key { border: 1px solid var(--tt-line); padding: 0.05rem 0.35rem; border-radius: 3px; color: var(--tt-muted); }
  .hub-meta { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin: 0 0 0.8rem; }
  .tool-count { font: 0.75rem var(--tt-font-mono); color: var(--tt-muted); }
  .tool-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.85rem; }
  .tool-card { display: flex; flex-direction: column; min-width: 0; min-height: 136px; padding: 1.1rem; border: 1px solid var(--tt-line); border-radius: var(--tt-radius); background: var(--tt-surface); color: var(--tt-ink); transition: border-color 140ms, transform 140ms; }
  .tool-card:hover { border-color: var(--tt-blue); color: var(--tt-ink); transform: translateY(-2px); background: color-mix(in srgb, var(--tt-blue) 7%, var(--tt-paper)); }
  .tool-card-top { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 1.8rem; }
  .tool-glyph { font: 500 0.9rem var(--tt-font-mono); color: var(--tt-blue); }
  .tool-category { font: 0.62rem var(--tt-font-mono); color: var(--tt-muted); letter-spacing: 0.08em; }
  .tool-card-name { display: flex; justify-content: space-between; gap: 0.4rem; font-weight: 600; font-size: 1.02rem; color: var(--tt-ink); }
  .tool-arrow { color: var(--tt-muted); font-weight: 400; }
  .tool-card p { margin: 0.5rem 0 0; color: var(--tt-muted); font-size: 0.82rem; line-height: 1.5; }
  .tool-workspace, .workbench-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; align-items: start; }
  .tool-panel { min-width: 0; }
  .tool-input, .workbench-input, .tool-output { display: block; width: 100%; min-height: 18rem; margin: 0; padding: 0.85rem 1rem; border: 1px solid var(--tt-line); border-radius: var(--tt-radius); background: var(--tt-surface); color: var(--tt-ink); font: 0.85rem/1.5 var(--tt-font-mono); resize: vertical; tab-size: 2; }
  .tool-output { white-space: pre-wrap; overflow: auto; overflow-wrap: anywhere; }
  .tool-input:focus, .workbench-input:focus { outline: 2px solid var(--tt-blue); outline-offset: 1px; }
  .tool-status { min-height: 1.4em; margin: 0.7rem 0; color: var(--tt-muted); font: 0.78rem/1.5 var(--tt-font-mono); overflow-wrap: anywhere; min-width: 0; }
  .tool-options { display: flex; flex-wrap: wrap; align-items: center; gap: 0.7rem 1.2rem; margin: 0.85rem 0; color: var(--tt-muted); font-size: 0.85rem; }
  .tool-options label { display: inline-flex; align-items: center; gap: 0.4rem; cursor: pointer; }
  .tool-options select, .tool-options input[type=text] { max-width: 100%; padding: 0.35rem 0.5rem; border: 1px solid var(--tt-line); border-radius: 5px; background: var(--tt-surface); color: var(--tt-ink); font: inherit; }
  .tool-heading { margin-bottom: 1.2rem; }
  .tool-heading h1 { margin-bottom: 0.35rem; }
  .tool-heading p { color: var(--tt-muted); font-size: 0.95rem; }
  .preview-note { margin: 0.45rem 0 0; color: var(--tt-muted); font-size: 0.76rem; }
  [data-list-tool][aria-busy="true"] #list-results { opacity: 0.6; }
  [data-list-tool="compare"] .workbench-input { min-height: 12rem; }
  [data-list-tool="compare"] #list-results { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }
  [data-list-tool="compare"] .output-block { min-width: 0; }
  [data-list-tool="compare"] .output-head { flex-wrap: wrap; }
  [data-list-tool] .output-head .sample-actions { margin: 0; gap: 0.4rem; }
  [data-list-tool="compare"] .output-block pre { min-height: 8rem; max-height: 24rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  button:disabled { cursor: default; opacity: 0.45; }
  .findings { margin-top: 1.25rem; display: flex; flex-direction: column; gap: 0.55rem; }
  .finding {
    padding: 0.65rem 0.8rem; border-left: 3px solid var(--tt-line);
    background: var(--tt-surface); font-size: 0.92rem; line-height: 1.45;
  }
  .finding.error { border-left-color: #c45c5c; }
  .finding.warn { border-left-color: var(--tt-clay); }
  .finding.info { border-left-color: var(--tt-slate); }
  .finding-meta {
    font-family: var(--tt-font-mono); font-size: 0.72rem; letter-spacing: 0.06em;
    text-transform: uppercase; color: var(--tt-muted); margin: 0 0 0.25rem;
  }
  .finding-msg { margin: 0; color: var(--tt-ink); }
  .finding-msg, .mapping-note { overflow-wrap: anywhere; }
  #sql-input, #format-input, #names-input {
    width: 100%; min-height: 14rem; resize: vertical;
    padding: 0.85rem 1rem; border: 1px solid var(--tt-line);
    border-radius: var(--tt-radius); background: var(--tt-surface);
    color: var(--tt-ink); font-family: var(--tt-font-mono); font-size: 0.85rem;
    line-height: 1.45;
  }
  #sql-input:focus, #format-input:focus, #names-input:focus {
    outline: 2px solid var(--tt-blue); outline-offset: 1px;
  }
  #format-output, #names-identifiers, #names-rename-map, #names-select-list {
    margin: 0; min-height: 6rem; padding: 0.85rem 1rem;
    border: 1px solid var(--tt-line); border-radius: var(--tt-radius);
    background: var(--tt-surface); color: var(--tt-ink);
    font-family: var(--tt-font-mono); font-size: 0.85rem; line-height: 1.45;
    white-space: pre-wrap; overflow-x: auto;
  }
  .names-summary { margin: 1rem 0 0; font-family: var(--tt-font-mono); font-size: 0.82rem; color: var(--tt-muted); }

  .option-row {
    display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem;
    margin: 0.75rem 0 0;
  }
  .option-row label {
    display: inline-flex; align-items: center; gap: 0.45rem;
    font-size: 0.9rem; color: var(--tt-muted); cursor: pointer;
  }
  .lint-summary { margin: 1rem 0 0; font-family: var(--tt-font-mono); font-size: 0.82rem; color: var(--tt-muted); }
  h1 {
    margin: 0 0 0.75rem; font-size: 1.85rem; font-weight: 700;
    letter-spacing: -0.03em; color: var(--tt-blue); line-height: 1.2;
  }
  h2 {
    margin: 0 0 0.65rem; font-size: 0.78rem; font-weight: 500;
    font-family: var(--tt-font-mono); text-transform: uppercase;
    letter-spacing: 0.08em; color: var(--tt-muted);
  }
  p { margin: 0 0 1rem; line-height: 1.55; color: var(--tt-ink); }
  .lede { color: var(--tt-muted); font-size: 1.05rem; }
  .privacy-banner {
    margin: 0 0 1rem; color: var(--tt-muted); font-size: 0.78rem; line-height: 1.45;
  }
  .mono { font-family: var(--tt-font-mono); font-size: 0.9rem; }
  .field-label {
    display: block; margin: 0 0 0.4rem;
    font-size: 0.78rem; font-weight: 500; font-family: var(--tt-font-mono);
    text-transform: uppercase; letter-spacing: 0.08em; color: var(--tt-muted);
  }
  .format-row {
    display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem;
    margin: 0 0 0.75rem;
  }
  .format-toggle {
    display: inline-flex; border: 1px solid var(--tt-line); border-radius: var(--tt-radius);
    overflow: hidden;
  }
  .format-toggle label {
    display: inline-flex; align-items: center; gap: 0.35rem;
    padding: 0.4rem 0.75rem; font-size: 0.85rem; cursor: pointer;
    color: var(--tt-muted); background: var(--tt-paper);
  }
  .format-toggle label:has(input:checked) {
    color: var(--tt-ink); background: color-mix(in srgb, var(--tt-blue) 14%, var(--tt-paper));
  }
  .format-toggle input { accent-color: var(--tt-blue); }
  #format-hint { font-size: 0.85rem; color: var(--tt-muted); margin: 0; }
  #sample {
    width: 100%; min-height: 12rem; resize: vertical;
    padding: 0.85rem 1rem; border: 1px solid var(--tt-line);
    border-radius: var(--tt-radius); background: var(--tt-surface);
    color: var(--tt-ink); font-family: var(--tt-font-mono); font-size: 0.85rem;
    line-height: 1.45;
  }
  #sample:focus {
    outline: 2px solid var(--tt-blue); outline-offset: 1px;
  }
  .sample-actions {
    display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem;
    margin: 0.55rem 0 0; font-size: 0.9rem; color: var(--tt-muted);
  }
  .file-upload {
    display: inline-flex; align-items: center; gap: 0.45rem;
  }
  .file-upload input[type="file"] {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0;
  }
  .file-upload-btn {
    appearance: none; border: 1px solid var(--tt-line);
    background: var(--tt-paper); color: var(--tt-ink);
    font-family: var(--tt-font-display); font-size: 0.85rem;
    padding: 0.35rem 0.7rem; border-radius: var(--tt-radius); cursor: pointer;
  }
  .file-upload-btn:hover { color: var(--tt-blue); border-color: var(--tt-blue); }
  .file-upload-btn:focus-visible { outline: 2px solid var(--tt-clay); outline-offset: 2px; }
  #file-name { font-family: var(--tt-font-mono); font-size: 0.78rem; color: var(--tt-muted); overflow-wrap: anywhere; min-width: 0; }
  .url-row { margin: 1rem 0 0; }
  .url-load-row {
    display: flex; flex-wrap: wrap; align-items: center; gap: 0.55rem;
  }
  #sample-url {
    flex: 1 1 16rem; min-width: 0; padding: 0.55rem 0.75rem;
    border: 1px solid var(--tt-line); border-radius: var(--tt-radius);
    font-family: var(--tt-font-mono); font-size: 0.85rem; color: var(--tt-ink);
    background: var(--tt-surface);
  }
  #sample-url:focus { outline: 2px solid var(--tt-blue); outline-offset: 1px; }
  .url-hint { margin: 0.45rem 0 0; font-size: 0.85rem; color: var(--tt-muted); }
  .table-name-row { margin: 1rem 0 0; }
  #table-name {
    width: min(100%, 20rem); padding: 0.55rem 0.75rem;
    border: 1px solid var(--tt-line); border-radius: var(--tt-radius);
    font-family: var(--tt-font-mono); font-size: 0.9rem; color: var(--tt-ink);
    background: var(--tt-surface);
  }
  #table-name:focus { outline: 2px solid var(--tt-blue); outline-offset: 1px; }
  .error {
    margin: 0.75rem 0 0; padding: 0.65rem 0.8rem;
    border-left: 3px solid var(--tt-clay); color: var(--tt-ink);
    background: color-mix(in srgb, var(--tt-clay) 12%, var(--tt-paper));
    font-size: 0.92rem;
  }
  .mapping-note { font-size: 0.9rem; color: var(--tt-muted); }
  .column-list { display: flex; flex-direction: column; gap: 0.45rem; margin: 0.75rem 0 0; }
  .column-row {
    display: flex; flex-wrap: wrap; align-items: center; gap: 0.65rem;
  }
  .col-name { min-width: 10rem; max-width: 100%; overflow-wrap: anywhere; font-size: 0.85rem; }
  .column-row select {
    font-family: var(--tt-font-mono); font-size: 0.82rem;
    padding: 0.35rem 0.5rem; border: 1px solid var(--tt-line);
    border-radius: var(--tt-radius); background: var(--tt-surface); color: var(--tt-ink);
  }
  .key-list {
    display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; margin-top: 0.5rem;
  }
  .key-option {
    display: inline-flex; align-items: center; gap: 0.35rem;
    font-size: 0.9rem; color: var(--tt-ink); cursor: pointer;
  }
  .key-option input { accent-color: var(--tt-blue); }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0;
  }
  .outputs { margin-top: 2rem; }
  .output-block { margin-top: 1.25rem; min-width: 0; }
  .output-head {
    display: flex; align-items: center; justify-content: space-between;
    gap: 0.75rem; margin-bottom: 0.5rem;
  }
  .output-head h2 { margin: 0; }
  .copy-btn {
    appearance: none; border: 1px solid var(--tt-line); background: var(--tt-surface);
    color: var(--tt-muted); font-family: var(--tt-font-display); font-size: 0.8rem;
    padding: 0.3rem 0.65rem; border-radius: var(--tt-radius); cursor: pointer;
  }
  .copy-btn:hover { color: var(--tt-blue); border-color: var(--tt-blue); }
  .copy-btn:focus-visible { outline: 2px solid var(--tt-clay); outline-offset: 2px; }
  .output-block pre {
    margin: 0; padding: 0.9rem 1rem; overflow: auto;
    border: 1px solid var(--tt-line); border-radius: var(--tt-radius);
    background: color-mix(in srgb, var(--tt-blue) 8%, var(--tt-paper));
    font-family: var(--tt-font-mono); font-size: 0.82rem; line-height: 1.45;
    color: var(--tt-ink); white-space: pre; min-height: 3rem;
  }
  .empty-state {
    margin: 1.5rem 0 0; padding: 1rem 1.1rem;
    border: 1px dashed var(--tt-line); border-radius: var(--tt-radius);
    color: var(--tt-muted); font-size: 0.95rem;
  }
  .example-btn {
    appearance: none; border: none; background: transparent;
    color: var(--tt-blue); font-family: var(--tt-font-display); font-size: inherit;
    padding: 0; cursor: pointer; text-decoration: underline;
    text-underline-offset: 0.15em;
  }
  .example-btn:hover { color: var(--tt-clay); }
  .example-btn:focus-visible { outline: 2px solid var(--tt-clay); outline-offset: 2px; }
  footer {
    margin-top: 2.5rem; padding-top: 1rem; border-top: 1px solid var(--tt-line);
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; font-size: 0.78rem;
  }
  .footer-links { display: flex; gap: 1rem; }
  footer img { width: 16px; height: 16px; border-radius: 4px; }
  footer a { display: inline-flex; align-items: center; gap: 0.4rem; color: var(--tt-muted); }
  footer a:hover { color: var(--tt-blue); }
  @media (max-width: 980px) { .tool-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 600px) {
    .top-bar { padding: 0.75rem 1rem; gap: 0.7rem; }
    .brand-tag { display: none; }
    .brand-name { font-size: 1rem; }
    .nav { gap: 0.65rem; }
    .nav > a { display: none; }
    .page { padding: 1.4rem 1rem; }
    .hub-heading { gap: 1rem; margin-bottom: 1rem; }
    .tool-search-wrap { width: 100%; }
    .tool-card { padding: 0.85rem; min-height: 108px; }
    .tool-card-top { margin-bottom: 0.7rem; }
    .tool-card-name { font-size: 0.95rem; }
    .tool-card p { margin-top: 0.4rem; font-size: 0.77rem; line-height: 1.4; }
    .tool-category { display: none; }
    .tool-workspace, .workbench-grid { grid-template-columns: 1fr; }
    [data-list-tool="compare"] #list-results { grid-template-columns: 1fr; gap: 0; }
    .tool-input, .workbench-input, .tool-output { min-height: 13rem; }
    textarea, #sql-input, #format-input, #names-input, #sample, .tool-input, .workbench-input, #sample-url, #table-name { font-size: 16px; }
    .copy-btn, .file-upload-btn, .theme-toggle { min-height: 36px; }
  }
  @media (max-width: 350px) { .tool-grid { grid-template-columns: 1fr; } }
  @media (prefers-reduced-motion: reduce) { .tool-card { transition: none; } .tool-card:hover { transform: none; } }
`;
function navLink(href, label, key, active) {
  const current = active === key;
  return `<a href="${href}"${current ? ' class="is-active" aria-current="page"' : ""}>${label}</a>`;
}
__name(navLink, "navLink");
function layout(options) {
  const canonical = options.canonical ? `<link rel="canonical" href="https://eaglesheet.com${options.canonical}" />` : "";
  const appScript = options.script ? `<script>${options.script}<\/script>` : "";
  const active = options.active;
  return `<!DOCTYPE html>
<html lang="en" data-theme="${THEME_DEFAULT}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${options.title}</title>
  <meta name="description" content="${options.description}" />
  ${canonical}
  ${BRAND_HEAD}
  <style>${SHARED_CSS}</style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to tools</a>
  <div class="shell">
    <header class="top-bar">
      <a class="brand" href="/">
        <img src="${BRAND_MARK}" alt="" width="28" height="28" />
        <span>
          <span class="brand-name">eaglesheet</span>
          <span class="brand-tag">Data toolkit</span>
        </span>
      </a>
      <nav class="nav" aria-label="Site">
        ${navLink("/tools", "Tools", "hub", active)}
        <details class="tool-menu">
          <summary>Jump to tool</summary>
          <div class="tool-menu-links">${TOOL_CATALOG.map((tool) => navLink(`/${tool.key}`, tool.name, tool.key, active)).join("")}</div>
        </details>
        ${THEME_TOGGLE}
      </nav>
    </header>
    <main class="page${options.wide ? " page-hub" : ""}" id="main" tabindex="-1">
      <noscript><p class="error">Enable JavaScript to use these tools. Your data stays in your browser.</p></noscript>
      ${options.body}
      <footer>
        <a href="https://tamta.au">
          <img src="${BRAND_MARK}" alt="" width="16" height="16" />
          tamta.au
        </a>
        <div class="footer-links">${navLink("/about", "About", "about", active)}${navLink("/privacy", "Privacy", "privacy", active)}</div>
      </footer>
    </main>
  </div>
  ${appScript}
  <script>${THEME_JS}<\/script>
</body>
</html>`;
}
__name(layout, "layout");
function renderHub() {
  return layout({
    title: "eaglesheet \u2014 data toolkit",
    description: "Eight private browser tools for SQL, CSV, JSON, column names, and lists. Paste, transform, copy.",
    canonical: "/tools",
    active: "hub",
    wide: true,
    script: HUB_SCRIPT,
    body: `
      <div class="hub-heading">
        <h1>Data tools</h1>
        <div class="tool-search-wrap">
          <label class="sr-only" for="tool-search">Find a tool</label>
          <input id="tool-search" type="search" placeholder="Find a tool\u2026" autocomplete="off" spellcheck="false" aria-keyshortcuts="/" />
          <button id="clear-search" type="button" aria-label="Clear search" hidden>\xD7</button>
          <kbd class="search-key" aria-hidden="true">/</kbd>
        </div>
      </div>
      <div class="hub-meta">
        <span class="tool-count" id="search-status" role="status" aria-live="polite">${String(TOOL_CATALOG.length)} tools</span>
        <a class="local-badge" href="/privacy">Your data stays in your browser</a>
      </div>
      <div class="tool-grid" aria-label="Data tools">
        ${TOOL_CATALOG.map(
      (tool) => `
          <a class="tool-card" data-tool-card data-search="${tool.name} ${tool.description} ${tool.keywords}" href="/${tool.key}">
            <div class="tool-card-top" aria-hidden="true"><span class="tool-glyph">${tool.glyph}</span><span class="tool-category">${tool.category}</span></div>
            <span class="tool-card-name">${tool.name}<span class="tool-arrow" aria-hidden="true">\u2197</span></span>
          </a>`
    ).join("")}
      </div>
      <p id="search-empty" class="empty-state" hidden>No matching tools. Try \u201CSQL\u201D, \u201CCSV\u201D, or \u201Clists\u201D.</p>
    `
  });
}
__name(renderHub, "renderHub");
function renderScaffold() {
  return layout({
    title: "Scaffold \u2014 eaglesheet",
    description: "Paste a CSV or JSON sample and get CREATE TABLE, COPY INTO, and MERGE SQL for Snowflake. Everything runs in the browser.",
    canonical: "/scaffold",
    active: "scaffold",
    script: CLIENT_SCRIPT,
    body: `
      <h1>SQL scaffold</h1>

      <label class="field-label" for="sample">Sample</label>
      <div class="format-row">
        <div class="format-toggle" role="group" aria-label="Sample format">
          <label><input type="radio" name="format" value="csv" checked /> CSV</label>
          <label><input type="radio" name="format" value="json" /> JSON</label>
        </div>
        <p id="format-hint"></p>
      </div>
      <textarea id="sample" name="sample" spellcheck="false" placeholder="Paste a CSV header plus a few rows, or a JSON object / array."></textarea>
      <div class="sample-actions">
        <input id="sample-file" type="file" hidden accept=".csv,.json,.txt,text/csv,application/json,text/plain" />
        <button type="button" class="file-upload-btn" id="sample-file-btn">Upload file</button>
        <span id="file-name" aria-live="polite"></span>
        <button type="button" class="example-btn" id="load-example">Example</button>
      </div>

      <div class="url-row">
        <label class="field-label" for="sample-url">Sample URL</label>
        <div class="url-load-row">
          <input id="sample-url" name="sample-url" type="url" spellcheck="false" autocomplete="off" placeholder="https://example.com/data.csv" />
          <button type="button" class="file-upload-btn" id="load-url">Load URL</button>
        </div>
        <p class="url-hint">
          <button type="button" class="example-btn" id="seed-url">Try iris CSV</button>
          \u2014 small public Plotly dataset via jsDelivr (fetched in your browser).
        </p>
      </div>

      <div class="table-name-row">
        <label class="field-label" for="table-name">Table name</label>
        <input id="table-name" name="table-name" type="text" value="MY_TABLE" spellcheck="false" autocomplete="off" />
      </div>

      <p id="parse-error" class="error" role="alert" hidden></p>
      <div id="column-mapping" hidden></div>
      <div id="key-columns" hidden></div>

      <p id="empty-state" class="sr-only"></p>

      <section class="outputs" id="outputs" hidden aria-live="polite">
        <div class="output-block">
          <div class="output-head">
            <h2>CREATE TABLE</h2>
            <button type="button" class="copy-btn" data-copy="create-sql">Copy</button>
          </div>
          <pre id="create-sql" tabindex="0" aria-label="CREATE TABLE SQL"></pre>
        </div>
        <div class="output-block">
          <div class="output-head">
            <h2>FILE FORMAT and COPY INTO</h2>
            <button type="button" class="copy-btn" data-copy="load-sql">Copy</button>
          </div>
          <pre id="load-sql" tabindex="0" aria-label="Load SQL"></pre>
        </div>
        <div class="output-block">
          <div class="output-head">
            <h2>MERGE</h2>
            <button type="button" class="copy-btn" data-copy="merge-sql">Copy</button>
          </div>
          <pre id="merge-sql" tabindex="0" aria-label="MERGE SQL"></pre>
        </div>
      </section>
    `
  });
}
__name(renderScaffold, "renderScaffold");
function renderLint() {
  return layout({
    title: "Lint \u2014 eaglesheet",
    description: "In-browser SQL linter for common data-engineering footguns, with Snowflake-oriented notes.",
    canonical: "/lint",
    active: "lint",
    script: LINT_SCRIPT,
    body: `
      <h1>SQL lint</h1>

      <label class="field-label" for="sql-input">SQL</label>
      <textarea id="sql-input" spellcheck="false" placeholder="Paste a query or DML statement."></textarea>
      <div class="sample-actions">
        <button type="button" class="example-btn" id="load-lint-example">Load example</button>
      </div>

      <p id="lint-summary" class="lint-summary" hidden></p>
      <div id="findings" class="findings" aria-live="polite"></div>
      <p id="lint-empty" class="empty-state" hidden></p>
    `
  });
}
__name(renderLint, "renderLint");
function renderFormat() {
  return layout({
    title: "Format \u2014 eaglesheet",
    description: "In-browser SQL formatter for warehouse SQL. Paste messy queries, get readable layout.",
    canonical: "/format",
    active: "format",
    script: FORMAT_SCRIPT,
    body: `
      <h1>SQL formatter</h1>

      <label class="field-label" for="format-input">SQL</label>
      <textarea id="format-input" spellcheck="false" placeholder="Paste a query or DML statement."></textarea>
      <div class="sample-actions option-row">
        <button type="button" class="example-btn" id="load-format-example">Load example</button>
        <label><input type="checkbox" id="uppercase-keywords" checked /> Uppercase keywords</label>
      </div>

      <section class="output-block" aria-live="polite">
        <div class="output-head">
          <h2>Formatted</h2>
          <button type="button" class="copy-btn" data-copy="format-output">Copy</button>
        </div>
        <pre id="format-output" tabindex="0" aria-label="Formatted SQL"></pre>
      </section>
      <p id="format-empty" class="empty-state" hidden></p>
    `
  });
}
__name(renderFormat, "renderFormat");
function renderNames() {
  return layout({
    title: "Names \u2014 eaglesheet",
    description: "Turn messy column headers into Snowflake-safe SNAKE_CASE identifiers, with a rename map and AS select list.",
    canonical: "/names",
    active: "names",
    script: NAMES_SCRIPT,
    body: `
      <h1>Column names</h1>

      <label class="field-label" for="names-input">Headers</label>
      <div class="format-row">
        <div class="format-toggle" role="group" aria-label="Input shape">
          <label><input type="radio" name="names-mode" value="auto" checked /> Auto</label>
          <label><input type="radio" name="names-mode" value="csv" /> CSV header</label>
          <label><input type="radio" name="names-mode" value="lines" /> One per line</label>
        </div>
      </div>
      <textarea id="names-input" spellcheck="false" placeholder="Order Id,Customer Name,Total $&#10;or one name per line"></textarea>
      <div class="sample-actions">
        <button type="button" class="example-btn" id="load-names-example">Load example</button>
      </div>

      <p id="names-summary" class="names-summary" hidden></p>
      <p id="names-empty" class="empty-state" hidden></p>

      <section class="outputs" id="names-outputs" hidden aria-live="polite">
        <div class="output-block">
          <div class="output-head">
            <h2>Identifiers</h2>
            <button type="button" class="copy-btn" data-copy="names-identifiers">Copy</button>
          </div>
          <pre id="names-identifiers" tabindex="0" aria-label="Identifiers"></pre>
        </div>
        <div class="output-block">
          <div class="output-head">
            <h2>Rename map</h2>
            <button type="button" class="copy-btn" data-copy="names-rename-map">Copy</button>
          </div>
          <pre id="names-rename-map" tabindex="0" aria-label="Rename map"></pre>
        </div>
        <div class="output-block">
          <div class="output-head">
            <h2>SELECT list (AS)</h2>
            <button type="button" class="copy-btn" data-copy="names-select-list">Copy</button>
          </div>
          <pre id="names-select-list" tabindex="0" aria-label="SELECT list"></pre>
        </div>
      </section>
    `
  });
}
__name(renderNames, "renderNames");
function renderAbout() {
  return layout({
    title: "About \u2014 eaglesheet",
    description: "About eaglesheet, a small in-browser data toolkit.",
    canonical: "/about",
    active: "about",
    body: `
      <h1>About</h1>
      <p>A pocket toolkit for data engineers. Generate SQL, convert files, clean names, and compare lists.</p>
      <p>No accounts. No uploads. Your work stays in the browser.</p>
      <p>Made by <a href="https://tamta.au">Tam Ta</a>. <a href="/tools">Get back to the tools \u2192</a></p>
    `
  });
}
__name(renderAbout, "renderAbout");
function renderPrivacy() {
  return layout({
    title: "Privacy \u2014 eaglesheet",
    description: "Privacy for eaglesheet: samples and SQL stay in the browser.",
    canonical: "/privacy",
    active: "privacy",
    body: `
      <h1>Privacy</h1>
      <p>Every tool runs in your browser: scaffolding, linting, formatting, name normalisation, conversion, and list operations. Pasted samples, headers, lists, and SQL are never posted to eaglesheet, logged, or stored.</p>
      <p>Loading a public URL uses your browser to fetch the file directly. The Worker serves HTML and records a traffic datapoint (path, country, method, status). It does not see sample or SQL content.</p>
      <p>No accounts, cookies for tracking, or third-party analytics. See also the portfolio notes on <a href="https://tamta.au">tamta.au</a>.</p>
    `
  });
}
__name(renderPrivacy, "renderPrivacy");
function renderNotFound() {
  return layout({
    title: "Not found \u2014 eaglesheet",
    description: "Page not found.",
    body: `
      <h1>Not found</h1>
      <p>No page at this URL. <a href="/tools">Back to tools</a>.</p>
    `
  });
}
__name(renderNotFound, "renderNotFound");
function handleApp(request, _env, context) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return methodNotAllowed(context.requestId, ["GET", "HEAD"]);
  }
  if (path === "/tools") {
    return html(renderHub(), context.requestId);
  }
  if (path === "/scaffold") {
    return html(renderScaffold(), context.requestId);
  }
  if (path === "/lint") {
    return html(renderLint(), context.requestId);
  }
  if (path === "/format") {
    return html(renderFormat(), context.requestId);
  }
  if (path === "/names") {
    return html(renderNames(), context.requestId);
  }
  if (path === "/convert") {
    return html(
      layout({
        title: "CSV \u2194 JSON \u2014 eaglesheet",
        description: "Convert CSV and JSON in your browser. Preserve quoted fields, headers, and values. No upload required.",
        canonical: "/convert",
        active: "convert",
        body: renderConvertBody(),
        script: CONVERT_SCRIPT
      }),
      context.requestId
    );
  }
  if (path === "/in-list" || path === "/dedupe" || path === "/compare") {
    const key = path.slice(1);
    const tool = TOOL_CATALOG.find((entry) => entry.key === key);
    if (!tool)
      return html(renderNotFound(), context.requestId, { status: 404 });
    return html(
      layout({
        title: `${tool.name} \u2014 eaglesheet`,
        description: tool.description,
        canonical: path,
        active: key,
        body: renderListToolBody(key),
        script: LIST_TOOLS_SCRIPT
      }),
      context.requestId
    );
  }
  if (path === "/about") {
    return html(renderAbout(), context.requestId);
  }
  if (path === "/privacy") {
    return html(renderPrivacy(), context.requestId);
  }
  return html(renderNotFound(), context.requestId, { status: 404 });
}
__name(handleApp, "handleApp");

// src/platform.ts
function requestId(request) {
  return request.headers.get("cf-ray")?.split("-")[0] ?? crypto.randomUUID();
}
__name(requestId, "requestId");
function logEvent(level, event, fields) {
  const record = {
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    level,
    event,
    ...fields
  };
  const output = JSON.stringify(record);
  if (level === "error") console.error(output);
  else if (level === "warn") console.warn(output);
  else console.log(output);
}
__name(logEvent, "logEvent");
function logTraffic(env, request, status) {
  const traffic = env.TRAFFIC;
  if (!traffic) return;
  const country = typeof request.cf?.country === "string" && request.cf.country ? request.cf.country : "XX";
  const pathname = new URL(request.url).pathname;
  traffic.writeDataPoint({
    blobs: [pathname, country, request.method],
    doubles: [status],
    indexes: ["eaglesheet"]
  });
}
__name(logTraffic, "logTraffic");

// src/index.ts
var index_default = {
  async fetch(request, env) {
    const requestId2 = requestId(request);
    const startedAt = Date.now();
    let status = 500;
    try {
      const session = null;
      const response = await Promise.resolve(
        handleApp(request, env, { requestId: requestId2, session })
      );
      status = response.status;
      logTraffic(env, request, status);
      return response;
    } catch (error) {
      if (error instanceof HttpError) {
        status = error.status;
        const response2 = json(
          { error: { code: error.code, message: error.message }, requestId: requestId2 },
          requestId2,
          {
            status,
            headers: status === 429 ? { "Retry-After": "60" } : void 0
          }
        );
        logTraffic(env, request, status);
        return response2;
      }
      logEvent("error", "request_failed", {
        requestId: requestId2,
        method: request.method,
        path: new URL(request.url).pathname,
        errorName: error instanceof Error ? error.name : "UnknownError"
      });
      const response = json(
        {
          error: { code: "internal_error", message: "Internal server error." },
          requestId: requestId2
        },
        requestId2,
        { status }
      );
      logTraffic(env, request, status);
      return response;
    } finally {
      logEvent("info", "request_completed", {
        requestId: requestId2,
        method: request.method,
        path: new URL(request.url).pathname,
        status,
        durationMs: Date.now() - startedAt
      });
    }
  }
};
export {
  index_default as default
};
