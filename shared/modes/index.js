// Список режимов. Каждый файл отдаёт один или несколько режимов по контракту.
import a from './pack1.js';
import b from './pack2.js';
import c from './pack3.js';
import d from './pack4.js';
export const MODES = [...a, ...b, ...c, ...d];
export const MODE = Object.fromEntries(MODES.map(m => [m.id, m]));
