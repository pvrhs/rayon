// Фоновый поток лепки (см. core/remote.js). Здесь только список файлов, чьи функции он умеет считать:
// каждый при загрузке сам объявляет их через leaf() и slow(). Задания принимает и отправляет remote.js.
import * as old from './polyfill.js'; // первым: остальным файлам нужны дописки для старых браузеров
import * as remote from './remote.js';
import * as figure from '../characters/figure.js';
import * as clothes from '../characters/clothes.js';
import * as hero from '../characters/hero.js';
import * as cars from '../vehicles/car-shapes.js';
import * as textures from '../render/textures.js';
import * as relief from '../world/far-relief.js';
import * as maps from '../world/city-maps.js';
