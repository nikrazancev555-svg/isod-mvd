// =====================================================
// ИСОД МВД РОССИИ - СОЗДАНИЕ АДМИНИСТРАТОРА
// =====================================================

require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'isod_mvd_ultimate',
});

async function createAdmin() {
    console.log('\n╔════════════════════════════════════════════════════════════════╗');
    console.log('║     ИСОД МВД РОССИИ - СОЗДАНИЕ АДМИНИСТРАТОРА                 ║');
    console.log('╚════════════════════════════════════════════════════════════════╝\n');

    try {
        // Проверка подключения к БД
        await pool.query('SELECT NOW()');
        console.log('✅ Подключение к базе данных установлено');

        // Получение ID звания
        const rankResult = await pool.query(
            "SELECT id FROM ranks WHERE name = 'Генерал-майор полиции' LIMIT 1"
        );
        const rankId = rankResult.rows[0]?.id || null;

        // Получение ID должности
        const positionResult = await pool.query(
            "SELECT id FROM positions WHERE name = 'Начальник УМВД России по г. Провинция' LIMIT 1"
        );
        const positionId = positionResult.rows[0]?.id || null;

        // Получение ID отдела
        const departmentResult = await pool.query(
            "SELECT id FROM departments WHERE code = '001' LIMIT 1"
        );
        const departmentId = departmentResult.rows[0]?.id || null;

        // Генерация паролей
        const adminPassword = 'admin123';
        const adminHash = await bcrypt.hash(adminPassword, 12);

        const backupPassword = 'backup123';
        const backupHash = await bcrypt.hash(backupPassword, 12);

        // Создание администратора
        const adminResult = await pool.query(
            `INSERT INTO users (login, password_hash, email, full_name, rank_id, position_id, department_id, role, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             ON CONFLICT (login) DO UPDATE SET 
                password_hash = EXCLUDED.password_hash,
                full_name = EXCLUDED.full_name,
                rank_id = EXCLUDED.rank_id,
                position_id = EXCLUDED.position_id,
                department_id = EXCLUDED.department_id,
                role = EXCLUDED.role,
                is_active = EXCLUDED.is_active
             RETURNING id, login, role`,
            ['admin', adminHash, 'admin@mvd.gov.ru', 'Генерал-майор Соколов Владимир Иванович', 
             rankId, positionId, departmentId, 'Начальник УМВД', true]
        );

        // Создание резервного администратора
        const backupResult = await pool.query(
            `INSERT INTO users (login, password_hash, email, full_name, rank_id, position_id, department_id, role, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             ON CONFLICT (login) DO NOTHING
             RETURNING id, login, role`,
            ['backup_admin', backupHash, 'backup@mvd.gov.ru', 'Полковник Петров Андрей Александрович', 
             rankId, positionId, departmentId, 'Начальник УМВД', true]
        );

        // Создание дежурного
        const dutyPassword = 'duty123';
        const dutyHash = await bcrypt.hash(dutyPassword, 12);
        
        const dutyRankResult = await pool.query(
            "SELECT id FROM ranks WHERE name = 'Капитан полиции' LIMIT 1"
        );
        
        const dutyPositionResult = await pool.query(
            "SELECT id FROM positions WHERE name = 'Оперативный дежурный' LIMIT 1"
        );
        
        const dutyDepartmentResult = await pool.query(
            "SELECT id FROM departments WHERE code = '010' LIMIT 1"
        );

        const dutyResult = await pool.query(
            `INSERT INTO users (login, password_hash, email, full_name, rank_id, position_id, department_id, role, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             ON CONFLICT (login) DO NOTHING
             RETURNING id, login, role`,
            ['duty', dutyHash, 'duty@mvd.gov.ru', 'Капитан Сидоров Сергей Сергеевич', 
             dutyRankResult.rows[0]?.id || null, 
             dutyPositionResult.rows[0]?.id || null,
             dutyDepartmentResult.rows[0]?.id || null,
             'Дежурный', true]
        );

        // Создание оперативника
        const operativePassword = 'oper123';
        const operativeHash = await bcrypt.hash(operativePassword, 12);
        
        const operativeRankResult = await pool.query(
            "SELECT id FROM ranks WHERE name = 'Майор полиции' LIMIT 1"
        );
        
        const operativePositionResult = await pool.query(
            "SELECT id FROM positions WHERE name = 'Оперуполномоченный уголовного розыска' LIMIT 1"
        );
        
        const operativeDepartmentResult = await pool.query(
            "SELECT id FROM departments WHERE code = '011' LIMIT 1"
        );

        const operativeResult = await pool.query(
            `INSERT INTO users (login, password_hash, email, full_name, rank_id, position_id, department_id, role, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             ON CONFLICT (login) DO NOTHING
             RETURNING id, login, role`,
            ['operative', operativeHash, 'operative@mvd.gov.ru', 'Майор Иванов Иван Иванович', 
             operativeRankResult.rows[0]?.id || null, 
             operativePositionResult.rows[0]?.id || null,
             operativeDepartmentResult.rows[0]?.id || null,
             'Сотрудник', true]
        );

        // Вывод результатов
        console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('✅ ПОЛЬЗОВАТЕЛИ СОЗДАНЫ/ОБНОВЛЕНЫ');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        console.log('👑 ГЛАВНЫЙ АДМИНИСТРАТОР:');
        console.log(`   📝 Логин: ${adminResult.rows[0].login}`);
        console.log(`   🔑 Пароль: ${adminPassword}`);
        console.log(`   👤 Роль: ${adminResult.rows[0].role}`);
        console.log(`   🆔 ID: ${adminResult.rows[0].id}\n`);

        if (backupResult.rows.length > 0) {
            console.log('🛡️ РЕЗЕРВНЫЙ АДМИНИСТРАТОР:');
            console.log(`   📝 Логин: ${backupResult.rows[0].login}`);
            console.log(`   🔑 Пароль: ${backupPassword}`);
            console.log(`   👤 Роль: ${backupResult.rows[0].role}`);
            console.log(`   🆔 ID: ${backupResult.rows[0].id}\n`);
        }

        if (dutyResult.rows.length > 0) {
            console.log('🚨 ДЕЖУРНЫЙ:');
            console.log(`   📝 Логин: ${dutyResult.rows[0].login}`);
            console.log(`   🔑 Пароль: ${dutyPassword}`);
            console.log(`   👤 Роль: ${dutyResult.rows[0].role}`);
            console.log(`   🆔 ID: ${dutyResult.rows[0].id}\n`);
        }

        if (operativeResult.rows.length > 0) {
            console.log('🔍 ОПЕРАТИВНИК:');
            console.log(`   📝 Логин: ${operativeResult.rows[0].login}`);
            console.log(`   🔑 Пароль: ${operativePassword}`);
            console.log(`   👤 Роль: ${operativeResult.rows[0].role}`);
            console.log(`   🆔 ID: ${operativeResult.rows[0].id}\n`);
        }

        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('💡 ВАЖНО:');
        console.log('   • После первого входа смените пароль администратора');
        console.log('   • Храните пароли в надежном месте');
        console.log('   • Резервный администратор создан для восстановления доступа');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        process.exit(0);
    } catch (err) {
        console.error('\n❌ ОШИБКА:', err.message);
        console.error('   Проверьте подключение к базе данных и выполнение init.sql');
        process.exit(1);
    }
}

createAdmin();