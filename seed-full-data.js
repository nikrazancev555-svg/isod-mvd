// =====================================================
// ИСОД МВД РОССИИ - ЗАПОЛНЕНИЕ ТЕСТОВЫМИ ДАННЫМИ
// Генерация 5000+ записей для полноценного тестирования
// =====================================================

require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const moment = require('moment');

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'isod_mvd_ultimate',
});

// =====================================================
// ГЕНЕРАТОРЫ ДАННЫХ
// =====================================================

const FIRST_NAMES = [
    'Иван', 'Александр', 'Сергей', 'Дмитрий', 'Андрей', 'Алексей', 'Владимир', 'Николай', 
    'Максим', 'Евгений', 'Михаил', 'Роман', 'Олег', 'Василий', 'Петр', 'Георгий', 
    'Константин', 'Павел', 'Артем', 'Денис', 'Илья', 'Кирилл', 'Никита', 'Тимофей',
    'Анна', 'Елена', 'Мария', 'Ольга', 'Татьяна', 'Наталья', 'Ирина', 'Светлана',
    'Екатерина', 'Юлия', 'Анастасия', 'Виктория', 'Людмила', 'Галина', 'Нина', 'Вера'
];

const LAST_NAMES = [
    'Иванов', 'Петров', 'Сидоров', 'Смирнов', 'Кузнецов', 'Волков', 'Морозов', 'Новиков',
    'Козлов', 'Лебедев', 'Соколов', 'Михайлов', 'Федоров', 'Семенов', 'Егоров', 'Павлов',
    'Андреев', 'Алексеев', 'Степанов', 'Николаев', 'Дмитриев', 'Васильев', 'Борисов',
    'Иванова', 'Петрова', 'Сидорова', 'Смирнова', 'Кузнецова', 'Волкова', 'Морозова'
];

const MIDDLE_NAMES = [
    'Иванович', 'Александрович', 'Сергеевич', 'Дмитриевич', 'Андреевич', 'Алексеевич',
    'Владимирович', 'Николаевич', 'Максимович', 'Евгеньевич', 'Михайлович', 'Романович',
    'Ивановна', 'Александровна', 'Сергеевна', 'Дмитриевна', 'Андреевна', 'Алексеевна'
];

const NICKNAMES = [
    'Killer', 'Ghost', 'Shadow', 'Hawk', 'Wolf', 'Tiger', 'Phoenix', 'Dragon', 'Knight',
    'Viper', 'Falcon', 'Eagle', 'Panther', 'Raven', 'Fox', 'Bear', 'Lion', 'Snake',
    'Demon', 'Angel', 'Warrior', 'Hunter', 'Soldier', 'Commander', 'Boss', 'Legend'
];

const STREETS = [
    'Ленина', 'Советская', 'Мира', 'Победы', 'Гагарина', 'Кирова', 'Октябрьская',
    'Строителей', 'Лесная', 'Молодежная', 'Школьная', 'Центральная', 'Заречная',
    'Садовая', 'Набережная', 'Парковая', 'Луговая', 'Полевая', 'Речная', 'Озерная'
];

const CITIES = ['Провинция', 'Гатчина', 'Выборг', 'Тихвин', 'Кириши', 'Всеволожск'];

const INCIDENT_TYPES = [
    'Кража', 'Грабеж', 'Разбой', 'Убийство', 'ДТП', 'Драка', 'Побои', 'Мошенничество',
    'Наркотики', 'Хулиганство', 'Угон авто', 'Поджог', 'Вымогательство', 'Похищение',
    'Без вести пропавший', 'Найден труп', 'Семейный скандал', 'Шумные соседи', 'Пожар'
];

const VEHICLE_BRANDS = ['Toyota', 'Hyundai', 'Kia', 'Nissan', 'Volkswagen', 'Renault', 'Lada', 'BMW', 'Mercedes'];
const VEHICLE_MODELS = ['Camry', 'Solaris', 'Rio', 'Qashqai', 'Polo', 'Logan', 'Vesta', 'X5', 'E-Class'];
const VEHICLE_COLORS = ['Белый', 'Черный', 'Серый', 'Синий', 'Красный', 'Зеленый', 'Желтый', 'Оранжевый', 'Фиолетовый'];

