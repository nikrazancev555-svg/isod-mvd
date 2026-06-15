-- =====================================================
-- ИСОД МВД РОССИИ - АБСОЛЮТНО ПОЛНАЯ СХЕМА БАЗЫ ДАННЫХ
-- УМВД России по г. Провинция, Ленинградская область
-- Версия: 3.0.0 ULTIMATE
-- =====================================================

-- Расширения PostgreSQL
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gin";
CREATE EXTENSION IF NOT EXISTS "btree_gist";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "unaccent";
CREATE EXTENSION IF NOT EXISTS "citext";

-- =====================================================
-- 1. ГЕОГРАФИЧЕСКИЕ СПРАВОЧНИКИ
-- =====================================================

-- Федеральные округа
CREATE TABLE federal_districts (
    id SERIAL PRIMARY KEY,
    code VARCHAR(10) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    center VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO federal_districts (code, name, center) VALUES
('ЦФО', 'Центральный федеральный округ', 'Москва'),
('СЗФО', 'Северо-Западный федеральный округ', 'Санкт-Петербург'),
('ЮФО', 'Южный федеральный округ', 'Ростов-на-Дону'),
('СКФО', 'Северо-Кавказский федеральный округ', 'Пятигорск'),
('ПФО', 'Приволжский федеральный округ', 'Нижний Новгород'),
('УФО', 'Уральский федеральный округ', 'Екатеринбург'),
('СФО', 'Сибирский федеральный округ', 'Новосибирск'),
('ДФО', 'Дальневосточный федеральный округ', 'Владивосток'),
('КФО', 'Крымский федеральный округ', 'Симферополь');

-- Субъекты РФ
CREATE TABLE regions (
    id SERIAL PRIMARY KEY,
    code VARCHAR(10) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    federal_district_id INTEGER REFERENCES federal_districts(id),
    capital VARCHAR(100),
    area_km2 DECIMAL(12,2),
    population INTEGER,
    phone_code VARCHAR(5),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO regions (code, name, federal_district_id, capital, phone_code) VALUES
('47', 'Ленинградская область', 2, 'Санкт-Петербург', '813'),
('78', 'Санкт-Петербург', 2, 'Санкт-Петербург', '812'),
('50', 'Московская область', 1, 'Москва', '495'),
('77', 'Москва', 1, 'Москва', '495'),
('23', 'Краснодарский край', 3, 'Краснодар', '861'),
('01', 'Республика Адыгея', 3, 'Майкоп', '877'),
('02', 'Республика Башкортостан', 5, 'Уфа', '347'),
('16', 'Республика Татарстан', 5, 'Казань', '843'),
('66', 'Свердловская область', 6, 'Екатеринбург', '343'),
('54', 'Новосибирская область', 7, 'Новосибирск', '383'),
('25', 'Приморский край', 8, 'Владивосток', '423'),
('91', 'Республика Крым', 9, 'Симферополь', '365');

-- Районы/Города
CREATE TABLE cities (
    id SERIAL PRIMARY KEY,
    region_id INTEGER REFERENCES regions(id),
    code VARCHAR(10),
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) DEFAULT 'город',
    population INTEGER,
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    is_city BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO cities (region_id, name, type, latitude, longitude) VALUES
(1, 'Провинция', 'город', 59.9343, 30.3351),
(1, 'Гатчина', 'город', 59.5653, 30.1283),
(1, 'Выборг', 'город', 60.7107, 28.7496),
(1, 'Тихвин', 'город', 59.6432, 33.5421),
(1, 'Кириши', 'город', 59.4500, 32.0167),
(1, 'Всеволожск', 'город', 60.0143, 30.5456),
(1, 'Сосновый Бор', 'город', 59.9000, 29.1000),
(1, 'Кингисепп', 'город', 59.3748, 28.6033),
(1, 'Волхов', 'город', 59.9167, 32.3500),
(1, 'Луга', 'город', 58.7333, 29.8500),
(2, 'Санкт-Петербург', 'город', 59.9343, 30.3351),
(3, 'Москва', 'город', 55.7558, 37.6176);

-- Улицы
CREATE TABLE streets (
    id SERIAL PRIMARY KEY,
    city_id INTEGER REFERENCES cities(id),
    name VARCHAR(200) NOT NULL,
    type VARCHAR(20) DEFAULT 'улица',
    postal_code VARCHAR(10),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 2. ОРГАНИЗАЦИОННАЯ СТРУКТУРА МВД
-- =====================================================

-- Главные управления
CREATE TABLE main_departments (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(300) NOT NULL,
    short_name VARCHAR(100),
    full_name TEXT,
    chief_position VARCHAR(200),
    address TEXT,
    phone VARCHAR(50),
    email VARCHAR(100),
    website VARCHAR(200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO main_departments (code, name, short_name) VALUES
('ГУ МВД', 'Главное управление Министерства внутренних дел', 'ГУ МВД'),
('ГУУР', 'Главное управление уголовного розыска', 'ГУУР'),
('ГУЭБиПК', 'Главное управление экономической безопасности и противодействия коррупции', 'ГУЭБиПК'),
('ГУНК', 'Главное управление по контролю за оборотом наркотиков', 'ГУНК'),
('ГУГИБДД', 'Главное управление по обеспечению безопасности дорожного движения', 'ГУГИБДД'),
('ГУВО', 'Главное управление вневедомственной охраны', 'ГУВО'),
('ГУТ', 'Главное управление на транспорте', 'ГУТ'),
('ГУСБ', 'Главное управление собственной безопасности', 'ГУСБ'),
('ГУ МВД по СПб и ЛО', 'Главное управление МВД России по г. Санкт-Петербургу и Ленинградской области', 'ГУ МВД по СПб и ЛО');

-- Отделы полиции
CREATE TABLE departments (
    id SERIAL PRIMARY KEY,
    code VARCHAR(10) UNIQUE NOT NULL,
    name VARCHAR(300) NOT NULL,
    short_name VARCHAR(100),
    full_name TEXT,
    parent_id INTEGER REFERENCES departments(id),
    main_department_id INTEGER REFERENCES main_departments(id),
    city_id INTEGER REFERENCES cities(id),
    chief_position VARCHAR(200),
    chief_rank VARCHAR(100),
    address TEXT,
    phone VARCHAR(50),
    email VARCHAR(100),
    fax VARCHAR(50),
    working_hours TEXT,
    website VARCHAR(200),
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO departments (code, name, short_name, sort_order) VALUES
('001', 'Руководство УМВД России по г. Провинция', 'РУК', 1),
('002', 'Штаб УМВД России по г. Провинция', 'ШТАБ', 2),
('003', 'Отдел организации дознания', 'ООД', 3),
('004', 'Отдел организации следствия', 'ООС', 4),
('005', 'Отдел участковых уполномоченных полиции и подразделений по делам несовершеннолетних', 'ОУУПиПДН', 5),
('006', 'Отдельный батальон патрульно-постовой службы полиции', 'ОБ ППСП', 6),
('007', 'Отдел ГИБДД', 'ОГИБДД', 7),
('008', 'Отдел ГИБДД (ДПС)', 'ОГИБДД ДПС', 8),
('009', 'Отдел ГИБДД (РЭО)', 'ОГИБДД РЭО', 9),
('010', 'Дежурная часть УМВД', 'ДЧ', 10),
('011', 'Отдел уголовного розыска', 'ОУР', 11),
('012', 'Отдел экономической безопасности и противодействия коррупции', 'ОЭБиПК', 12),
('013', 'Отдел по контролю за оборотом наркотиков', 'ОНК', 13),
('014', 'Оперативно-поисковое бюро', 'ОПБ', 14),
('015', 'Центр противодействия экстремизму', 'ЦПЭ', 15),
('016', 'Отдел дознания', 'ОД', 16),
('017', 'Следственный отдел', 'СО', 17),
('018', 'Отдел по работе с личным составом', 'ОРЛС', 18),
('019', 'Тыловое обеспечение', 'ТО', 19),
('020', 'Информационный центр', 'ИЦ', 20),
('021', 'Отдел исполнения административного законодательства', 'ОИАЗ', 21),
('022', 'Отдел по вопросам миграции', 'ОВМ', 22),
('023', 'Отдел вневедомственной охраны', 'ОВО', 23),
('024', 'Экспертно-криминалистический центр', 'ЭКЦ', 24),
('025', 'Отдел специального назначения', 'ОСН', 25),
('026', 'Кинологический центр', 'КЦ', 26),
('027', 'Медицинский отдел', 'МЕД', 27),
('028', 'Финансовый отдел', 'ФИН', 28),
('029', 'Правовой отдел', 'ПРАВО', 29),
('030', 'Отдел информационной безопасности', 'ИБ', 30);

-- =====================================================
-- 3. КАТЕГОРИИ ЗВАНИЙ
-- =====================================================

CREATE TABLE rank_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    order_priority INTEGER DEFAULT 0
);

INSERT INTO rank_categories (name, description, order_priority) VALUES
('высший_начальствующий', 'Высший начальствующий состав', 1),
('старший_начальствующий', 'Старший начальствующий состав', 2),
('средний_начальствующий', 'Средний начальствующий состав', 3),
('младший_начальствующий', 'Младший начальствующий состав', 4),
('рядовой', 'Рядовой состав', 5);

-- =====================================================
-- 4. ЗВАНИЯ (ПОЛНЫЙ ПЕРЕЧЕНЬ)
-- =====================================================

CREATE TABLE ranks (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(50) CHECK (category IN ('полиции', 'юстиции', 'внутренней_службы', 'воинское')),
    rank_category_id INTEGER REFERENCES rank_categories(id),
    abbreviation VARCHAR(30),
    order_priority INTEGER DEFAULT 0,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ВСТАВКА ВСЕХ ЗВАНИЙ
INSERT INTO ranks (name, category, rank_category_id, abbreviation, order_priority) VALUES

-- ========== ПОЛИЦИЯ - ВЫСШИЙ НАЧАЛЬСТВУЮЩИЙ СОСТАВ ==========
('Генерал полиции Российской Федерации', 'полиции', 1, 'генерал полиции', 10),
('Генерал-полковник полиции', 'полиции', 1, 'генерал-полковник', 20),
('Генерал-лейтенант полиции', 'полиции', 1, 'генерал-лейтенант', 30),
('Генерал-майор полиции', 'полиции', 1, 'генерал-майор', 40),

-- ========== ПОЛИЦИЯ - СТАРШИЙ НАЧАЛЬСТВУЮЩИЙ СОСТАВ ==========
('Полковник полиции', 'полиции', 2, 'полковник', 50),
('Подполковник полиции', 'полиции', 2, 'подполковник', 60),
('Майор полиции', 'полиции', 2, 'майор', 70),

-- ========== ПОЛИЦИЯ - СРЕДНИЙ НАЧАЛЬСТВУЮЩИЙ СОСТАВ ==========
('Капитан полиции', 'полиции', 3, 'капитан', 80),
('Старший лейтенант полиции', 'полиции', 3, 'ст. лейтенант', 90),
('Лейтенант полиции', 'полиции', 3, 'лейтенант', 100),
('Младший лейтенант полиции', 'полиции', 3, 'мл. лейтенант', 110),

-- ========== ПОЛИЦИЯ - МЛАДШИЙ НАЧАЛЬСТВУЮЩИЙ СОСТАВ ==========
('Старший прапорщик полиции', 'полиции', 4, 'ст. прапорщик', 120),
('Прапорщик полиции', 'полиции', 4, 'прапорщик', 130),

-- ========== ПОЛИЦИЯ - РЯДОВОЙ СОСТАВ ==========
('Старшина полиции', 'полиции', 5, 'старшина', 140),
('Старший сержант полиции', 'полиции', 5, 'ст. сержант', 150),
('Сержант полиции', 'полиции', 5, 'сержант', 160),
('Младший сержант полиции', 'полиции', 5, 'мл. сержант', 170),
('Рядовой полиции', 'полиции', 5, 'рядовой', 180),
('Курсант полиции', 'полиции', 5, 'курсант', 190),

-- ========== ЮСТИЦИЯ - ПОЛНЫЙ ПЕРЕЧЕНЬ ==========
('Генерал-полковник юстиции', 'юстиции', 1, 'генерал-полковник юстиции', 200),
('Генерал-лейтенант юстиции', 'юстиции', 1, 'генерал-лейтенант юстиции', 210),
('Генерал-майор юстиции', 'юстиции', 1, 'генерал-майор юстиции', 220),
('Полковник юстиции', 'юстиции', 2, 'полковник юстиции', 230),
('Подполковник юстиции', 'юстиции', 2, 'подполковник юстиции', 240),
('Майор юстиции', 'юстиции', 2, 'майор юстиции', 250),
('Капитан юстиции', 'юстиции', 3, 'капитан юстиции', 260),
('Старший лейтенант юстиции', 'юстиции', 3, 'ст. лейтенант юстиции', 270),
('Лейтенант юстиции', 'юстиции', 3, 'лейтенант юстиции', 280),
('Младший лейтенант юстиции', 'юстиции', 3, 'мл. лейтенант юстиции', 290),
('Прапорщик юстиции', 'юстиции', 4, 'прапорщик юстиции', 300),
('Старшина юстиции', 'юстиции', 5, 'старшина юстиции', 310),
('Сержант юстиции', 'юстиции', 5, 'сержант юстиции', 320),

-- ========== ВНУТРЕННЯЯ СЛУЖБА - ПОЛНЫЙ ПЕРЕЧЕНЬ ==========
('Генерал-полковник внутренней службы', 'внутренней_службы', 1, 'генерал-полковник в/с', 400),
('Генерал-лейтенант внутренней службы', 'внутренней_службы', 1, 'генерал-лейтенант в/с', 410),
('Генерал-майор внутренней службы', 'внутренней_службы', 1, 'генерал-майор в/с', 420),
('Полковник внутренней службы', 'внутренней_службы', 2, 'полковник в/с', 430),
('Подполковник внутренней службы', 'внутренней_службы', 2, 'подполковник в/с', 440),
('Майор внутренней службы', 'внутренней_службы', 2, 'майор в/с', 450),
('Капитан внутренней службы', 'внутренней_службы', 3, 'капитан в/с', 460),
('Старший лейтенант внутренней службы', 'внутренней_службы', 3, 'ст. лейтенант в/с', 470),
('Лейтенант внутренней службы', 'внутренней_службы', 3, 'лейтенант в/с', 480),
('Младший лейтенант внутренней службы', 'внутренней_службы', 3, 'мл. лейтенант в/с', 490),
('Прапорщик внутренней службы', 'внутренней_службы', 4, 'прапорщик в/с', 500),
('Старшина внутренней службы', 'внутренней_службы', 5, 'старшина в/с', 510),
('Старший сержант внутренней службы', 'внутренней_службы', 5, 'ст. сержант в/с', 520),
('Сержант внутренней службы', 'внутренней_службы', 5, 'сержант в/с', 530),
('Младший сержант внутренней службы', 'внутренней_службы', 5, 'мл. сержант в/с', 540),
('Рядовой внутренней службы', 'внутренней_службы', 5, 'рядовой в/с', 550),

-- ========== ВОИНСКИЕ ЗВАНИЯ ==========
('Генерал армии', 'воинское', 1, 'генерал армии', 600),
('Генерал-полковник', 'воинское', 1, 'генерал-полковник', 610),
('Генерал-лейтенант', 'воинское', 1, 'генерал-лейтенант', 620),
('Генерал-майор', 'воинское', 1, 'генерал-майор', 630),
('Полковник', 'воинское', 2, 'полковник', 640),
('Подполковник', 'воинское', 2, 'подполковник', 650),
('Майор', 'воинское', 2, 'майор', 660),
('Капитан', 'воинское', 3, 'капитан', 670),
('Старший лейтенант', 'воинское', 3, 'ст. лейтенант', 680),
('Лейтенант', 'воинское', 3, 'лейтенант', 690),
('Младший лейтенант', 'воинское', 3, 'мл. лейтенант', 700),
('Прапорщик', 'воинское', 4, 'прапорщик', 710),
('Старший прапорщик', 'воинское', 4, 'ст. прапорщик', 720),
('Старшина', 'воинское', 5, 'старшина', 730),
('Старший сержант', 'воинское', 5, 'ст. сержант', 740),
('Сержант', 'воинское', 5, 'сержант', 750),
('Младший сержант', 'воинское', 5, 'мл. сержант', 760),
('Ефрейтор', 'воинское', 5, 'ефрейтор', 770),
('Рядовой', 'воинское', 5, 'рядовой', 780);

-- =====================================================
-- 5. КАТЕГОРИИ ДОЛЖНОСТЕЙ
-- =====================================================

CREATE TABLE position_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    order_priority INTEGER DEFAULT 0
);

INSERT INTO position_categories (name, description, order_priority) VALUES
('руководство', 'Руководящий состав', 1),
('оперативный', 'Оперативный состав', 2),
('следственный', 'Следственный состав', 3),
('административный', 'Административный состав', 4),
('технический', 'Технический состав', 5),
('обслуживающий', 'Обслуживающий персонал', 6);

-- =====================================================
-- 6. ДОЛЖНОСТИ (ПОЛНЫЙ ПЕРЕЧЕНЬ)
-- =====================================================

CREATE TABLE positions (
    id SERIAL PRIMARY KEY,
    name VARCHAR(300) UNIQUE NOT NULL,
    department_id INTEGER REFERENCES departments(id),
    category_id INTEGER REFERENCES position_categories(id),
    min_rank_id INTEGER REFERENCES ranks(id),
    max_rank_id INTEGER REFERENCES ranks(id),
    is_chief BOOLEAN DEFAULT false,
    is_operative BOOLEAN DEFAULT false,
    salary_min INTEGER,
    salary_max INTEGER,
    responsibilities TEXT,
    requirements TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ВСТАВКА ВСЕХ ДОЛЖНОСТЕЙ
INSERT INTO positions (name, department_id, category_id, is_chief, is_operative, salary_min, salary_max) VALUES

-- ========== РУКОВОДСТВО УМВД ==========
('Начальник УМВД России по г. Провинция', 1, 1, true, false, 150000, 250000),
('Первый заместитель начальника УМВД - начальник полиции', 1, 1, true, false, 140000, 220000),
('Заместитель начальника УМВД - начальник следственного управления', 1, 1, true, false, 140000, 220000),
('Заместитель начальника УМВД по тыловому обеспечению', 1, 1, true, false, 130000, 200000),
('Заместитель начальника УМВД по работе с личным составом', 1, 1, true, false, 130000, 200000),
('Заместитель начальника УМВД - начальник полиции общественной безопасности', 1, 1, true, false, 140000, 220000),
('Помощник начальника УМВД (по правовой работе)', 1, 4, false, false, 90000, 140000),
('Помощник начальника УМВД (по взаимодействию со СМИ)', 1, 4, false, false, 85000, 130000),
('Помощник начальника УМВД (по режиму и защите гостайны)', 1, 4, false, false, 90000, 140000),

-- ========== ШТАБ ==========
('Начальник штаба УМВД', 2, 1, true, false, 120000, 180000),
('Заместитель начальника штаба', 2, 1, true, false, 100000, 150000),
('Начальник отделения организации службы', 2, 4, false, false, 85000, 120000),
('Начальник отделения информации и общественных связей', 2, 4, false, false, 85000, 120000),
('Старший инспектор штаба', 2, 4, false, false, 70000, 95000),
('Инспектор штаба', 2, 4, false, false, 60000, 80000),

-- ========== ОУУПиПДН ==========
('Начальник отдела участковых уполномоченных полиции и ПДН', 5, 1, true, false, 100000, 140000),
('Старший участковый уполномоченный полиции', 5, 2, false, true, 65000, 90000),
('Участковый уполномоченный полиции', 5, 2, false, true, 55000, 75000),
('Инспектор по делам несовершеннолетних', 5, 2, false, false, 50000, 70000),

-- ========== ППСП ==========
('Командир отдельного батальона ППСП', 6, 1, true, false, 95000, 130000),
('Командир роты ППСП', 6, 1, false, false, 75000, 95000),
('Старший патрульный ППСП', 6, 2, false, true, 50000, 70000),
('Патрульный ППСП', 6, 2, false, true, 45000, 60000),

-- ========== ДЕЖУРНАЯ ЧАСТЬ ==========
('Начальник дежурной части', 10, 1, true, false, 85000, 120000),
('Дежурный по УМВД', 10, 2, false, false, 65000, 85000),
('Старший оперативный дежурный', 10, 2, false, false, 70000, 90000),
('Оперативный дежурный', 10, 2, false, false, 60000, 80000),
('Диспетчер', 10, 4, false, false, 40000, 55000),

-- ========== ОУР (УГОЛОВНЫЙ РОЗЫСК) ==========
('Начальник отдела уголовного розыска', 11, 1, true, true, 110000, 150000),
('Старший оперуполномоченный по особо важным делам', 11, 2, false, true, 80000, 110000),
('Старший оперуполномоченный', 11, 2, false, true, 70000, 95000),
('Оперуполномоченный уголовного розыска', 11, 2, false, true, 60000, 85000),
('Аналитик ОУР', 11, 4, false, false, 65000, 90000),

-- ========== ОЭБиПК ==========
('Начальник отдела экономической безопасности и ПК', 12, 1, true, true, 100000, 140000),
('Старший оперуполномоченный ОЭБиПК', 12, 2, false, true, 75000, 95000),
('Оперуполномоченный ОЭБиПК', 12, 2, false, true, 60000, 80000),

-- ========== ОНК ==========
('Начальник отдела по контролю за оборотом наркотиков', 13, 1, true, true, 95000, 130000),
('Старший оперуполномоченный ОНК', 13, 2, false, true, 70000, 95000),
('Оперуполномоченный ОНК', 13, 2, false, true, 60000, 80000),

-- ========== СЛЕДСТВЕННЫЙ ОТДЕЛ ==========
('Начальник следственного отдела', 17, 1, true, false, 105000, 145000),
('Следователь по особо важным делам', 17, 3, false, false, 80000, 110000),
('Старший следователь', 17, 3, false, false, 70000, 95000),
('Следователь', 17, 3, false, false, 60000, 85000),

-- ========== ОТДЕЛ ДОЗНАНИЯ ==========
('Начальник отдела дознания', 16, 1, true, false, 85000, 115000),
('Старший дознаватель', 16, 3, false, false, 60000, 85000),
('Дознаватель', 16, 3, false, false, 50000, 70000),

-- ========== ОРЛС ==========
('Начальник отдела по работе с личным составом', 18, 1, true, false, 85000, 120000),
('Старший инспектор ОРЛС', 18, 4, false, false, 55000, 75000),
('Инспектор ОРЛС', 18, 4, false, false, 45000, 60000),
('Психолог ОРЛС', 18, 4, false, false, 55000, 75000),

-- ========== ИНФОРМАЦИОННЫЙ ЦЕНТР ==========
('Начальник информационного центра', 20, 1, true, false, 85000, 120000),
('Старший инспектор ИЦ', 20, 4, false, false, 60000, 80000),
('Инспектор ИЦ', 20, 4, false, false, 50000, 70000),
('Системный администратор', 20, 5, false, false, 60000, 85000),
('Программист ИЦ', 20, 5, false, false, 60000, 85000),

-- ========== ГИБДД ==========
('Начальник ОГИБДД УМВД', 7, 1, true, false, 100000, 140000),
('Старший инспектор ДПС', 8, 2, false, true, 55000, 75000),
('Инспектор ДПС', 8, 2, false, true, 50000, 70000),
('Инспектор по розыску ГИБДД', 7, 2, false, true, 55000, 75000),

-- ========== ЭКСПЕРТНО-КРИМИНАЛИСТИЧЕСКИЙ ЦЕНТР ==========
('Начальник ЭКЦ УМВД', 24, 1, true, false, 90000, 130000),
('Старший эксперт-криминалист', 24, 5, false, false, 70000, 95000),
('Эксперт-криминалист', 24, 5, false, false, 60000, 85000),
('Эксперт-дактилоскопист', 24, 5, false, false, 60000, 85000),

-- ========== ОВО ==========
('Начальник отдела вневедомственной охраны', 23, 1, true, false, 90000, 130000),
('Командир группы задержания', 23, 2, false, true, 55000, 75000),
('Полицейский ОВО', 23, 2, false, true, 40000, 55000),

-- ========== СПЕЦНАЗ ==========
('Командир отряда специального назначения', 25, 1, true, true, 100000, 140000),
('Боец ОСН', 25, 2, false, true, 55000, 75000),

-- ========== АДМИНИСТРАТИВНЫЙ ПЕРСОНАЛ ==========
('Главный бухгалтер УМВД', 28, 4, false, false, 80000, 120000),
('Бухгалтер', 28, 4, false, false, 50000, 70000),
('Юрисконсульт УМВД', 29, 4, false, false, 60000, 85000),
('Делопроизводитель', 4, 4, false, false, 35000, 50000),
('Водитель служебного автомобиля', 4, 6, false, false, 35000, 45000);

-- =====================================================
-- 7. ПОЛЬЗОВАТЕЛИ СИСТЕМЫ
-- =====================================================

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    login VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    email VARCHAR(100) UNIQUE,
    phone VARCHAR(20),
    full_name VARCHAR(255) NOT NULL,
    rank_id INTEGER REFERENCES ranks(id),
    position_id INTEGER REFERENCES positions(id),
    department_id INTEGER REFERENCES departments(id),
    role VARCHAR(50) NOT NULL CHECK (role IN ('Начальник УМВД', 'Начальник отдела', 'Сотрудник', 'Дежурный')),
    avatar_url TEXT,
    last_login TIMESTAMP,
    last_ip INET,
    is_active BOOLEAN DEFAULT true,
    is_locked BOOLEAN DEFAULT false,
    login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMP,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP
);

CREATE INDEX idx_users_login ON users(login);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_department ON users(department_id);
CREATE INDEX idx_users_active ON users(is_active);

-- Refresh токены
CREATE TABLE refresh_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(500) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_expires ON refresh_tokens(expires_at);

-- Сессии
CREATE TABLE sessions (
    sid VARCHAR(255) PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMP NOT NULL
);

CREATE INDEX IDX_sessions_expire ON sessions(expire);

-- =====================================================
-- 8. ИБД-Ф (ГРАЖДАНЕ) - ПОЛНАЯ БАЗА
-- =====================================================

CREATE TABLE citizens (
    id SERIAL PRIMARY KEY,
    nickname VARCHAR(100) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    birth_date DATE NOT NULL,
    birth_place VARCHAR(255),
    passport_series VARCHAR(4),
    passport_number VARCHAR(6),
    passport_number_full VARCHAR(12) GENERATED ALWAYS AS (COALESCE(passport_series, '') || ' ' || COALESCE(passport_number, '')) STORED,
    passport_issued_by VARCHAR(255),
    passport_issued_date DATE,
    inn VARCHAR(12) UNIQUE,
    snils VARCHAR(14) UNIQUE,
    address_registration TEXT,
    address_actual TEXT,
    phone VARCHAR(20),
    phone2 VARCHAR(20),
    email VARCHAR(100),
    photo_url TEXT,
    photo_face_url TEXT,
    is_military BOOLEAN DEFAULT false,
    military_rank VARCHAR(100),
    has_weapon_license BOOLEAN DEFAULT false,
    weapon_license_number VARCHAR(50),
    has_driver_license BOOLEAN DEFAULT false,
    driver_license_number VARCHAR(50),
    driver_license_categories VARCHAR(10),
    is_convicted BOOLEAN DEFAULT false,
    conviction_article TEXT,
    conviction_date DATE,
    conviction_sentence TEXT,
    is_witness_protection BOOLEAN DEFAULT false,
    protection_program_id VARCHAR(50),
    is_dead BOOLEAN DEFAULT false,
    death_date DATE,
    death_certificate VARCHAR(50),
    death_cause TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP
);

-- Индексы для citizens
CREATE INDEX idx_citizens_nickname ON citizens(nickname);
CREATE INDEX idx_citizens_full_name ON citizens(full_name);
CREATE INDEX idx_citizens_passport ON citizens(passport_number_full);
CREATE INDEX idx_citizens_inn ON citizens(inn);
CREATE INDEX idx_citizens_snils ON citizens(snils);
CREATE INDEX idx_citizens_phone ON citizens(phone);
CREATE INDEX idx_citizens_birth ON citizens(birth_date);
CREATE INDEX idx_citizens_deleted ON citizens(deleted_at);
CREATE INDEX idx_citizens_search ON citizens USING GIN (to_tsvector('russian', full_name || ' ' || COALESCE(nickname, '') || ' ' || COALESCE(passport_number_full, '')));

-- Дактилоскопия
CREATE TABLE citizen_fingerprints (
    id SERIAL PRIMARY KEY,
    citizen_id INTEGER REFERENCES citizens(id) ON DELETE CASCADE,
    fingerprint_data TEXT,
    fingerprint_hash VARCHAR(100) UNIQUE,
    finger_position VARCHAR(20),
    quality INTEGER CHECK (quality BETWEEN 1 AND 100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER REFERENCES users(id)
);

CREATE INDEX idx_fingerprints_citizen ON citizen_fingerprints(citizen_id);
CREATE INDEX idx_fingerprints_hash ON citizen_fingerprints(fingerprint_hash);

-- Фотографии для распознавания лиц
CREATE TABLE citizen_photos (
    id SERIAL PRIMARY KEY,
    citizen_id INTEGER REFERENCES citizens(id) ON DELETE CASCADE,
    photo_url TEXT NOT NULL,
    photo_hash VARCHAR(100),
    face_descriptors JSONB,
    angle VARCHAR(20),
    quality INTEGER CHECK (quality BETWEEN 1 AND 100),
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ДНК профили
CREATE TABLE citizen_dna (
    id SERIAL PRIMARY KEY,
    citizen_id INTEGER REFERENCES citizens(id) ON DELETE CASCADE,
    dna_profile TEXT,
    dna_hash VARCHAR(100) UNIQUE,
    sample_type VARCHAR(50),
    collected_at TIMESTAMP,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 9. ТРАНСПОРТНЫЕ СРЕДСТВА (ГИБДД-М)
-- =====================================================

CREATE TABLE vehicle_brands (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    country VARCHAR(100),
    logo_url TEXT
);

INSERT INTO vehicle_brands (name, country) VALUES
('Toyota', 'Япония'),
('Hyundai', 'Корея'),
('Kia', 'Корея'),
('Nissan', 'Япония'),
('Volkswagen', 'Германия'),
('Renault', 'Франция'),
('Lada', 'Россия'),
('BMW', 'Германия'),
('Mercedes-Benz', 'Германия'),
('Audi', 'Германия'),
('Ford', 'США'),
('Chevrolet', 'США'),
('Honda', 'Япония'),
('Mitsubishi', 'Япония'),
('Subaru', 'Япония'),
('Mazda', 'Япония'),
('Skoda', 'Чехия'),
('Volvo', 'Швеция'),
('Lexus', 'Япония'),
('Infiniti', 'Япония');

CREATE TABLE vehicles (
    id SERIAL PRIMARY KEY,
    plate_number VARCHAR(20) UNIQUE NOT NULL,
    brand_id INTEGER REFERENCES vehicle_brands(id),
    brand VARCHAR(100) NOT NULL,
    model VARCHAR(100) NOT NULL,
    color VARCHAR(50) NOT NULL,
    year INTEGER,
    vin VARCHAR(17) UNIQUE,
    engine_number VARCHAR(50),
    body_number VARCHAR(50),
    chassis_number VARCHAR(50),
    category VARCHAR(5) CHECK (category IN ('A', 'B', 'C', 'D', 'E', 'M')),
    owner_id INTEGER REFERENCES citizens(id),
    owner_type VARCHAR(20) DEFAULT 'physical',
    pts_number VARCHAR(50),
    sts_number VARCHAR(50),
    insurance_company VARCHAR(100),
    insurance_number VARCHAR(50),
    insurance_expiry DATE,
    is_stolen BOOLEAN DEFAULT false,
    stolen_reported_at TIMESTAMP,
    stolen_description TEXT,
    stolen_reported_by INTEGER REFERENCES users(id),
    is_wanted BOOLEAN DEFAULT false,
    wanted_description TEXT,
    is_utilized BOOLEAN DEFAULT false,
    utilized_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_vehicles_plate ON vehicles(plate_number);
CREATE INDEX idx_vehicles_vin ON vehicles(vin);
CREATE INDEX idx_vehicles_owner ON vehicles(owner_id);
CREATE INDEX idx_vehicles_stolen ON vehicles(is_stolen);
CREATE INDEX idx_vehicles_wanted ON vehicles(is_wanted);

-- История владения ТС
CREATE TABLE vehicle_ownership_history (
    id SERIAL PRIMARY KEY,
    vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE CASCADE,
    owner_id INTEGER REFERENCES citizens(id),
    start_date DATE NOT NULL,
    end_date DATE,
    document_number VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 10. ОРУЖИЕ (СЦУО)
-- =====================================================

CREATE TABLE weapon_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(50) CHECK (category IN ('огнестрельное', 'газовое', 'холодное', 'травматическое', 'пневматическое', 'сигнальное'))
);

INSERT INTO weapon_types (name, category) VALUES
('Пистолет', 'огнестрельное'),
('Револьвер', 'огнестрельное'),
('Автомат', 'огнестрельное'),
('Винтовка', 'огнестрельное'),
('Карабин', 'огнестрельное'),
('Ружье', 'огнестрельное'),
('Пулемет', 'огнестрельное'),
('Газовый пистолет', 'газовое'),
('Газовый баллончик', 'газовое'),
('Травматический пистолет', 'травматическое'),
('Электрошокер', 'травматическое'),
('Нож', 'холодное'),
('Кастет', 'холодное'),
('Пневматическая винтовка', 'пневматическое'),
('Пневматический пистолет', 'пневматическое'),
('Сигнальный пистолет', 'сигнальное'),
('Сигнальная ракетница', 'сигнальное');

CREATE TABLE weapons (
    id SERIAL PRIMARY KEY,
    serial_number VARCHAR(50) UNIQUE NOT NULL,
    weapon_type_id INTEGER REFERENCES weapon_types(id),
    weapon_type VARCHAR(100) NOT NULL,
    category VARCHAR(50) CHECK (category IN ('огнестрельное', 'газовое', 'холодное', 'травматическое', 'пневматическое', 'сигнальное')),
    model VARCHAR(100) NOT NULL,
    caliber VARCHAR(20),
    manufacturer VARCHAR(100),
    manufacture_year INTEGER,
    owner_id INTEGER REFERENCES citizens(id),
    license_number VARCHAR(50) UNIQUE,
    license_issued_by VARCHAR(255),
    license_issued_date DATE,
    license_expiry_date DATE,
    storage_address TEXT,
    is_lost BOOLEAN DEFAULT false,
    is_stolen BOOLEAN DEFAULT false,
    is_confiscated BOOLEAN DEFAULT false,
    lost_reported_at TIMESTAMP,
    lost_description TEXT,
    confiscated_at TIMESTAMP,
    confiscated_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_weapons_serial ON weapons(serial_number);
CREATE INDEX idx_weapons_owner ON weapons(owner_id);
CREATE INDEX idx_weapons_license ON weapons(license_number);
CREATE INDEX idx_weapons_stolen ON weapons(is_stolen);

-- =====================================================
-- 11. СЛЕДОПЫТ-М (РОЗЫСК)
-- =====================================================

CREATE SEQUENCE wanted_seq START 1;

CREATE TABLE wanted_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT
);

INSERT INTO wanted_categories (name, description) VALUES
('федеральный', 'Федеральный розыск (вся территория РФ)'),
('межрегиональный', 'Межрегиональный розыск (несколько регионов)'),
('местный', 'Местный розыск (в пределах региона)'),
('международный', 'Международный розыск (Интерпол)');

CREATE TABLE wanted_priorities (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT
);

INSERT INTO wanted_priorities (name, description) VALUES
('особой важности', 'Особой важности (немедленное задержание)'),
('высший', 'Высший приоритет'),
('средний', 'Средний приоритет'),
('низкий', 'Низкий приоритет');

CREATE TABLE wanted_persons (
    id SERIAL PRIMARY KEY,
    wanted_number VARCHAR(50) UNIQUE DEFAULT ('Р-' || to_char(NOW(), 'YYYYMMDD') || '-' || nextval('wanted_seq')),
    citizen_id INTEGER REFERENCES citizens(id) ON DELETE SET NULL,
    full_name VARCHAR(255) NOT NULL,
    birth_date DATE,
    birth_place VARCHAR(255),
    last_known_address TEXT,
    crime_article VARCHAR(50) NOT NULL,
    crime_description TEXT,
    category_id INTEGER REFERENCES wanted_categories(id),
    category VARCHAR(20) DEFAULT 'местный',
    priority_id INTEGER REFERENCES wanted_priorities(id),
    priority VARCHAR(20) DEFAULT 'средний',
    reason TEXT NOT NULL,
    special_signs TEXT,
    special_marks TEXT,
    clothing_description TEXT,
    weapon_used TEXT,
    vehicle_description TEXT,
    accomplices TEXT,
    is_armed BOOLEAN DEFAULT false,
    is_dangerous BOOLEAN DEFAULT false,
    reward_amount DECIMAL(15,2),
    photo_url TEXT,
    video_url TEXT,
    status VARCHAR(20) DEFAULT 'активен' CHECK (status IN ('активен', 'задержан', 'найден', 'прекращен', 'передан', 'ликвидирован')),
    resolution TEXT,
    result_text TEXT,
    closed_at TIMESTAMP,
    closed_by INTEGER REFERENCES users(id),
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_wanted_status ON wanted_persons(status);
CREATE INDEX idx_wanted_category ON wanted_persons(category);
CREATE INDEX idx_wanted_priority ON wanted_persons(priority);
CREATE INDEX idx_wanted_full_name ON wanted_persons(full_name);
CREATE INDEX idx_wanted_citizen ON wanted_persons(citizen_id);

-- Ориентировки
CREATE TABLE wanted_bulletins (
    id SERIAL PRIMARY KEY,
    wanted_id INTEGER REFERENCES wanted_persons(id) ON DELETE CASCADE,
    bulletin_number VARCHAR(50) UNIQUE,
    title VARCHAR(500),
    content TEXT,
    issued_to_departments TEXT[],
    issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    file_url TEXT,
    created_by INTEGER REFERENCES users(id)
);

-- =====================================================
-- 12. КУСП (КНИГА УЧЕТА СООБЩЕНИЙ)
-- =====================================================

CREATE SEQUENCE kusp_seq START 1;

CREATE TABLE incident_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(50),
    is_criminal BOOLEAN DEFAULT true,
    response_time_minutes INTEGER
);

INSERT INTO incident_types (name, category, is_criminal, response_time_minutes) VALUES
('Кража', 'Имущественные', true, 30),
('Грабеж', 'Имущественные', true, 20),
('Разбой', 'Имущественные', true, 15),
('Убийство', 'Особо тяжкие', true, 10),
('ДТП', 'Дорожные', false, 20),
('Драка', 'Общественный порядок', true, 15),
('Побои', 'Против личности', true, 20),
('Мошенничество', 'Экономические', true, 30),
('Наркотики', 'Наркопреступления', true, 25),
('Хулиганство', 'Общественный порядок', true, 15),
('Угон авто', 'Имущественные', true, 15),
('Поджог', 'Умышленные', true, 20),
('Вымогательство', 'Экономические', true, 30),
('Похищение человека', 'Особо тяжкие', true, 10),
('Теракт', 'Особо тяжкие', true, 5),
('Без вести пропавший', 'Розыск', true, 30),
('Найден труп', 'Особо тяжкие', true, 15),
('Семейный скандал', 'Бытовые', false, 30),
('Шумные соседи', 'Административные', false, 60),
('Бродячие собаки', 'Административные', false, 90),
('Затопление', 'Коммунальные', false, 60),
('Пожар', 'ЧС', false, 10);

CREATE TABLE incidents (
    id SERIAL PRIMARY KEY,
    kusp_number VARCHAR(50) UNIQUE DEFAULT ('КУСП-' || to_char(NOW(), 'YYYYMMDD') || '-' || nextval('kusp_seq')),
    incident_type_id INTEGER REFERENCES incident_types(id),
    incident_type VARCHAR(100) NOT NULL,
    incident_subtype VARCHAR(100),
    address TEXT NOT NULL,
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    description TEXT NOT NULL,
    caller_name VARCHAR(255),
    caller_phone VARCHAR(20),
    caller_address TEXT,
    priority VARCHAR(10) CHECK (priority IN ('Высший', 'Средний', 'Низкий')),
    status VARCHAR(20) DEFAULT 'Зарегистрировано' CHECK (status IN ('Зарегистрировано', 'В работе', 'На контроле', 'Закрыто', 'Отложено', 'Передано')),
    response_time TIMESTAMP,
    arrival_time TIMESTAMP,
    closure_time TIMESTAMP,
    evidence TEXT,
    victims TEXT,
    suspects TEXT,
    witnesses TEXT,
    damage_amount DECIMAL(15,2),
    resolution TEXT,
    assigned_to INTEGER REFERENCES users(id),
    assigned_at TIMESTAMP,
    created_by INTEGER REFERENCES users(id),
    closed_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    closed_at TIMESTAMP,
    last_update TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_deleted BOOLEAN DEFAULT false
);

CREATE INDEX idx_incidents_kusp ON incidents(kusp_number);
CREATE INDEX idx_incidents_status ON incidents(status);
CREATE INDEX idx_incidents_priority ON incidents(priority);
CREATE INDEX idx_incidents_assigned ON incidents(assigned_to);
CREATE INDEX idx_incidents_created ON incidents(created_at);
CREATE INDEX idx_incidents_location ON incidents(latitude, longitude) WHERE latitude IS NOT NULL;
CREATE INDEX idx_incidents_search ON incidents USING GIN (to_tsvector('russian', description || ' ' || COALESCE(address, '')));

-- История КУСП
CREATE TABLE incident_history (
    id SERIAL PRIMARY KEY,
    incident_id INTEGER REFERENCES incidents(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id),
    action VARCHAR(100),
    old_status VARCHAR(20),
    new_status VARCHAR(20),
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_incident_history_incident ON incident_history(incident_id);
CREATE INDEX idx_incident_history_created ON incident_history(created_at);

-- Файлы КУСП
CREATE TABLE incident_files (
    id SERIAL PRIMARY KEY,
    incident_id INTEGER REFERENCES incidents(id) ON DELETE CASCADE,
    filename VARCHAR(255),
    original_name VARCHAR(255),
    file_path TEXT,
    file_size INTEGER,
    mime_type VARCHAR(100),
    description TEXT,
    uploaded_by INTEGER REFERENCES users(id),
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 13. ДЕЖУРНАЯ СМЕНА
-- =====================================================

CREATE TABLE duty_shifts (
    id SERIAL PRIMARY KEY,
    shift_number VARCHAR(50) UNIQUE,
    server_id VARCHAR(100) NOT NULL,
    user_id INTEGER REFERENCES users(id),
    shift_type VARCHAR(20) CHECK (shift_type IN ('дневная', 'ночная', 'суточная')),
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    total_incidents_handled INTEGER DEFAULT 0,
    total_calls INTEGER DEFAULT 0,
    notes TEXT
);

CREATE INDEX idx_duty_shifts_active ON duty_shifts(is_active);
CREATE INDEX idx_duty_shifts_user ON duty_shifts(user_id);

-- Журнал дежурной части
CREATE TABLE duty_log (
    id SERIAL PRIMARY KEY,
    shift_id INTEGER REFERENCES duty_shifts(id),
    action_type VARCHAR(50),
    description TEXT,
    user_id INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 14. СЭД (ДОКУМЕНТЫ)
-- =====================================================

CREATE SEQUENCE doc_seq START 1;

CREATE TABLE document_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    template TEXT
);

INSERT INTO document_types (name) VALUES
('Приказ'), ('Распоряжение'), ('Постановление'), ('Указание'), 
('Рапорт'), ('Докладная'), ('Объяснительная'), ('Ходатайство'),
('Представление'), ('Акт'), ('Протокол'), ('Заключение');

CREATE TABLE documents (
    id SERIAL PRIMARY KEY,
    doc_number VARCHAR(50) UNIQUE DEFAULT ('ДОК-' || to_char(NOW(), 'YYYYMMDD') || '-' || nextval('doc_seq')),
    doc_type_id INTEGER REFERENCES document_types(id),
    doc_type VARCHAR(50),
    title VARCHAR(500) NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'Черновик' CHECK (status IN ('Черновик', 'На подписи', 'Подписан', 'Зарегистрирован', 'Архив', 'Аннулирован')),
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    signed_by INTEGER REFERENCES users(id),
    signed_at TIMESTAMP,
    signed_with_electronic_signature BOOLEAN DEFAULT false,
    signature_hash VARCHAR(255),
    registered_by INTEGER REFERENCES users(id),
    registered_at TIMESTAMP,
    document_file TEXT,
    is_confidential BOOLEAN DEFAULT false,
    access_level INTEGER DEFAULT 1
);

-- Резолюции
CREATE TABLE document_resolutions (
    id SERIAL PRIMARY KEY,
    document_id INTEGER REFERENCES documents(id) ON DELETE CASCADE,
    from_user_id INTEGER REFERENCES users(id),
    to_user_id INTEGER REFERENCES users(id),
    resolution_text TEXT,
    deadline TIMESTAMP,
    is_completed BOOLEAN DEFAULT false,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 15. МОСТ (ОТЧЁТЫ)
-- =====================================================

CREATE SEQUENCE rpt_seq START 1;

CREATE TABLE report_templates (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    template_content TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reports (
    id SERIAL PRIMARY KEY,
    report_number VARCHAR(50) UNIQUE DEFAULT ('RPT-' || to_char(NOW(), 'YYYYMMDD') || '-' || nextval('rpt_seq')),
    report_type VARCHAR(100) NOT NULL,
    period_start DATE,
    period_end DATE,
    content TEXT NOT NULL,
    recipient_id INTEGER REFERENCES users(id),
    sender_id INTEGER REFERENCES users(id),
    status VARCHAR(20) DEFAULT 'Новый' CHECK (status IN ('Новый', 'Прочитан', 'В работе', 'Архив', 'Отклонен')),
    read_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE report_files (
    id SERIAL PRIMARY KEY,
    report_id INTEGER REFERENCES reports(id) ON DELETE CASCADE,
    filename VARCHAR(255),
    original_name VARCHAR(255),
    file_path TEXT,
    file_size INTEGER,
    mime_type VARCHAR(100),
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 16. СПГУ (ЗАЯВЛЕНИЯ ГРАЖДАН)
-- =====================================================

CREATE SEQUENCE app_seq START 1;

CREATE TABLE application_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    processing_days INTEGER DEFAULT 30
);

INSERT INTO application_types (name, processing_days) VALUES
('Заявление о преступлении', 30),
('Заявление о пропаже', 10),
('Жалоба на действия сотрудников', 30),
('Предложение', 30),
('Запрос информации', 30),
('Обращение о помощи', 30);

CREATE TABLE citizen_applications (
    id SERIAL PRIMARY KEY,
    application_number VARCHAR(50) UNIQUE DEFAULT ('ЗАЯВ-' || to_char(NOW(), 'YYYYMMDD') || '-' || nextval('app_seq')),
    application_type_id INTEGER REFERENCES application_types(id),
    citizen_id INTEGER REFERENCES citizens(id),
    applicant_full_name VARCHAR(255) NOT NULL,
    applicant_passport VARCHAR(12),
    applicant_phone VARCHAR(20),
    applicant_email VARCHAR(100),
    applicant_address TEXT,
    subject VARCHAR(500),
    description TEXT NOT NULL,
    evidence TEXT,
    status VARCHAR(20) DEFAULT 'На рассмотрении' CHECK (status IN ('На рассмотрении', 'В работе', 'Исполнено', 'Отказано', 'Перенаправлено')),
    assigned_to INTEGER REFERENCES users(id),
    assigned_at TIMESTAMP,
    created_by INTEGER REFERENCES users(id),
    resolved_at TIMESTAMP,
    resolution_comment TEXT,
    resolution_file TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 17. УВЕДОМЛЕНИЯ
-- =====================================================

CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) CHECK (type IN ('info', 'success', 'warning', 'error', 'alert')),
    data JSONB,
    is_read BOOLEAN DEFAULT false,
    is_emailed BOOLEAN DEFAULT false,
    is_sms_sent BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP
);

CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX idx_notifications_created ON notifications(created_at);

-- =====================================================
-- 18. ЛОГИРОВАНИЕ
-- =====================================================

CREATE TABLE action_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    old_data JSONB,
    new_data JSONB,
    ip_address INET,
    user_agent TEXT,
    request_id UUID,
    duration_ms INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_action_logs_user ON action_logs(user_id);
CREATE INDEX idx_action_logs_created ON action_logs(created_at);
CREATE INDEX idx_action_logs_entity ON action_logs(entity_type, entity_id);
CREATE INDEX idx_action_logs_action ON action_logs(action);

-- =====================================================
-- 19. СИСТЕМНЫЕ НАСТРОЙКИ
-- =====================================================

CREATE TABLE system_settings (
    key VARCHAR(100) PRIMARY KEY,
    value TEXT,
    description TEXT,
    updated_by INTEGER REFERENCES users(id),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO system_settings (key, value, description) VALUES
('system_name', 'ИСОД МВД России', 'Название системы'),
('organization_full', 'Управление Министерства внутренних дел России по городу Провинция Ленинградской области', 'Полное наименование организации'),
('organization_short', 'УМВД России по г. Провинция', 'Краткое наименование'),
('organization_inn', '1234567890', 'ИНН организации'),
('organization_kpp', '123456789', 'КПП организации'),
('organization_ogrn', '1234567890123', 'ОГРН организации'),
('organization_okpo', '12345678', 'ОКПО организации'),
('organization_phone', '+7 (813) 123-45-67', 'Телефон организации'),
('organization_email', 'umvd@province.gov.ru', 'Email организации'),
('organization_address', 'Ленинградская область, г. Провинция, ул. Ленина, 1', 'Адрес организации'),
('maintenance_mode', 'false', 'Режим технического обслуживания'),
('session_timeout', '3600', 'Таймаут сессии в секундах'),
('max_login_attempts', '5', 'Максимум попыток входа'),
('backup_enabled', 'true', 'Автоматическое резервное копирование'),
('backup_time', '02:00', 'Время резервного копирования'),
('version', '3.0.0', 'Версия системы'),
('last_db_migration', NOW()::text, 'Дата последней миграции БД');

-- =====================================================
-- 20. ТРИГГЕРЫ ДЛЯ ОБНОВЛЕНИЯ TIMESTAMP
-- =====================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_citizens_updated_at BEFORE UPDATE ON citizens FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_vehicles_updated_at BEFORE UPDATE ON vehicles FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_weapons_updated_at BEFORE UPDATE ON weapons FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_wanted_updated_at BEFORE UPDATE ON wanted_persons FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_incidents_updated_at BEFORE UPDATE ON incidents FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- =====================================================
-- 21. ФУНКЦИИ ДЛЯ ПОИСКА
-- =====================================================

-- Поиск граждан с ранжированием
CREATE OR REPLACE FUNCTION search_citizens(search_query TEXT)
RETURNS TABLE(
    id INTEGER,
    full_name VARCHAR,
    nickname VARCHAR,
    passport VARCHAR,
    phone VARCHAR,
    relevance REAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        c.full_name,
        c.nickname,
        c.passport_number_full,
        c.phone,
        ts_rank(
            to_tsvector('russian', c.full_name || ' ' || COALESCE(c.nickname, '') || ' ' || COALESCE(c.passport_number_full, '') || ' ' || COALESCE(c.phone, '')), 
            plainto_tsquery('russian', search_query)
        ) as relevance
    FROM citizens c
    WHERE c.deleted_at IS NULL
        AND (
            c.full_name ILIKE '%' || search_query || '%' 
            OR c.nickname ILIKE '%' || search_query || '%'
            OR c.passport_number_full ILIKE '%' || search_query || '%'
            OR c.phone ILIKE '%' || search_query || '%'
            OR to_tsvector('russian', c.full_name || ' ' || COALESCE(c.nickname, '')) @@ plainto_tsquery('russian', search_query)
        )
    ORDER BY relevance DESC
    LIMIT 100;
END;
$$ LANGUAGE plpgsql;

-- Статистика по отделам
CREATE OR REPLACE FUNCTION get_department_stats(department_id INTEGER)
RETURNS TABLE(
    total_employees INTEGER,
    active_incidents INTEGER,
    solved_month INTEGER,
    clearance_rate INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(DISTINCT u.id) as total_employees,
        COUNT(DISTINCT i.id) FILTER (WHERE i.status != 'Закрыто') as active_incidents,
        COUNT(DISTINCT i.id) FILTER (WHERE i.closed_at > NOW() - INTERVAL '30 days') as solved_month,
        ROUND(COUNT(DISTINCT i.id) FILTER (WHERE i.status = 'Закрыто')::DECIMAL / NULLIF(COUNT(DISTINCT i.id), 0) * 100)::INTEGER as clearance_rate
    FROM users u
    LEFT JOIN incidents i ON i.assigned_to = u.id
    WHERE u.department_id = department_id AND u.is_active = true;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 22. ПЕРВОНАЧАЛЬНЫЕ ДАННЫЕ ДЛЯ ТЕСТИРОВАНИЯ
-- =====================================================

-- Добавляем несколько улиц для города Провинция
INSERT INTO streets (city_id, name, type, postal_code) VALUES
(1, 'Ленина', 'проспект', '188300'),
(1, 'Советская', 'улица', '188301'),
(1, 'Мира', 'улица', '188302'),
(1, 'Победы', 'проспект', '188303'),
(1, 'Гагарина', 'улица', '188304'),
(1, 'Кирова', 'проспект', '188305'),
(1, 'Октябрьская', 'улица', '188306'),
(1, 'Строителей', 'улица', '188307'),
(1, 'Лесная', 'улица', '188308'),
(1, 'Молодежная', 'улица', '188309'),
(1, 'Школьная', 'улица', '188310'),
(1, 'Центральная', 'улица', '188311'),
(1, 'Заречная', 'улица', '188312'),
(1, 'Садовая', 'улица', '188313'),
(1, 'Набережная', 'улица', '188314');

-- =====================================================
-- КОНЕЦ ФАЙЛА init.sql
-- =====================================================