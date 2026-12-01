import type { InstantToolResult } from '../types/search';

// Safe recursive-descent arithmetic & scientific parser (no eval or Function)
function evaluateMathExpression(input: string): number | null {
  const normalized = input
    .trim()
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\be\b/gi, String(Math.E));

  // Must look like math (contain at least one digit and an operator or math function)
  if (!/[\d]/.test(normalized)) return null;
  if (!/[+\-*/^%()]|\b(sqrt|sin|cos|tan|log|ln|abs|round|floor|ceil)\b/i.test(normalized)) {
    return null;
  }
  // Reject non-math words
  const stripped = normalized.replace(/\b(sqrt|sin|cos|tan|log|ln|abs|round|floor|ceil)\b/gi, '');
  if (/[a-zA-Z_$]/.test(stripped)) return null;

  let pos = 0;

  function skipWhitespace() {
    while (pos < normalized.length && /\s/.test(normalized[pos])) pos++;
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      skipWhitespace();
      const ch = normalized[pos];
      if (ch === '+') {
        pos++;
        left += parseTerm();
      } else if (ch === '-') {
        pos++;
        left -= parseTerm();
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (true) {
      skipWhitespace();
      const ch = normalized[pos];
      if (ch === '*') {
        pos++;
        left *= parsePower();
      } else if (ch === '/') {
        pos++;
        const right = parsePower();
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else if (ch === '%') {
        pos++;
        left %= parsePower();
      } else {
        break;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    skipWhitespace();
    if (normalized[pos] === '^') {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    skipWhitespace();
    if (normalized[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    if (normalized[pos] === '+') {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    skipWhitespace();
    const slice = normalized.slice(pos);
    const fnMatch = slice.match(/^(sqrt|sin|cos|tan|log|ln|abs|round|floor|ceil)\s*\(/i);
    if (fnMatch) {
      const fnName = fnMatch[1].toLowerCase();
      pos += fnMatch[0].length;
      const arg = parseExpression();
      skipWhitespace();
      if (normalized[pos] !== ')') throw new Error('Missing closing parenthesis');
      pos++;
      switch (fnName) {
        case 'sqrt':
          if (arg < 0) throw new Error('Negative sqrt');
          return Math.sqrt(arg);
        case 'sin':
          return Math.sin(arg);
        case 'cos':
          return Math.cos(arg);
        case 'tan':
          return Math.tan(arg);
        case 'log':
          return Math.log10(arg);
        case 'ln':
          return Math.log(arg);
        case 'abs':
          return Math.abs(arg);
        case 'round':
          return Math.round(arg);
        case 'floor':
          return Math.floor(arg);
        case 'ceil':
          return Math.ceil(arg);
      }
    }

    if (normalized[pos] === '(') {
      pos++;
      const val = parseExpression();
      skipWhitespace();
      if (normalized[pos] !== ')') throw new Error('Missing closing parenthesis');
      pos++;
      return val;
    }

    const numMatch = normalized.slice(pos).match(/^(\d+(\.\d+)?|\.\d+)/);
    if (!numMatch) throw new Error('Unexpected token');
    pos += numMatch[0].length;
    return parseFloat(numMatch[0]);
  }

  try {
    const result = parseExpression();
    skipWhitespace();
    if (pos !== normalized.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

function formatNumber(n: number): string {
  if (Math.abs(n) >= 1e12 || (Math.abs(n) > 0 && Math.abs(n) < 1e-6)) {
    return n.toExponential(6);
  }
  const rounded = Math.round(n * 1e8) / 1e8;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

interface UnitDef {
  category: 'length' | 'mass' | 'data' | 'speed';
  factorToBase: number;
  label: string;
}

const UNITS: Record<string, UnitDef> = {
  m: { category: 'length', factorToBase: 1, label: 'meters' },
  meter: { category: 'length', factorToBase: 1, label: 'meters' },
  meters: { category: 'length', factorToBase: 1, label: 'meters' },
  km: { category: 'length', factorToBase: 1000, label: 'kilometers' },
  kilometer: { category: 'length', factorToBase: 1000, label: 'kilometers' },
  kilometers: { category: 'length', factorToBase: 1000, label: 'kilometers' },
  cm: { category: 'length', factorToBase: 0.01, label: 'centimeters' },
  mm: { category: 'length', factorToBase: 0.001, label: 'millimeters' },
  mi: { category: 'length', factorToBase: 1609.344, label: 'miles' },
  mile: { category: 'length', factorToBase: 1609.344, label: 'miles' },
  miles: { category: 'length', factorToBase: 1609.344, label: 'miles' },
  ft: { category: 'length', factorToBase: 0.3048, label: 'feet' },
  foot: { category: 'length', factorToBase: 0.3048, label: 'feet' },
  feet: { category: 'length', factorToBase: 0.3048, label: 'feet' },
  in: { category: 'length', factorToBase: 0.0254, label: 'inches' },
  inch: { category: 'length', factorToBase: 0.0254, label: 'inches' },
  inches: { category: 'length', factorToBase: 0.0254, label: 'inches' },
  yd: { category: 'length', factorToBase: 0.9144, label: 'yards' },
  yards: { category: 'length', factorToBase: 0.9144, label: 'yards' },

  g: { category: 'mass', factorToBase: 1, label: 'grams' },
  gram: { category: 'mass', factorToBase: 1, label: 'grams' },
  grams: { category: 'mass', factorToBase: 1, label: 'grams' },
  kg: { category: 'mass', factorToBase: 1000, label: 'kilograms' },
  kilogram: { category: 'mass', factorToBase: 1000, label: 'kilograms' },
  kilograms: { category: 'mass', factorToBase: 1000, label: 'kilograms' },
  lb: { category: 'mass', factorToBase: 453.59237, label: 'pounds' },
  lbs: { category: 'mass', factorToBase: 453.59237, label: 'pounds' },
  pound: { category: 'mass', factorToBase: 453.59237, label: 'pounds' },
  pounds: { category: 'mass', factorToBase: 453.59237, label: 'pounds' },
  oz: { category: 'mass', factorToBase: 28.349523125, label: 'ounces' },
  ounce: { category: 'mass', factorToBase: 28.349523125, label: 'ounces' },
  ounces: { category: 'mass', factorToBase: 28.349523125, label: 'ounces' },

  b: { category: 'data', factorToBase: 1, label: 'bytes' },
  kb: { category: 'data', factorToBase: 1024, label: 'kilobytes' },
  mb: { category: 'data', factorToBase: 1024 ** 2, label: 'megabytes' },
  gb: { category: 'data', factorToBase: 1024 ** 3, label: 'gigabytes' },
  tb: { category: 'data', factorToBase: 1024 ** 4, label: 'terabytes' },

  mph: { category: 'speed', factorToBase: 0.44704, label: 'mph' },
  'km/h': { category: 'speed', factorToBase: 1 / 3.6, label: 'km/h' },
  kph: { category: 'speed', factorToBase: 1 / 3.6, label: 'km/h' },
  'm/s': { category: 'speed', factorToBase: 1, label: 'm/s' },
};

function tryUnitConversion(query: string): InstantToolResult | null {
  const tempMatch = query
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*°?\s*(c|celsius|f|fahrenheit|k|kelvin)\s+(?:to|in|as)\s+°?\s*(c|celsius|f|fahrenheit|k|kelvin)$/i);

  if (tempMatch) {
    const value = parseFloat(tempMatch[1]);
    const from = tempMatch[2][0].toLowerCase();
    const to = tempMatch[3][0].toLowerCase();
    let celsius = value;
    if (from === 'f') celsius = ((value - 32) * 5) / 9;
    if (from === 'k') celsius = value - 273.15;

    let out = celsius;
    if (to === 'f') out = (celsius * 9) / 5 + 32;
    if (to === 'k') out = celsius + 273.15;

    const unitNames: Record<string, string> = { c: '°C', f: '°F', k: 'K' };
    return {
      type: 'converter',
      label: 'Temperature Conversion',
      primaryValue: `${formatNumber(out)} ${unitNames[to]}`,
      secondaryValue: `${formatNumber(value)} ${unitNames[from]}`,
      expression: `${value} ${unitNames[from]} = ${formatNumber(out)} ${unitNames[to]}`,
    };
  }

  const unitMatch = query
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*([a-z/]+)\s+(?:to|in|as)\s+([a-z/]+)$/i);

  if (!unitMatch) return null;
  const val = parseFloat(unitMatch[1]);
  const fromKey = unitMatch[2].toLowerCase();
  const toKey = unitMatch[3].toLowerCase();
  const fromUnit = UNITS[fromKey];
  const toUnit = UNITS[toKey];

  if (!fromUnit || !toUnit || fromUnit.category !== toUnit.category) return null;

  const converted = (val * fromUnit.factorToBase) / toUnit.factorToBase;
  return {
    type: 'converter',
    label: 'Unit Conversion',
    primaryValue: `${formatNumber(converted)} ${toUnit.label}`,
    secondaryValue: `${formatNumber(val)} ${fromUnit.label}`,
    expression: `${val} ${fromUnit.label} = ${formatNumber(converted)} ${toUnit.label}`,
  };
}

function rgbToHsl(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function tryColorTool(query: string): InstantToolResult | null {
  const q = query.trim();
  const hexMatch = q.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const fullHex = `#${hex.toUpperCase()}`;
    return {
      type: 'color',
      label: 'Color Inspector',
      primaryValue: fullHex,
      secondaryValue: `rgb(${r}, ${g}, ${b})`,
      meta: {
        hex: fullHex,
        rgb: `rgb(${r}, ${g}, ${b})`,
        hsl: rgbToHsl(r, g, b),
      },
    };
  }
  return null;
}

function tryTimeTool(query: string): InstantToolResult | null {
  const q = query.trim().toLowerCase();
  if (
    q === 'current time' ||
    q === 'what time is it' ||
    q === 'time now' ||
    q === 'unix timestamp' ||
    q === 'utc time' ||
    q === 'today date' ||
    q === "today's date"
  ) {
    const now = new Date();
    const localStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const dateStr = now.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const utcStr = now.toUTCString();
    const unix = Math.floor(now.getTime() / 1000);

    return {
      type: 'time',
      label: q.includes('unix') ? 'Unix Epoch Timestamp' : 'Local Time & Date',
      primaryValue: q.includes('unix') ? String(unix) : localStr,
      secondaryValue: dateStr,
      meta: {
        utc: utcStr,
        unix: String(unix),
      },
    };
  }
  return null;
}

export function evaluateInstantTool(query: string): InstantToolResult | null {
  if (!query.trim()) return null;

  const colorRes = tryColorTool(query);
  if (colorRes) return colorRes;

  const timeRes = tryTimeTool(query);
  if (timeRes) return timeRes;

  const unitRes = tryUnitConversion(query);
  if (unitRes) return unitRes;

  const mathRes = evaluateMathExpression(query);
  if (mathRes !== null) {
    return {
      type: 'calculator',
      label: 'Calculator',
      primaryValue: formatNumber(mathRes),
      expression: `${query.trim()} =`,
    };
  }

  return null;
}