const CRIME_ARTICLES = [
    '105 УК РФ', '111 УК РФ', '112 УК РФ', '115 УК РФ', '116 УК РФ', '119 УК РФ',
    '126 УК РФ', '127 УК РФ', '131 УК РФ', '132 УК РФ', '158 УК РФ', '159 УК РФ',
    '161 УК РФ', '162 УК РФ', '163 УК РФ', '166 УК РФ', '167 УК РФ', '228 УК РФ',
    '228.1 УК РФ', '234 УК РФ', '264 УК РФ', '290 УК РФ', '291 УК РФ'
];

// =====================================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// =====================================================

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomDate(start, end) {
    return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
}

function randomPassport() {
    const series = randomInt(1000, 9999);
    const number = randomInt(100000, 999999);
    return { series: series.toString(), number: number.toString(), full: `${series} ${number}` };
}

function randomPhone() {
    return `+7${randomInt(900, 999)}${randomInt(1000000, 9999999)}`;
}

function randomLicense() {
    return `ЛИЦ-${randomInt(1000, 9999)}-${randomInt(100000, 999999)}`;
}

function randomPlate() {
    const letters = 'АВЕКМНОРСТУХ';
    return `${letters[randomInt(0, letters.length - 1)]}${randomInt(100, 999)}${letters[randomInt(0, letters.length - 1)]}${letters[randomInt(0, letters.length - 1)]}`;
}

function randomVIN() {
    const chars = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
    let vin = '';
    for (let i = 0; i < 17; i++) {
        vin += chars[randomInt(0, chars.length - 1)];
    }
    return vin;
}

// =====================================================
// ОСНОВНАЯ ФУНКЦИЯ ЗАПОЛНЕНИЯ
// =====================================================

