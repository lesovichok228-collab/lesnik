// Общие данные клиента и сервера. Единственный источник правды.
// Темп: за шаг игры проходит 1/30 с, а шагов в настоящей секунде TICK. 30 = полная скорость, 24 = на 20% спокойнее
export const TICK = 24, DT = 1 / 30, SPEED = TICK * DT, SNAP_EVERY = 2;
export const MAX_PLAYERS = 24, BOT_FILL = 6, ROUNDS = 5; // боты добирают до BOT_FILL
export const T_INTRO = 9.6, T_RESULT = 7.2, T_PODIUM = 12; // фазы: 12, 9 и 15 настоящих секунд, «Понятно» от всех людей сокращает
export const PR = 0.45, PH = 1.5, KILL_Y = -9; // радиус и рост бойца, ниже этого он выпал
export const GRAV = 26, JUMP = 9.6, VMAX = 6.4; // прыжок: высота ~1.75 м, дальность с разбега ~4.7 м, с нырком ~7
export const VOICE_RANGE = 1e9; // голос слышат все
export const BTN = { ATK: 1, HEAVY: 2, JUMP: 8, SKILL: 16, GRAB: 32 };
export const ACT = { IDLE: 0, L1: 1, L2: 2, L3: 3, HEAVY: 4, SKILL: 5, DODGE: 6, THROW: 7, HURT: 8, STUN: 9, DEAD: 10 }; // DODGE = нырок
export const ACTT = {
  1: { d: 0.3, h: 0.1 }, 2: { d: 0.3, h: 0.1 }, 3: { d: 0.45, h: 0.17 }, 4: { d: 0.8, h: 0.42 }, 5: { d: 0.7, h: 0.25 },
  6: { d: 0.55, h: 0 }, 7: { d: 0.35, h: 0.1 }, 8: { d: 0.3, h: 0 }, 9: { d: 1.2, h: 0 }, 10: { d: 2, h: 0 },
};
export const FL = { PROT: 2, INVIS: 4, BUFF: 8, SLOW: 16, BOT: 32, VOICE: 64, SPIN: 128, OUT: 256, AIR: 512, HOLD: 1024, HELD: 2048, BALL: 4096, BIG: 8192, SIT: 16384 };
// proj: как выглядит бросок. rng дальность удара от центра, м. v скорость бега м/с
// sk.kind: dash рывок | slam удар по земле вокруг | shot снаряды | yell крик конусом | heal лечение | buff усиление
//          spin вертушка | trap капкан | blink прыжок за спину | invis невидимость | pull притянуть
export const CH = [
  { k: 'les', n: 'Лесник', m: 'les', w: 'axe', hp: 110, v: 5.0, dmg: 12, rng: 1.9, proj: 'candy', d: 'Просто из леса. Топор, капканы и конфеты с кладбища', sk: { kind: 'trap', n: 'Капкан', cd: 7, max: 3, dmg: 22, stun: 1.4, r: 0.9, life: 40 } },
  { k: 'bur', n: 'Бурбек', m: 'bur', w: 'pipe', hp: 120, v: 4.7, dmg: 12, rng: 1.8, proj: 'cup', d: 'Чат ВЫКЛ. И все рядом тоже выкл', sk: { kind: 'yell', n: 'Чат ВЫКЛ.', cd: 11, r: 7, arc: 1.3, dmg: 10, stun: 1.5, kb: 2 } },
  { k: 'gir', n: 'Гирос', m: 'gir', w: 'fist', hp: 165, v: 4.0, dmg: 15, rng: 2.0, proj: 'micro', d: 'Мегабосс с креслом. Сидит, не бухтит', sk: { kind: 'slam', n: 'Сидим не бухтим', cd: 9, r: 4.2, dmg: 26, kb: 9, stun: 0.5 } },
  { k: 'prx', n: 'Олдпрокс', m: 'prx', w: 'fist', hp: 100, v: 5.3, dmg: 11, rng: 1.7, proj: 'snow', d: 'Всегда спиной. Но видит всех', sk: { kind: 'blink', n: 'Ты следующий', cd: 8, rng: 11, dmg: 18, stun: 0.5 } },
  { k: 'lot', n: 'Грязный Лотос', m: 'lot', w: 'chak', hp: 115, v: 5.1, dmg: 12, rng: 2.0, proj: 'chak', d: 'Бита из чак-чака. Липнет', sk: { kind: 'dash', n: 'Казел!', cd: 7, dist: 7, dmg: 22, kb: 7, stun: 0.6 } },
  { k: 'hail', n: 'Hail', m: 'hail', w: 'bat', hp: 95, v: 5.6, dmg: 11, rng: 1.9, proj: 'bottle', d: 'Бита с гвоздями и плохое настроение', sk: { kind: 'spin', n: 'Всё плохо.', cd: 9, dur: 1.8, r: 2.4, dmg: 7 } },
  { k: 'ser', n: 'Сергей Иваныч', m: 'ser', w: 'fist', hp: 140, v: 4.3, dmg: 14, rng: 1.8, proj: 'star', d: 'Звезда чата. Долг верни', sk: { kind: 'shot', n: 'Фура сбила', cd: 10, n2: 1, dmg: 32, spd: 15, r: 1.5, rng: 22, proj: 'truck', kb: 12 } },
  { k: 'mar', n: 'Маруся', m: 'mar', w: 'purse', hp: 95, v: 5.4, dmg: 10, rng: 1.7, proj: 'heel', d: 'Лечит себя и бьёт сумочкой', sk: { kind: 'heal', n: 'Закажи доставку', cd: 13, hp: 45 } },
  { k: 'gua', n: 'Майор', m: 'gua', w: 'club', hp: 125, v: 4.8, dmg: 12, rng: 1.9, proj: 'pie', d: 'Днём участковый, ночью сторож. Одно лицо', sk: { kind: 'pull', n: 'Стоять!', cd: 9, rng: 10, dmg: 10, stun: 1.1 } },
  { k: 'm1', n: 'Димас', m: 'm1', w: 'pipe', hp: 110, v: 5.2, dmg: 12, rng: 1.9, proj: 'bottle', d: 'Есть чё? Проверит быстро', sk: { kind: 'dash', n: 'С разбега', cd: 6.5, dist: 6, dmg: 20, kb: 6, stun: 0.5 } },
  { k: 'm2', n: 'Максим', m: 'm2', w: 'fist', hp: 95, v: 5.4, dmg: 10, rng: 1.7, proj: 'bottle', d: 'Кидает бутылки веером', sk: { kind: 'shot', n: 'Накидайте реакций', cd: 8, n2: 5, spread: 0.5, dmg: 10, spd: 17, r: 0.4, rng: 16, proj: 'bottle', kb: 2 } },
  { k: 'm3', n: 'Бугай', m: 'm3', w: 'fist', hp: 170, v: 4.1, dmg: 16, rng: 2.0, proj: 'brick', d: 'Большой. Медленный. Обидчивый', sk: { kind: 'slam', n: 'Двумя сверху', cd: 8.5, r: 3.6, dmg: 28, kb: 7, stun: 0.7 } },
  { k: 'san', n: 'Граф', m: 'san', w: 'sack', hp: 135, v: 4.6, dmg: 13, rng: 2.0, proj: 'gift', d: 'Плохой Санта. Подарки взрываются', sk: { kind: 'shot', n: 'С наступающим', cd: 9, n2: 3, spread: 0.6, dmg: 15, spd: 13, r: 0.7, rng: 15, proj: 'gift', kb: 5 } },
  { k: 'sha', n: 'Шаман', m: 'sha', w: 'staff', hp: 95, v: 5.0, dmg: 11, rng: 2.1, proj: 'shroom', d: 'Хотел газом накачать. Теперь порчей', sk: { kind: 'yell', n: 'Порча', cd: 9, r: 8, arc: 3.14, dmg: 14, slow: 3, stun: 0.3, kb: 0 } },
  { k: 'ale', n: 'Алёша', m: 'ale', sc: 0.72, w: '', hp: 135, v: 5.2, dmg: 13, rng: 2.6, proj: 'leaf', d: 'Жираф. Админ МХЧ. Бьёт шеей', sk: { kind: 'spin', n: 'Шеей наотмашь', cd: 9, dur: 1.3, r: 3.4, dmg: 9 } },
  { k: 'vil', n: 'Вильдон', m: 'vil', w: '', hp: 180, v: 3.9, dmg: 14, rng: 2.2, proj: 'dumpling', d: 'Не встаёт с кровати. Кровать на ходу', sk: { kind: 'heal', n: 'Пельмешки', cd: 14, hp: 60 } },
  { k: 'bear', n: 'Миша', m: 'bear', w: '', hp: 160, v: 4.5, dmg: 16, rng: 2.1, proj: 'mug', d: 'Медведь в жилетке. Проснулся', sk: { kind: 'buff', n: 'Разбудили', cd: 14, dur: 5, spd: 1.35, dmg: 1.4, def: 0.7 } },
  { k: 'moose', n: 'Турбик', m: 'moose', sc: 0.8, w: '', hp: 155, v: 5.0, dmg: 14, rng: 2.4, proj: 'pine', d: 'Лось на турбонаддуве', sk: { kind: 'dash', n: 'Турбонаддув', cd: 8, dist: 11, dmg: 24, kb: 10, stun: 0.6 } },
  { k: 'hog', n: 'Хряк', m: 'hog', w: '', hp: 150, v: 5.0, dmg: 13, rng: 2.0, proj: 'mud', d: 'Кормили 1265 раз', sk: { kind: 'dash', n: 'Пятаком', cd: 6.5, dist: 8, dmg: 20, kb: 8, stun: 0.4 } },
  { k: 'dog', n: 'Пёс', m: 'dog', sc: 1.6, w: '', hp: 100, v: 6.0, dmg: 11, rng: 1.8, proj: 'bone', d: 'Основа чата. В галстуке', sk: { kind: 'yell', n: 'Гав', cd: 9, r: 8, arc: 1.6, dmg: 12, stun: 0.9, kb: 6 } },
  { k: 'cat', n: 'Кот', m: 'cat', sc: 2.2, w: '', hp: 85, v: 6.2, dmg: 11, rng: 1.7, proj: 'fish', d: 'Решил, что это печка, и лёг', sk: { kind: 'invis', n: 'Меня тут нет', cd: 12, dur: 4, dmg: 2 } },
  { k: 'rat', n: 'Крысак', m: 'rat', sc: 2.1, w: '', hp: 90, v: 6.1, dmg: 11, rng: 1.7, proj: 'cheese', d: 'Жирафокрыс. Скоро узнаем, кто', sk: { kind: 'blink', n: 'По норам', cd: 7, rng: 10, dmg: 16, stun: 0.4 } },
  { k: 'squ', n: 'Белка', m: 'squ', sc: 3.2, w: '', hp: 80, v: 6.4, dmg: 10, rng: 1.6, proj: 'nut', d: 'Белки права не спрашивают', sk: { kind: 'shot', n: 'Орехи как у деда', cd: 6, n2: 7, spread: 0.7, dmg: 7, spd: 20, r: 0.3, rng: 15, proj: 'nut', kb: 1 } },
  { k: 'hare', n: 'Кроль', m: 'hare', sc: 2.4, w: '', hp: 85, v: 6.5, dmg: 10, rng: 1.6, proj: 'carrot', d: 'Смотрит так, будто знает', sk: { kind: 'buff', n: 'Взгляд в душу', cd: 11, dur: 4, spd: 1.6, dmg: 1.25, def: 0.9 } },
];
export const CHI = Object.fromEntries(CH.map((c, i) => [c.k, i]));
// вес: тяжёлого труднее сдвинуть, но он медленнее. v0 множитель скорости
for (const c of CH) { c.wt = +(0.72 + (c.hp - 80) / 100 * 0.62).toFixed(2); c.v0 = +(0.9 + (c.v - 3.9) / 2.6 * 0.18).toFixed(3); }