async function seedDatabase() {
    console.log('\n╔════════════════════════════════════════════════════════════════╗');
    console.log('║     ИСОД МВД РОССИИ - ЗАПОЛНЕНИЕ ТЕСТОВЫМИ ДАННЫМИ           ║');
    console.log('╚════════════════════════════════════════════════════════════════╝\n');

    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        console.log('🔄 Начало заполнения базы данных...\n');

        // Получение существующих ID
        const usersResult = await client.query('SELECT id FROM users LIMIT 1');
        const createdBy = usersResult.rows[0]?.id || 1;

        // =====================================================
        // 1. ГЕНЕРАЦИЯ ГРАЖДАН (1000-3000)
        // =====================================================
        console.log('👥 Генерация граждан...');
        const citizensCount = randomInt(1000, 3000);
        const citizenIds = [];

        for (let i = 0; i < citizensCount; i++) {
            const firstName = FIRST_NAMES[randomInt(0, FIRST_NAMES.length - 1)];
            const lastName = LAST_NAMES[randomInt(0, LAST_NAMES.length - 1)];
            const middleName = MIDDLE_NAMES[randomInt(0, MIDDLE_NAMES.length - 1)];
            const fullName = `${lastName} ${firstName} ${middleName}`;
            
            const nickname = `${NICKNAMES[randomInt(0, NICKNAMES.length - 1)]}${randomInt(1, 9999)}`;
            const birthDate = randomDate(new Date(1950, 0, 1), new Date(2005, 0, 1));
            const passport = randomPassport();
            
            const city = CITIES[randomInt(0, CITIES.length - 1)];
            const street = STREETS[randomInt(0, STREETS.length - 1)];
            const house = randomInt(1, 150);
            const apartment = randomInt(1, 200);
            const address = `г. ${city}, ул. ${street}, д. ${house}, кв. ${apartment}`;
            
            const phone = randomPhone();
            const inn = randomInt(100000000000, 999999999999).toString();
            const snils = `${randomInt(100, 999)}-${randomInt(100, 999)}-${randomInt(100, 999)} ${randomInt(10, 99)}`;

            const result = await client.query(
                `INSERT INTO citizens (nickname, full_name, birth_date, passport_series, passport_number, 
                                      address_registration, address_actual, phone, inn, snils, created_by)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                 ON CONFLICT (nickname) DO NOTHING
                 RETURNING id`,
                [nickname, fullName, birthDate, passport.series, passport.number, 
                 address, address, phone, inn, snils, createdBy]
            );
            
            if (result.rows[0]) {
                citizenIds.push(result.rows[0].id);
            }
            
            if ((i + 1) % 500 === 0) {
                console.log(`   Создано граждан: ${i + 1}/${citizensCount}`);
            }
        }
        console.log(`   ✅ Создано граждан: ${citizenIds.length}\n`);

        // =====================================================
        // 2. ГЕНЕРАЦИЯ АВТОМОБИЛЕЙ (500-1000)
        // =====================================================
        console.log('🚗 Генерация автомобилей...');
        const vehiclesCount = randomInt(500, 1000);
        let vehiclesCreated = 0;

        for (let i = 0; i < vehiclesCount; i++) {
            const brand = VEHICLE_BRANDS[randomInt(0, VEHICLE_BRANDS.length - 1)];
            const model = VEHICLE_MODELS[randomInt(0, VEHICLE_MODELS.length - 1)];
            const color = VEHICLE_COLORS[randomInt(0, VEHICLE_COLORS.length - 1)];
            const year = randomInt(1990, 2024);
            const plate = randomPlate();
            const vin = randomVIN();
            const ownerId = citizenIds.length > 0 ? citizenIds[randomInt(0, citizenIds.length - 1)] : null;
            
            // 5% угнанных авто
            const isStolen = randomInt(1, 100) <= 5;
            const stolenReportedAt = isStolen ? new Date() : null;

            await client.query(
                `INSERT INTO vehicles (plate_number, brand, model, color, year, vin, owner_id, is_stolen, stolen_reported_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                 ON CONFLICT (plate_number) DO NOTHING`,
                [plate, brand, model, color, year, vin, ownerId, isStolen, stolenReportedAt]
            );
            vehiclesCreated++;
            
            if ((i + 1) % 200 === 0) {
                console.log(`   Создано авто: ${i + 1}/${vehiclesCount}`);
            }
        }
        console.log(`   ✅ Создано автомобилей: ${vehiclesCreated}\n`);

        // =====================================================
        // 3. ГЕНЕРАЦИЯ ОРУЖИЯ (200-500)
        // =====================================================
        console.log('🔫 Генерация оружия...');
        const weaponsCount = randomInt(200, 500);
        const weaponTypes = ['огнестрельное', 'газовое', 'травматическое', 'пневматическое', 'холодное'];
        let weaponsCreated = 0;

        for (let i = 0; i < weaponsCount; i++) {
            const weaponType = weaponTypes[randomInt(0, weaponTypes.length - 1)];
            const serial = randomVIN().substring(0, 15);
            const model = `${weaponType === 'огнестрельное' ? 'Пистолет' : weaponType === 'холодное' ? 'Нож' : 'Устройство'} ${randomInt(1, 100)}`;
            const caliber = weaponType === 'огнестрельное' ? ['9x18', '9x19', '5.45x39', '7.62x39'][randomInt(0, 3)] : null;
            const ownerId = citizenIds.length > 0 ? citizenIds[randomInt(0, citizenIds.length - 1)] : null;
            const licenseNumber = ownerId ? randomLicense() : null;
            
            // 3% похищенного оружия
            const isStolen = randomInt(1, 100) <= 3;

            await client.query(
                `INSERT INTO weapons (serial_number, weapon_type, category, model, caliber, owner_id, license_number, is_stolen)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                 ON CONFLICT (serial_number) DO NOTHING`,
                [serial, weaponType, weaponType === 'огнестрельное' ? 'огнестрельное' : weaponType, 
                 model, caliber, ownerId, licenseNumber, isStolen]
            );
            weaponsCreated++;
        }
        console.log(`   ✅ Создано оружия: ${weaponsCreated}\n`);

        // =====================================================
        // 4. ГЕНЕРАЦИЯ ПРОИСШЕСТВИЙ (500-1500)
        // =====================================================
        console.log('🚨 Генерация происшествий КУСП...');
        const incidentsCount = randomInt(500, 1500);
        const priorities = ['Высший', 'Средний', 'Низкий'];
        const statuses = ['Зарегистрировано', 'В работе', 'Закрыто', 'На контроле'];
        let incidentsCreated = 0;

        for (let i = 0; i < incidentsCount; i++) {
            const incidentType = INCIDENT_TYPES[randomInt(0, INCIDENT_TYPES.length - 1)];
            const city = CITIES[randomInt(0, CITIES.length - 1)];
            const street = STREETS[randomInt(0, STREETS.length - 1)];
            const house = randomInt(1, 150);
            const address = `г. ${city}, ул. ${street}, д. ${house}`;
            const description = `Поступило сообщение о ${incidentType.toLowerCase()} по адресу: ${address}`;
            const priority = priorities[randomInt(0, priorities.length - 1)];
            const status = statuses[randomInt(0, statuses.length - 1)];
            
            // 30% с координатами
            const hasCoords = randomInt(1, 100) <= 30;
            const latitude = hasCoords ? 59.8 + Math.random() * 0.3 : null;
            const longitude = hasCoords ? 30.2 + Math.random() * 0.3 : null;

            const kuspNumber = `КУСП-${moment().format('YYYYMMDD')}-${randomInt(1000, 9999)}`;

            await client.query(
                `INSERT INTO incidents (kusp_number, incident_type, address, latitude, longitude, description, priority, status, created_by)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [kuspNumber, incidentType, address, latitude, longitude, description, priority, status, createdBy]
            );
            incidentsCreated++;
            
            if ((i + 1) % 200 === 0) {
                console.log(`   Создано происшествий: ${i + 1}/${incidentsCount}`);
            }
        }
        console.log(`   ✅ Создано происшествий: ${incidentsCreated}\n`);

        // =====================================================
        // 5. ГЕНЕРАЦИЯ РОЗЫСКА (50-200)
        // =====================================================
        console.log('⚠️ Генерация розыска...');
        const wantedCount = randomInt(50, 200);
        const categories = ['федеральный', 'межрегиональный', 'местный'];
        let wantedCreated = 0;

        for (let i = 0; i < wantedCount; i++) {
            const citizenId = citizenIds.length > 0 ? citizenIds[randomInt(0, citizenIds.length - 1)] : null;
            
            let fullName;
            if (citizenId) {
                const citizen = await client.query('SELECT full_name FROM citizens WHERE id = $1', [citizenId]);
                fullName = citizen.rows[0]?.full_name;
            } else {
                const firstName = FIRST_NAMES[randomInt(0, FIRST_NAMES.length - 1)];
                const lastName = LAST_NAMES[randomInt(0, LAST_NAMES.length - 1)];
                fullName = `${lastName} ${firstName}`;
            }
            
            const crimeArticle = CRIME_ARTICLES[randomInt(0, CRIME_ARTICLES.length - 1)];
            const category = categories[randomInt(0, categories.length - 1)];
            const reason = `Подозревается в совершении преступления по ст. ${crimeArticle}`;
            const priority = randomInt(1, 100) <= 10 ? 'особой важности' : 
                            randomInt(1, 100) <= 30 ? 'высший' : 
                            randomInt(1, 100) <= 60 ? 'средний' : 'низкий';
            const isArmed = randomInt(1, 100) <= 20;
            const isDangerous = randomInt(1, 100) <= 15;
            const rewardAmount = isDangerous ? randomInt(10000, 100000) : null;

            await client.query(
                `INSERT INTO wanted_persons (citizen_id, full_name, crime_article, reason, category, priority, is_armed, is_dangerous, reward_amount, created_by)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [citizenId, fullName, crimeArticle, reason, category, priority, isArmed, isDangerous, rewardAmount, createdBy]
            );
            wantedCreated++;
        }
        console.log(`   ✅ Создано розыскных дел: ${wantedCreated}\n`);

        // =====================================================
        // 6. ГЕНЕРАЦИЯ ДОКУМЕНТОВ (200-500)
        // =====================================================
        console.log('📄 Генерация документов СЭД...');
        const documentsCount = randomInt(200, 500);
        const docTypes = ['Приказ', 'Распоряжение', 'Постановление', 'Указание', 'Рапорт', 'Докладная'];
        let documentsCreated = 0;

        for (let i = 0; i < documentsCount; i++) {
            const docType = docTypes[randomInt(0, docTypes.length - 1)];
            const title = `${docType} №${randomInt(1, 999)} от ${moment().format('DD.MM.YYYY')}`;
            const content = `Содержание документа: ${docType.toLowerCase()} о проведении оперативно-розыскных мероприятий.`;
            const status = randomInt(1, 100) <= 70 ? 'Подписан' : 'Черновик';

            await client.query(
                `INSERT INTO documents (doc_type, title, content, status, created_by)
                 VALUES ($1, $2, $3, $4, $5)`,
                [docType, title, content, status, createdBy]
            );
            documentsCreated++;
        }
        console.log(`   ✅ Создано документов: ${documentsCreated}\n`);

        // =====================================================
        // 7. ГЕНЕРАЦИЯ ОТЧЁТОВ (100-300)
        // =====================================================
        console.log('📊 Генерация отчётов МОСТ...');
        const reportsCount = randomInt(100, 300);
        let reportsCreated = 0;

        for (let i = 0; i < reportsCount; i++) {
            const reportType = ['Оперативная сводка', 'Статистический отчёт', 'Аналитическая записка', 'Доклад'][randomInt(0, 3)];
            const content = `Содержание отчёта: ${reportType} за период ${moment().subtract(randomInt(1, 30), 'days').format('DD.MM.YYYY')} - ${moment().format('DD.MM.YYYY')}`;
            
            // Случайный получатель из пользователей
            const recipientId = randomInt(1, 5);

            await client.query(
                `INSERT INTO reports (report_type, content, recipient_id, sender_id, status)
                 VALUES ($1, $2, $3, $4, 'Новый')`,
                [reportType, content, recipientId, createdBy]
            );
            reportsCreated++;
        }
        console.log(`   ✅ Создано отчётов: ${reportsCreated}\n`);

        // =====================================================
        // 8. ГЕНЕРАЦИЯ УВЕДОМЛЕНИЙ (500-1000)
        // =====================================================
        console.log('🔔 Генерация уведомлений...');
        const notificationsCount = randomInt(500, 1000);
        const notificationTypes = ['info', 'success', 'warning', 'error'];
        let notificationsCreated = 0;

        for (let i = 0; i < notificationsCount; i++) {
            const userId = randomInt(1, 5);
            const type = notificationTypes[randomInt(0, notificationTypes.length - 1)];
            const title = ['Новое происшествие', 'Обновление статуса', 'Назначена задача', 'Системное уведомление'][randomInt(0, 3)];
            const message = `Уведомление для пользователя #${userId}: ${title.toLowerCase()}`;

            await client.query(
                `INSERT INTO notifications (user_id, title, message, type, is_read)
                 VALUES ($1, $2, $3, $4, $5)`,
                [userId, title, message, type, randomInt(1, 100) <= 50]
            );
            notificationsCreated++;
        }
        console.log(`   ✅ Создано уведомлений: ${notificationsCreated}\n`);

        // =====================================================
        // 9. СТАТИСТИКА ПО БАЗЕ ДАННЫХ
        // =====================================================
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('📊 ИТОГОВАЯ СТАТИСТИКА БАЗЫ ДАННЫХ');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        const stats = await client.query(`
            SELECT 
                (SELECT COUNT(*) FROM citizens) as citizens,
                (SELECT COUNT(*) FROM vehicles) as vehicles,
                (SELECT COUNT(*) FROM weapons) as weapons,
                (SELECT COUNT(*) FROM incidents) as incidents,
                (SELECT COUNT(*) FROM wanted_persons WHERE status = 'активен') as wanted_active,
                (SELECT COUNT(*) FROM documents) as documents,
                (SELECT COUNT(*) FROM reports) as reports,
                (SELECT COUNT(*) FROM notifications) as notifications
        `);

        console.log(`   👥 Граждан в базе:      ${stats.rows[0].citizens}`);
        console.log(`   🚗 Автомобилей:         ${stats.rows[0].vehicles}`);
        console.log(`   🔫 Единиц оружия:       ${stats.rows[0].weapons}`);
        console.log(`   🚨 Происшествий КУСП:   ${stats.rows[0].incidents}`);
        console.log(`   ⚠️ В активном розыске:  ${stats.rows[0].wanted_active}`);
        console.log(`   📄 Документов СЭД:      ${stats.rows[0].documents}`);
        console.log(`   📊 Отчётов МОСТ:        ${stats.rows[0].reports}`);
        console.log(`   🔔 Уведомлений:         ${stats.rows[0].notifications}`);

        await client.query('COMMIT');
        
        console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('✅ ЗАПОЛНЕНИЕ БАЗЫ ДАННЫХ УСПЕШНО ЗАВЕРШЕНО!');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    } catch (err) {
        await client.query('ROLLBACK');
        console.error('\n❌ ОШИБКА:', err.message);
        console.error('   Заполнение базы данных прервано');
        throw err;
    } finally {
        client.release();
        await pool.end();
    }
}

// Запуск
seedDatabase().catch(console.error);