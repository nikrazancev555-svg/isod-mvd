// =====================================================
// ИСОД МВД РОССИИ - ПОЛНАЯ КЛИЕНТСКАЯ ЛОГИКА
// УМВД России по г. Провинция, Ленинградская область
// Версия: 3.0.0 ULTIMATE
// =====================================================

// ========== ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ ==========
let currentUser = null;
let socket = null;
let map = null;
let mapMarkers = null;
let incidentsChart = null;
let typesChart = null;
let clearanceChart = null;
let currentPage = { citizens: 1, incidents: 1, wanted: 1, documents: 1 };
let currentFilters = { citizens: {}, incidents: {}, wanted: {} };
let searchTimeout = null;

// ========== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ==========

function showToast(message, type = 'info', title = '') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-times-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    
    const titles = {
        success: 'Успешно',
        error: 'Ошибка',
        warning: 'Внимание',
        info: 'Информация'
    };
    
    toast.innerHTML = `
        <i class="fas ${icons[type]}"></i>
        <div class="toast-content">
            <div class="toast-title">${title || titles[type]}</div>
            <div class="toast-message">${message}</div>
        </div>
        <button class="toast-close" onclick="this.closest('.toast').remove()">
            <i class="fas fa-times"></i>
        </button>
    `;
    
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 5000);
}

function showLoader(show) {
    const loader = document.getElementById('global-loader');
    if (show) {
        loader.style.display = 'flex';
    } else {
        loader.style.display = 'none';
    }
}

function formatDate(dateString) {
    if (!dateString) return 'Н/Д';
    const date = new Date(dateString);
    return date.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function formatDateShort(dateString) {
    if (!dateString) return 'Н/Д';
    const date = new Date(dateString);
    return date.toLocaleDateString('ru-RU');
}

function truncate(str, length = 50) {
    if (!str) return '';
    if (str.length <= length) return str;
    return str.substring(0, length) + '...';
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// ========== API ЗАПРОСЫ ==========

async function apiRequest(url, options = {}) {
    const token = localStorage.getItem('token');
    const response = await fetch(url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            ...options.headers
        }
    });
    
    if (response.status === 401) {
        const refreshed = await refreshToken();
        if (refreshed) {
            return apiRequest(url, options);
        }
        logout();
        throw new Error('Сессия истекла');
    }
    
    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Ошибка запроса');
    }
    
    return response.json();
}

async function refreshToken() {
    const refreshToken = localStorage.getItem('refresh_token');
    if (!refreshToken) return false;
    
    try {
        const response = await fetch('/api/auth/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: refreshToken })
        });
        
        if (!response.ok) return false;
        
        const data = await response.json();
        localStorage.setItem('token', data.access_token);
        return true;
    } catch {
        return false;
    }
}

// ========== АВТОРИЗАЦИЯ ==========

document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const login = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    
    showLoader(true);
    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login, password })
        });
        const data = await response.json();
        
        if (!response.ok) throw new Error(data.error);
        
        localStorage.setItem('token', data.access_token);
        localStorage.setItem('refresh_token', data.refresh_token);
        currentUser = data.user;
        
        initSocket();
        await loadMainInterface();
        
        document.getElementById('login-screen').classList.remove('active');
        document.getElementById('main-screen').classList.add('active');
        
        showToast(`Добро пожаловать, ${currentUser.full_name}`, 'success');
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoader(false);
    }
});

function initSocket() {
    const token = localStorage.getItem('token');
    socket = io({ auth: { token } });
    
    socket.on('connect', () => console.log('WebSocket connected'));
    
    socket.on('notification', (notification) => {
        showToast(notification.message, notification.type, notification.title);
        updateNotificationsBadge();
    });
    
    socket.on('new_incident', (incident) => {
        showToast(`Новое происшествие ${incident.kusp_number}`, 'warning', 'ВНИМАНИЕ');
        if (document.getElementById('incidents-tab').classList.contains('active')) {
            loadIncidents();
        }
        if (map && incident.latitude && incident.longitude) {
            addMapMarker(incident);
        }
    });
    
    socket.on('incident_updated', (incident) => {
        showToast(`Обновлено происшествие ${incident.kusp_number}`, 'info');
        loadIncidents();
    });
    
    socket.on('new_wanted', () => {
        showToast('Объявлен новый розыск!', 'warning');
        loadWanted();
    });
    
    socket.on('duty_shift_started', (data) => {
        showToast(`Дежурная смена начата (${data.server_id})`, 'success');
        loadDutyStatus();
    });
    
    socket.on('vehicle_stolen', (vehicle) => {
        showToast(`Автомобиль ${vehicle.plate_number} объявлен в угон!`, 'error');
    });
}

// ========== ОСНОВНОЙ ИНТЕРФЕЙС ==========

async function loadMainInterface() {
    document.getElementById('user-fullname').textContent = currentUser.full_name;
    document.getElementById('user-role').textContent = currentUser.role;
    document.getElementById('sidebar-username').textContent = currentUser.full_name;
    document.getElementById('sidebar-userrole').textContent = currentUser.role;
    
    updateDateTime();
    setInterval(updateDateTime, 1000);
    
    setupMenu();
    await loadDashboard();
    await loadCitizens();
    await loadIncidents();
    await loadWanted();
    await loadVehicles();
    await loadWeapons();
    await loadDutyStatus();
    await loadDocuments();
    await loadReports();
    await loadApplications();
    await loadNotifications();
    
    setupSearch();
}

function updateDateTime() {
    const now = new Date();
    document.getElementById('current-date').textContent = now.toLocaleDateString('ru-RU', {
        day: '2-digit', month: 'long', year: 'numeric'
    });
    document.getElementById('current-time').textContent = now.toLocaleTimeString('ru-RU');
}

function setupMenu() {
    const menuBtn = document.getElementById('menu-toggle');
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    const closeBtn = document.getElementById('close-sidebar');
    const logoutBtn = document.getElementById('logout-btn');
    const logoutTopBtn = document.getElementById('logout-btn-top');
    
    const openMenu = () => {
        sidebar.classList.add('open');
        overlay.classList.add('active');
    };
    const closeMenu = () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('active');
    };
    
    menuBtn.onclick = openMenu;
    closeBtn.onclick = closeMenu;
    overlay.onclick = closeMenu;
    
    document.querySelectorAll('.nav-item').forEach(link => {
        link.onclick = (e) => {
            e.preventDefault();
            const tab = link.dataset.tab;
            if (tab) showTab(tab);
            closeMenu();
        };
    });
    
    logoutBtn.onclick = logout;
    logoutTopBtn.onclick = logout;
    
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar.classList.contains('open')) {
            closeMenu();
        }
    });
}

function showTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.getElementById(`${tabName}-tab`).classList.add('active');
    
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    document.querySelector(`.nav-item[data-tab="${tabName}"]`)?.classList.add('active');
    
    if (tabName === 'map') initMap();
    if (tabName === 'analytics') loadAnalytics();
    if (tabName === 'statistics') loadStatistics();
}

// ========== ДАШБОРД ==========

async function loadDashboard() {
    if (currentUser.role !== 'Начальник УМВД' && currentUser.role !== 'Начальник отдела') {
        document.getElementById('dashboard-stats').innerHTML = `
            <div class="card full-width">
                <div class="card-body">
                    <div class="empty-state">
                        <i class="fas fa-lock"></i>
                        <p>Доступно только руководству УМВД</p>
                    </div>
                </div>
            </div>
        `;
        return;
    }
    
    try {
        const data = await apiRequest('/api/analytics/dashboard');
        const stats = data;
        
        document.getElementById('dashboard-stats').innerHTML = `
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-exclamation-triangle"></i></div>
                <div class="stat-value">${stats.active_incidents}</div>
                <div class="stat-label">Активных КУСП</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-users"></i></div>
                <div class="stat-value">${stats.total_citizens}</div>
                <div class="stat-label">Граждан в базе</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-crosshairs"></i></div>
                <div class="stat-value">${stats.wanted_active}</div>
                <div class="stat-label">В розыске</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-car"></i></div>
                <div class="stat-value">${stats.stolen_vehicles}</div>
                <div class="stat-label">Угнанных авто</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-check-circle"></i></div>
                <div class="stat-value">${stats.closed_month}</div>
                <div class="stat-label">Закрыто за месяц</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-chart-line"></i></div>
                <div class="stat-value">${stats.clearance_rate}%</div>
                <div class="stat-label">Раскрываемость</div>
            </div>
        `;
        
        loadIncidentChart();
        loadTypesChart();
    } catch (err) {
        console.error('Dashboard error:', err);
    }
}

async function loadIncidentChart() {
    const period = document.getElementById('chart-period')?.value || 30;
    try {
        const data = await apiRequest(`/api/analytics/incidents-by-type`);
        const ctx = document.getElementById('incidents-chart')?.getContext('2d');
        if (!ctx) return;
        
        if (incidentsChart) incidentsChart.destroy();
        
        incidentsChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: data.map(d => d.incident_type),
                datasets: [{
                    label: 'Количество происшествий',
                    data: data.map(d => d.count),
                    borderColor: '#003366',
                    backgroundColor: 'rgba(0,51,102,0.1)',
                    tension: 0.4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: { legend: { position: 'top' } }
            }
        });
    } catch (err) {
        console.error('Chart error:', err);
    }
}

async function loadTypesChart() {
    try {
        const data = await apiRequest('/api/analytics/incidents-by-type');
        const ctx = document.getElementById('types-chart')?.getContext('2d');
        if (!ctx) return;
        
        if (typesChart) typesChart.destroy();
        
        typesChart = new Chart(ctx, {
            type: 'pie',
            data: {
                labels: data.map(d => d.incident_type),
                datasets: [{
                    data: data.map(d => d.count),
                    backgroundColor: ['#003366', '#1a5f7a', '#28a745', '#ffc107', '#dc3545', '#17a2b8']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: { legend: { position: 'right' } }
            }
        });
    } catch (err) {
        console.error('Chart error:', err);
    }
}

// ========== ПОИСК ==========

function setupSearch() {
    const searchInput = document.getElementById('global-search-input');
    const searchBtn = document.getElementById('global-search-btn');
    
    const performSearch = () => globalSearch();
    searchBtn.onclick = performSearch;
    searchInput.onkeypress = (e) => { if (e.key === 'Enter') performSearch(); };
}

async function globalSearch() {
    const query = document.getElementById('global-search-input').value;
    if (!query || query.length < 2) {
        showToast('Введите минимум 2 символа', 'warning');
        return;
    }
    
    const selectedTypes = Array.from(document.querySelectorAll('.search-filters input:checked')).map(cb => cb.value);
    const type = selectedTypes.length === 1 ? selectedTypes[0] : '';
    
    showLoader(true);
    try {
        let url = `/api/search?q=${encodeURIComponent(query)}`;
        if (type) url += `&type=${type}`;
        
        const results = await apiRequest(url);
        displaySearchResults(results);
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoader(false);
    }
}

function displaySearchResults(results) {
    const container = document.getElementById('search-results');
    const allResults = results.results || [];
    
    if (allResults.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-search"></i>
                <p>Ничего не найдено</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    
    if (results.citizens?.length) {
        html += `<div class="search-section"><h3><i class="fas fa-users"></i> Граждане (${results.citizens.length})</h3>`;
        results.citizens.forEach(c => {
            html += `
                <div class="search-result-item" onclick="viewCitizen(${c.id})">
                    <div class="result-icon"><i class="fas fa-user"></i></div>
                    <div class="result-content">
                        <div class="result-title">${c.full_name} <span class="result-subtitle">${c.nickname}</span></div>
                        <div class="result-details">Паспорт: ${c.passport} | Телефон: ${c.phone || 'не указан'}</div>
                    </div>
                </div>
            `;
        });
        html += `</div>`;
    }
    
    if (results.vehicles?.length) {
        html += `<div class="search-section"><h3><i class="fas fa-car"></i> Автомобили (${results.vehicles.length})</h3>`;
        results.vehicles.forEach(v => {
            html += `
                <div class="search-result-item">
                    <div class="result-icon"><i class="fas fa-car"></i></div>
                    <div class="result-content">
                        <div class="result-title">${v.plate_number} - ${v.brand} ${v.model}</div>
                        <div class="result-details">Владелец: ${v.owner_name || 'Неизвестен'} | Цвет: ${v.color}</div>
                        ${v.stolen ? '<span class="badge-danger">В УГОНЕ</span>' : ''}
                    </div>
                </div>
            `;
        });
        html += `</div>`;
    }
    
    if (results.incidents?.length) {
        html += `<div class="search-section"><h3><i class="fas fa-exclamation-triangle"></i> Происшествия (${results.incidents.length})</h3>`;
        results.incidents.forEach(i => {
            const priorityClass = i.priority === 'Высший' ? 'priority-high' : i.priority === 'Средний' ? 'priority-medium' : 'priority-low';
            html += `
                <div class="search-result-item" onclick="viewIncident(${i.id})">
                    <div class="result-icon"><i class="fas fa-file-alt"></i></div>
                    <div class="result-content">
                        <div class="result-title">${i.kusp_number} - ${i.incident_type}</div>
                        <div class="result-details">${i.address} | Статус: ${i.status}</div>
                        <span class="priority-badge ${priorityClass}">${i.priority}</span>
                    </div>
                </div>
            `;
        });
        html += `</div>`;
    }
    
    if (results.weapons?.length) {
        html += `<div class="search-section"><h3><i class="fas fa-gun"></i> Оружие (${results.weapons.length})</h3>`;
        results.weapons.forEach(w => {
            html += `
                <div class="search-result-item">
                    <div class="result-icon"><i class="fas fa-gun"></i></div>
                    <div class="result-content">
                        <div class="result-title">${w.weapon_type} ${w.model}</div>
                        <div class="result-details">Серийный номер: ${w.serial_number} | Владелец: ${w.owner_name || 'Неизвестен'}</div>
                    </div>
                </div>
            `;
        });
        html += `</div>`;
    }
    
    if (results.wanted?.length) {
        html += `<div class="search-section"><h3><i class="fas fa-crosshairs"></i> В розыске (${results.wanted.length})</h3>`;
        results.wanted.forEach(w => {
            html += `
                <div class="search-result-item" onclick="viewWanted(${w.id})">
                    <div class="result-icon"><i class="fas fa-crosshairs"></i></div>
                    <div class="result-content">
                        <div class="result-title">${w.full_name}</div>
                        <div class="result-details">Статья: ${w.crime_article} | Категория: ${w.category}</div>
                    </div>
                </div>
            `;
        });
        html += `</div>`;
    }
    
    container.innerHTML = html;
}

// ========== ИБД-Ф (ГРАЖДАНЕ) ==========

async function loadCitizens(page = 1) {
    const search = document.getElementById('citizen-search')?.value || '';
    const sort = document.getElementById('citizen-sort')?.value || 'created_at';
    const order = document.getElementById('citizen-order')?.value || 'DESC';
    
    showLoader(true);
    try {
        let url = `/api/citizens?page=${page}&limit=50&sort=${sort}&order=${order}`;
        if (search) url += `&search=${encodeURIComponent(search)}`;
        
        const data = await apiRequest(url);
        const tbody = document.getElementById('citizens-list');
        
        if (!data.data || data.data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center">Нет данных</td></tr>';
            return;
        }
        
        tbody.innerHTML = data.data.map(c => `
            <tr onclick="viewCitizen(${c.id})" style="cursor:pointer">
                <td><strong>${c.full_name}</strong></td>
                <td>${c.nickname}</td>
                <td>${c.passport_number_full || '—'}</td>
                <td>${c.phone || '—'}</td>
                <td>${c.vehicles_count || 0}</td>
                <td>${c.weapons_count || 0}</td>
                <td>${c.is_wanted ? '<span class="badge-danger">В РОЗЫСКЕ</span>' : '<span class="badge-success">Не в розыске</span>'}</td>
                <td><button class="btn-sm" onclick="event.stopPropagation();editCitizen(${c.id})"><i class="fas fa-edit"></i></button></td>
            </tr>
        `).join('');
        
        renderPagination('citizens-pagination', data.pagination, loadCitizens);
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoader(false);
    }
}

const debouncedSearchCitizens = debounce(() => loadCitizens(1), 500);

function viewCitizen(id) {
    showToast(`Просмотр гражданина ID ${id}`, 'info');
    // Можно открыть модальное окно с деталями
}

function showCitizenModal() {
    document.getElementById('modal-title').textContent = 'Добавление гражданина';
    document.getElementById('modal-body').innerHTML = `
        <div class="form-group">
            <label><i class="fas fa-tag"></i> Никнейм (уникальный) *</label>
            <input type="text" id="citizen-nickname" class="form-control" placeholder="Пример: Ivanov23" required>
        </div>
        <div class="form-group">
            <label><i class="fas fa-user"></i> ФИО *</label>
            <input type="text" id="citizen-fullname" class="form-control" placeholder="Иванов Иван Иванович" required>
        </div>
        <div class="form-group">
            <label><i class="fas fa-calendar"></i> Дата рождения *</label>
            <input type="date" id="citizen-birthdate" class="form-control" required>
        </div>
        <div class="form-group">
            <label><i class="fas fa-map-marker-alt"></i> Адрес регистрации</label>
            <input type="text" id="citizen-address" class="form-control" placeholder="г. Провинция, ул. Ленина, д. 1">
        </div>
        <div class="form-group">
            <label><i class="fas fa-phone"></i> Телефон</label>
            <input type="tel" id="citizen-phone" class="form-control" placeholder="+7 (XXX) XXX-XX-XX">
        </div>
    `;
    document.getElementById('modal').classList.add('active');
    document.querySelector('.modal-submit').onclick = createCitizen;
    document.querySelector('.modal-cancel').onclick = () => closeModal();
}

async function createCitizen() {
    const data = {
        nickname: document.getElementById('citizen-nickname').value,
        full_name: document.getElementById('citizen-fullname').value,
        birth_date: document.getElementById('citizen-birthdate').value,
        address_registration: document.getElementById('citizen-address').value,
        phone: document.getElementById('citizen-phone').value
    };
    
    if (!data.nickname || !data.full_name || !data.birth_date) {
        showToast('Заполните обязательные поля', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/citizens', { method: 'POST', body: JSON.stringify(data) });
        closeModal();
        showToast('Гражданин добавлен', 'success');
        loadCitizens();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ========== РОЗЫСК ==========

async function loadWanted(page = 1) {
    const category = document.getElementById('wanted-category-filter')?.value || 'all';
    const priority = document.getElementById('wanted-priority-filter')?.value || 'all';
    
    showLoader(true);
    try {
        let url = `/api/wanted?page=${page}&limit=20`;
        if (category !== 'all') url += `&category=${category}`;
        if (priority !== 'all') url += `&priority=${priority}`;
        
        const data = await apiRequest(url);
        const container = document.getElementById('wanted-list');
        
        if (!data.data || data.data.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-crosshairs"></i><p>Активный розыск отсутствует</p></div>';
            return;
        }
        
        container.innerHTML = data.data.map(w => `
            <div class="wanted-card ${w.category}">
                <div class="wanted-header">
                    <span class="wanted-name">${w.full_name}</span>
                    <span class="wanted-category ${w.category}">${w.category === 'федеральный' ? 'ФЕДЕРАЛЬНЫЙ' : w.category === 'межрегиональный' ? 'МЕЖРЕГИОНАЛЬНЫЙ' : 'МЕСТНЫЙ'}</span>
                </div>
                <div class="wanted-body">
                    <div class="wanted-field">
                        <div class="wanted-field-label">Статья УК</div>
                        <div class="wanted-field-value">${w.crime_article}</div>
                    </div>
                    <div class="wanted-field">
                        <div class="wanted-field-label">Причина розыска</div>
                        <div class="wanted-field-value">${truncate(w.reason, 100)}</div>
                    </div>
                    <div class="wanted-field">
                        <div class="wanted-field-label">Приоритет</div>
                        <div class="wanted-field-value">
                            <span class="wanted-priority ${w.priority === 'особой важности' ? 'priority-high' : w.priority === 'высший' ? 'priority-high' : w.priority === 'средний' ? 'priority-medium' : 'priority-low'}">
                                ${w.priority === 'особой важности' ? 'ОСОБОЙ ВАЖНОСТИ' : w.priority === 'высший' ? 'ВЫСШИЙ' : w.priority === 'средний' ? 'СРЕДНИЙ' : 'НИЗКИЙ'}
                            </span>
                        </div>
                    </div>
                    ${w.reward_amount ? `<div class="wanted-field"><div class="wanted-field-label">Вознаграждение</div><div class="wanted-field-value">${w.reward_amount.toLocaleString()} ₽</div></div>` : ''}
                </div>
                <div class="wanted-footer">
                    <button class="btn-danger btn-sm" onclick="closeWanted(${w.id})">Закрыть розыск</button>
                </div>
            </div>
        `).join('');
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoader(false);
    }
}

function showWantedModal() {
    document.getElementById('modal-title').textContent = 'Объявление в розыск';
    document.getElementById('modal-body').innerHTML = `
        <div class="form-group">
            <label><i class="fas fa-user"></i> ФИО разыскиваемого *</label>
            <input type="text" id="wanted-name" class="form-control" placeholder="Иванов Иван Иванович" required>
        </div>
        <div class="form-group">
            <label><i class="fas fa-gavel"></i> Статья УК *</label>
            <input type="text" id="wanted-article" class="form-control" placeholder="ст. 105 УК РФ" required>
        </div>
        <div class="form-group">
            <label><i class="fas fa-align-left"></i> Причина розыска *</label>
            <textarea id="wanted-reason" class="form-control" rows="3" placeholder="Описание преступления..." required></textarea>
        </div>
        <div class="form-row">
            <div class="form-group half">
                <label>Категория</label>
                <select id="wanted-category" class="form-control">
                    <option value="местный">Местный</option>
                    <option value="межрегиональный">Межрегиональный</option>
                    <option value="федеральный">Федеральный</option>
                </select>
            </div>
            <div class="form-group half">
                <label>Приоритет</label>
                <select id="wanted-priority" class="form-control">
                    <option value="низкий">Низкий</option>
                    <option value="средний">Средний</option>
                    <option value="высший">Высший</option>
                    <option value="особой важности">Особой важности</option>
                </select>
            </div>
        </div>
        <div class="form-group">
            <label><i class="fas fa-ruble-sign"></i> Вознаграждение (опционально)</label>
            <input type="number" id="wanted-reward" class="form-control" placeholder="Сумма в рублях">
        </div>
        <div class="form-group">
            <label><i class="fas fa-exclamation-triangle"></i> Опасность</label>
            <label class="checkbox-label"><input type="checkbox" id="wanted-armed"> Вооружён</label>
            <label class="checkbox-label"><input type="checkbox" id="wanted-dangerous"> Особо опасен</label>
        </div>
    `;
    document.getElementById('modal').classList.add('active');
    document.querySelector('.modal-submit').onclick = createWanted;
}

async function createWanted() {
    const data = {
        full_name: document.getElementById('wanted-name').value,
        crime_article: document.getElementById('wanted-article').value,
        reason: document.getElementById('wanted-reason').value,
        category: document.getElementById('wanted-category').value,
        priority: document.getElementById('wanted-priority').value,
        reward_amount: parseFloat(document.getElementById('wanted-reward').value) || null,
        is_armed: document.getElementById('wanted-armed')?.checked || false,
        is_dangerous: document.getElementById('wanted-dangerous')?.checked || false
    };
    
    if (!data.full_name || !data.crime_article || !data.reason) {
        showToast('Заполните все обязательные поля', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/wanted', { method: 'POST', body: JSON.stringify(data) });
        closeModal();
        showToast('Розыск объявлен', 'success');
        loadWanted();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function closeWanted(id) {
    if (!confirm('Закрыть розыскное дело?')) return;
    try {
        await apiRequest(`/api/wanted/${id}/close`, { 
            method: 'PUT', 
            body: JSON.stringify({ resolution: 'Раскрыто' })
        });
        showToast('Розыск закрыт', 'success');
        loadWanted();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ========== ГИБДД ==========

async function loadVehicles() {
    try {
        const data = await apiRequest('/api/vehicles?limit=100');
        const container = document.getElementById('vehicle-result');
        
        if (!data.data || data.data.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-car"></i><p>Нет зарегистрированных автомобилей</p></div>';
            return;
        }
        
        container.innerHTML = `
            <div class="vehicles-grid">
                ${data.data.map(v => `
                    <div class="vehicle-card">
                        <div class="vehicle-plate">${v.plate_number}</div>
                        <div class="vehicle-info">
                            <div class="vehicle-model">${v.brand} ${v.model}</div>
                            <div class="vehicle-details">${v.color}, ${v.year || 'год не указан'}</div>
                            <div class="vehicle-owner">Владелец: ${v.owner_name || 'Неизвестен'}</div>
                        </div>
                        <div class="vehicle-status">
                            ${v.is_stolen ? '<span class="badge-danger">В УГОНЕ</span>' : '<span class="badge-success">Не в угоне</span>'}
                        </div>
                        <div class="vehicle-actions">
                            <button class="btn-sm" onclick="viewVehicle(${v.id})"><i class="fas fa-eye"></i></button>
                            ${!v.is_stolen ? `<button class="btn-danger btn-sm" onclick="reportStolen(${v.id})"><i class="fas fa-car-crash"></i></button>` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function searchVehicles() {
    const query = document.getElementById('vehicle-search').value;
    if (!query || query.length < 2) {
        loadVehicles();
        return;
    }
    
    try {
        const data = await apiRequest(`/api/vehicles?plate=${encodeURIComponent(query)}`);
        const container = document.getElementById('vehicle-result');
        
        if (!data.data || data.data.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-car"></i><p>Автомобили не найдены</p></div>';
            return;
        }
        
        container.innerHTML = `
            <div class="vehicles-grid">
                ${data.data.map(v => `
                    <div class="vehicle-card">
                        <div class="vehicle-plate">${v.plate_number}</div>
                        <div class="vehicle-info">
                            <div class="vehicle-model">${v.brand} ${v.model}</div>
                            <div class="vehicle-details">${v.color}, ${v.year || 'год не указан'}</div>
                            <div class="vehicle-owner">Владелец: ${v.owner_name || 'Неизвестен'}</div>
                        </div>
                        <div class="vehicle-status">
                            ${v.is_stolen ? '<span class="badge-danger">В УГОНЕ</span>' : '<span class="badge-success">Не в угоне</span>'}
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function showVehicleModal() {
    document.getElementById('modal-title').textContent = 'Регистрация автомобиля';
    document.getElementById('modal-body').innerHTML = `
        <div class="form-group">
            <label><i class="fas fa-id-card"></i> Госномер *</label>
            <input type="text" id="vehicle-plate" class="form-control" placeholder="А123ВС77" required>
        </div>
        <div class="form-row">
            <div class="form-group half">
                <label>Марка *</label>
                <input type="text" id="vehicle-brand" class="form-control" placeholder="Toyota" required>
            </div>
            <div class="form-group half">
                <label>Модель *</label>
                <input type="text" id="vehicle-model" class="form-control" placeholder="Camry" required>
            </div>
        </div>
        <div class="form-row">
            <div class="form-group half">
                <label>Цвет *</label>
                <input type="text" id="vehicle-color" class="form-control" placeholder="Белый" required>
            </div>
            <div class="form-group half">
                <label>Год выпуска</label>
                <input type="number" id="vehicle-year" class="form-control" placeholder="2020">
            </div>
        </div>
        <div class="form-group">
            <label><i class="fas fa-barcode"></i> VIN</label>
            <input type="text" id="vehicle-vin" class="form-control" placeholder="VIN код">
        </div>
    `;
    document.getElementById('modal').classList.add('active');
    document.querySelector('.modal-submit').onclick = createVehicle;
}

async function createVehicle() {
    const data = {
        plate_number: document.getElementById('vehicle-plate').value,
        brand: document.getElementById('vehicle-brand').value,
        model: document.getElementById('vehicle-model').value,
        color: document.getElementById('vehicle-color').value,
        year: parseInt(document.getElementById('vehicle-year').value) || null,
        vin: document.getElementById('vehicle-vin').value || null
    };
    
    if (!data.plate_number || !data.brand || !data.model || !data.color) {
        showToast('Заполните обязательные поля', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/vehicles', { method: 'POST', body: JSON.stringify(data) });
        closeModal();
        showToast('Автомобиль зарегистрирован', 'success');
        loadVehicles();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function reportStolen(id) {
    if (!confirm('Объявить автомобиль в угон?')) return;
    try {
        await apiRequest(`/api/vehicles/${id}/stolen`, { method: 'POST', body: JSON.stringify({ description: 'Угон' }) });
        showToast('Автомобиль объявлен в угон', 'warning');
        loadVehicles();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ========== ОРУЖИЕ ==========

async function loadWeapons() {
    try {
        const data = await apiRequest('/api/weapons?limit=100');
        const container = document.getElementById('weapons-list');
        
        if (!data.data || data.data.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-gun"></i><p>Нет зарегистрированного оружия</p></div>';
            return;
        }
        
        container.innerHTML = `
            <table class="data-table">
                <thead><tr><th>Тип</th><th>Модель</th><th>Серийный номер</th><th>Калибр</th><th>Владелец</th><th>Лицензия</th></tr></thead>
                <tbody>
                    ${data.data.map(w => `
                        <tr><td>${w.weapon_type}</td><td>${w.model}</td><td>${w.serial_number}</td><td>${w.caliber || '—'}</td><td>${w.owner_name || 'Неизвестен'}</td><td>${w.license_number || '—'}</td></tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function searchWeapons() {
    const query = document.getElementById('weapon-search').value;
    if (!query || query.length < 2) {
        loadWeapons();
        return;
    }
    
    try {
        const data = await apiRequest(`/api/weapons?serial=${encodeURIComponent(query)}`);
        const container = document.getElementById('weapons-list');
        
        if (!data.data || data.data.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-gun"></i><p>Оружие не найдено</p></div>';
            return;
        }
        
        container.innerHTML = `
            <table class="data-table">
                <thead><tr><th>Тип</th><th>Модель</th><th>Серийный номер</th><th>Калибр</th><th>Владелец</th><th>Лицензия</th></tr></thead>
                <tbody>
                    ${data.data.map(w => `
                        <tr><td>${w.weapon_type}</td><td>${w.model}</td><td>${w.serial_number}</td><td>${w.caliber || '—'}</td><td>${w.owner_name || 'Неизвестен'}</td><td>${w.license_number || '—'}</td></tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function showWeaponModal() {
    document.getElementById('modal-title').textContent = 'Регистрация оружия';
    document.getElementById('modal-body').innerHTML = `
        <div class="form-group">
            <label><i class="fas fa-barcode"></i> Серийный номер *</label>
            <input type="text" id="weapon-serial" class="form-control" required>
        </div>
        <div class="form-row">
            <div class="form-group half">
                <label>Тип оружия *</label>
                <select id="weapon-type" class="form-control">
                    <option value="огнестрельное">Огнестрельное</option>
                    <option value="травматическое">Травматическое</option>
                    <option value="газовое">Газовое</option>
                    <option value="холодное">Холодное</option>
                    <option value="пневматическое">Пневматическое</option>
                </select>
            </div>
            <div class="form-group half">
                <label>Модель *</label>
                <input type="text" id="weapon-model" class="form-control" required>
            </div>
        </div>
        <div class="form-group">
            <label>Калибр</label>
            <input type="text" id="weapon-caliber" class="form-control" placeholder="9x18, 7.62x39 и т.д.">
        </div>
    `;
    document.getElementById('modal').classList.add('active');
    document.querySelector('.modal-submit').onclick = createWeapon;
}

async function createWeapon() {
    const data = {
        serial_number: document.getElementById('weapon-serial').value,
        weapon_type: document.getElementById('weapon-type').value,
        model: document.getElementById('weapon-model').value,
        caliber: document.getElementById('weapon-caliber').value || null
    };
    
    if (!data.serial_number || !data.weapon_type || !data.model) {
        showToast('Заполните обязательные поля', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/weapons', { method: 'POST', body: JSON.stringify(data) });
        closeModal();
        showToast('Оружие зарегистрировано', 'success');
        loadWeapons();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ========== КУСП ==========

async function loadIncidents(page = 1) {
    const status = document.getElementById('incident-status-filter')?.value || 'all';
    const priority = document.getElementById('incident-priority-filter')?.value || 'all';
    const dateFrom = document.getElementById('incident-date-from')?.value || '';
    const dateTo = document.getElementById('incident-date-to')?.value || '';
    
    showLoader(true);
    try {
        let url = `/api/incidents?page=${page}&limit=20`;
        if (status !== 'all') url += `&status=${status}`;
        if (priority !== 'all') url += `&priority=${priority}`;
        if (dateFrom) url += `&from_date=${dateFrom}`;
        if (dateTo) url += `&to_date=${dateTo}`;
        
        const data = await apiRequest(url);
        const container = document.getElementById('incidents-list');
        
        if (!data.data || data.data.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-folder-open"></i><p>Нет происшествий</p></div>';
            return;
        }
        
        container.innerHTML = data.data.map(i => {
            const priorityClass = i.priority === 'Высший' ? 'priority-red' : i.priority === 'Средний' ? 'priority-orange' : 'priority-green';
            const statusClass = i.status === 'Зарегистрировано' ? 'status-registered' : i.status === 'В работе' ? 'status-work' : 'status-closed';
            
            return `
                <div class="incident-item">
                    <div class="incident-header" onclick="toggleIncident(${i.id})">
                        <div>
                            <span class="incident-number">${i.kusp_number}</span>
                            <span class="incident-priority ${priorityClass}">${i.priority}</span>
                            <span class="incident-status ${statusClass}">${i.status}</span>
                        </div>
                        <div class="incident-date">${formatDateShort(i.created_at)}</div>
                    </div>
                    <div class="incident-body" id="incident-body-${i.id}" style="display:none">
                        <div class="incident-address"><i class="fas fa-map-marker-alt"></i> ${i.address}</div>
                        <div class="incident-description">${i.description}</div>
                        <div class="incident-footer">
                            <span><i class="fas fa-user"></i> Назначен: ${i.assigned_to_name || 'Не назначен'}</span>
                            <span><i class="fas fa-user-check"></i> Создал: ${i.created_by_name}</span>
                            ${i.status !== 'Закрыто' ? `
                                <select onchange="updateIncidentStatus(${i.id}, this.value)" class="form-control-sm">
                                    <option value="Зарегистрировано" ${i.status === 'Зарегистрировано' ? 'selected' : ''}>Зарегистрировано</option>
                                    <option value="В работе" ${i.status === 'В работе' ? 'selected' : ''}>В работе</option>
                                    <option value="На контроле" ${i.status === 'На контроле' ? 'selected' : ''}>На контроле</option>
                                    <option value="Закрыто" ${i.status === 'Закрыто' ? 'selected' : ''}>Закрыто</option>
                                </select>
                            ` : ''}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        
        renderPagination('incidents-pagination', data.pagination, loadIncidents);
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoader(false);
    }
}

function toggleIncident(id) {
    const body = document.getElementById(`incident-body-${id}`);
    if (body) {
        body.style.display = body.style.display === 'none' ? 'block' : 'none';
    }
}

async function updateIncidentStatus(id, status) {
    try {
        await apiRequest(`/api/incidents/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
        showToast('Статус обновлен', 'success');
        loadIncidents();
        if (map) loadMapMarkers();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function showIncidentModal() {
    document.getElementById('modal-title').textContent = 'Создание заявки КУСП';
    document.getElementById('modal-body').innerHTML = `
        <div class="form-group">
            <label>Тип происшествия *</label>
            <input type="text" id="incident-type" class="form-control" placeholder="Кража, ДТП, Драка..." required>
        </div>
        <div class="form-group">
            <label>Адрес *</label>
            <input type="text" id="incident-address" class="form-control" placeholder="г. Провинция, ул. Ленина, д. 1" required>
        </div>
        <div class="form-row">
            <div class="form-group half">
                <label>Широта</label>
                <input type="text" id="incident-lat" class="form-control" placeholder="59.9343">
            </div>
            <div class="form-group half">
                <label>Долгота</label>
                <input type="text" id="incident-lng" class="form-control" placeholder="30.3351">
            </div>
        </div>
        <div class="form-group">
            <label>Описание *</label>
            <textarea id="incident-description" class="form-control" rows="4" placeholder="Подробное описание происшествия..." required></textarea>
        </div>
        <div class="form-row">
            <div class="form-group half">
                <label>Приоритет *</label>
                <select id="incident-priority" class="form-control">
                    <option value="Низкий">Низкий</option>
                    <option value="Средний">Средний</option>
                    <option value="Высший">Высший</option>
                </select>
            </div>
            <div class="form-group half">
                <label>Назначить сотруднику</label>
                <select id="incident-assigned" class="form-control">
                    <option value="">Не назначать</option>
                </select>
            </div>
        </div>
    `;
    loadUsersForSelect();
    document.getElementById('modal').classList.add('active');
    document.querySelector('.modal-submit').onclick = createIncident;
}

async function loadUsersForSelect() {
    try {
        const users = await apiRequest('/api/admin/users');
        const select = document.getElementById('incident-assigned');
        if (select) {
            select.innerHTML += users.map(u => `<option value="${u.id}">${u.full_name} (${u.role})</option>`).join('');
        }
    } catch (err) {
        console.error('Failed to load users', err);
    }
}

async function createIncident() {
    const data = {
        incident_type: document.getElementById('incident-type').value,
        address: document.getElementById('incident-address').value,
        latitude: parseFloat(document.getElementById('incident-lat').value) || null,
        longitude: parseFloat(document.getElementById('incident-lng').value) || null,
        description: document.getElementById('incident-description').value,
        priority: document.getElementById('incident-priority').value,
        assigned_to: parseInt(document.getElementById('incident-assigned').value) || null
    };
    
    if (!data.incident_type || !data.address || !data.description) {
        showToast('Заполните обязательные поля', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/incidents', { method: 'POST', body: JSON.stringify(data) });
        closeModal();
        showToast('Заявка создана', 'success');
        loadIncidents();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function exportIncidents() {
    showToast('Экспорт данных в разработке', 'info');
}

// ========== КАРТА ==========

function initMap() {
    if (map) map.remove();
    
    map = L.map('map').setView([59.9343, 30.3351], 12);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
        subdomains: 'abcd',
        maxZoom: 19
    }).addTo(map);
    
    mapMarkers = L.layerGroup().addTo(map);
    loadMapMarkers();
}

async function loadMapMarkers() {
    if (!mapMarkers) return;
    mapMarkers.clearLayers();
    
    try {
        const incidents = await apiRequest('/api/map-markers');
        const bounds = [];
        
        incidents.forEach(incident => {
            if (incident.latitude && incident.longitude) {
                addMapMarker(incident);
                bounds.push([incident.latitude, incident.longitude]);
            }
        });
        
        if (bounds.length > 0) {
            map.fitBounds(bounds);
        }
        
        const listContainer = document.getElementById('map-incidents-list');
        if (listContainer) {
            listContainer.innerHTML = incidents.map(i => `
                <div class="incident-list-item" onclick="centerMapOnIncident(${i.latitude}, ${i.longitude})">
                    <div class="incident-list-info">
                        <div class="incident-list-number">${i.kusp_number}</div>
                        <div class="incident-list-address">${truncate(i.address, 40)}</div>
                    </div>
                    <div class="incident-list-marker marker-${i.priority === 'Высший' ? 'red' : i.priority === 'Средний' ? 'orange' : 'green'}"></div>
                </div>
            `).join('');
        }
    } catch (err) {
        console.error('Map markers error:', err);
    }
}

function addMapMarker(incident) {
    const color = incident.priority === 'Высший' ? 'red' : incident.priority === 'Средний' ? 'orange' : 'green';
    
    const marker = L.circleMarker([incident.latitude, incident.longitude], {
        radius: 10,
        fillColor: color,
        color: '#fff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.8
    }).addTo(mapMarkers);
    
    marker.bindPopup(`
        <b>${incident.kusp_number}</b><br>
        <b>${incident.incident_type}</b><br>
        ${incident.address}<br>
        <b>Приоритет:</b> ${incident.priority}<br>
        <b>Статус:</b> ${incident.status}<br>
        <button onclick="viewIncident(${incident.id})">Подробнее</button>
    `);
}

function centerMapOnIncident(lat, lng) {
    if (map && lat && lng) {
        map.setView([lat, lng], 15);
    }
}

function viewIncident(id) {
    showTab('incidents');
    showToast(`Просмотр происшествия #${id}`, 'info');
}

// ========== ДЕЖУРНАЯ СМЕНА ==========

async function loadDutyStatus() {
    try {
        const active = await apiRequest('/api/duty/active');
        const statusDiv = document.getElementById('duty-status');
        const formDiv = document.getElementById('duty-form');
        
        if (active) {
            statusDiv.innerHTML = `
                <div class="duty-info">
                    <div class="duty-row"><strong>Дежурный:</strong> ${active.full_name}</div>
                    <div class="duty-row"><strong>Server ID:</strong> ${active.server_id}</div>
                    <div class="duty-row"><strong>Начало смены:</strong> ${formatDate(active.started_at)}</div>
                    <div class="duty-row"><strong>Смена:</strong> ${active.shift_type || 'суточная'}</div>
                    ${currentUser.role === 'Дежурный' ? `<button class="btn-danger" onclick="endDuty()">Завершить смену</button>` : ''}
                </div>
            `;
            formDiv.style.display = 'none';
        } else {
            statusDiv.innerHTML = '<div class="empty-state"><i class="fas fa-clock"></i><p>Нет активной дежурной смены</p></div>';
            if (currentUser.role === 'Дежурный') {
                formDiv.style.display = 'block';
            }
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function startDuty() {
    const serverId = document.getElementById('server-id').value;
    const shiftType = document.getElementById('shift-type')?.value || 'суточная';
    
    if (!serverId) {
        showToast('Введите Server ID', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/duty/start', { method: 'POST', body: JSON.stringify({ server_id: serverId, shift_type: shiftType }) });
        showToast('Смена начата', 'success');
        loadDutyStatus();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function endDuty() {
    if (!confirm('Завершить дежурную смену?')) return;
    try {
        await apiRequest('/api/duty/end', { method: 'POST' });
        showToast('Смена завершена', 'success');
        loadDutyStatus();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ========== СЭД ==========

async function loadDocuments(page = 1) {
    const status = document.getElementById('doc-status-filter')?.value || 'all';
    
    try {
        let url = `/api/documents?page=${page}&limit=20`;
        if (status !== 'all') url += `&status=${status}`;
        
        const data = await apiRequest(url);
        const container = document.getElementById('documents-list');
        
        if (!data.data || data.data.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-file-alt"></i><p>Нет документов</p></div>';
            return;
        }
        
        container.innerHTML = `
            <table class="data-table">
                <thead><tr><th>№</th><th>Тип</th><th>Название</th><th>Статус</th><th>Создан</th><th></th></tr></thead>
                <tbody>
                    ${data.data.map(d => `
                        <tr><td>${d.doc_number}</td><td>${d.doc_type}</td><td>${truncate(d.title, 40)}</td><td><span class="status-badge ${d.status === 'Подписан' ? 'status-success' : 'status-draft'}">${d.status}</span></td><td>${formatDateShort(d.created_at)}</td><td><button class="btn-sm" onclick="viewDocument(${d.id})"><i class="fas fa-eye"></i></button> ${d.status === 'Черновик' ? `<button class="btn-sm" onclick="signDocument(${d.id})"><i class="fas fa-signature"></i></button>` : ''}</td></tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function showDocumentModal() {
    document.getElementById('modal-title').textContent = 'Создание документа';
    document.getElementById('modal-body').innerHTML = `
        <div class="form-group">
            <label>Тип документа *</label>
            <select id="doc-type" class="form-control">
                <option value="Приказ">Приказ</option>
                <option value="Распоряжение">Распоряжение</option>
                <option value="Постановление">Постановление</option>
                <option value="Рапорт">Рапорт</option>
                <option value="Докладная">Докладная</option>
            </select>
        </div>
        <div class="form-group">
            <label>Заголовок *</label>
            <input type="text" id="doc-title" class="form-control" required>
        </div>
        <div class="form-group">
            <label>Содержание *</label>
            <textarea id="doc-content" class="form-control" rows="8" required></textarea>
        </div>
    `;
    document.getElementById('modal').classList.add('active');
    document.querySelector('.modal-submit').onclick = createDocument;
}

async function createDocument() {
    const data = {
        doc_type: document.getElementById('doc-type').value,
        title: document.getElementById('doc-title').value,
        content: document.getElementById('doc-content').value
    };
    
    if (!data.title || !data.content) {
        showToast('Заполните заголовок и содержание', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/documents', { method: 'POST', body: JSON.stringify(data) });
        closeModal();
        showToast('Документ создан', 'success');
        loadDocuments();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function signDocument(id) {
    try {
        await apiRequest(`/api/documents/${id}/sign`, { method: 'PUT' });
        showToast('Документ подписан', 'success');
        loadDocuments();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ========== МОСТ ==========

async function loadReports(type = 'inbox') {
    try {
        const data = await apiRequest('/api/reports');
        const container = document.getElementById('reports-list');
        const filtered = type === 'inbox' ? data.filter(r => r.recipient_id === currentUser.id) : data.filter(r => r.sender_id === currentUser.id);
        
        if (filtered.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-chart-line"></i><p>Нет отчётов</p></div>';
            return;
        }
        
        container.innerHTML = filtered.map(r => `
            <div class="report-item ${r.status === 'Новый' ? 'unread' : ''}" onclick="viewReport(${r.id})">
                <div class="report-header">
                    <span class="report-number">${r.report_number}</span>
                    <span class="report-type">${r.report_type}</span>
                    <span class="report-status">${r.status}</span>
                </div>
                <div class="report-content">${truncate(r.content, 100)}</div>
                <div class="report-footer">
                    <span><i class="fas fa-calendar"></i> ${formatDateShort(r.created_at)}</span>
                    <span><i class="fas fa-user"></i> ${r.sender_name || 'Неизвестно'}</span>
                </div>
            </div>
        `).join('');
        
        document.querySelectorAll('[data-reports]').forEach(btn => {
            btn.onclick = () => {
                document.querySelectorAll('[data-reports]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                loadReports(btn.dataset.reports);
            };
        });
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function showReportModal() {
    document.getElementById('modal-title').textContent = 'Создание отчёта';
    document.getElementById('modal-body').innerHTML = `
        <div class="form-group">
            <label>Тип отчёта *</label>
            <input type="text" id="report-type" class="form-control" placeholder="Оперативная сводка, Аналитическая записка..." required>
        </div>
        <div class="form-group">
            <label>Получатель *</label>
            <select id="report-recipient" class="form-control"></select>
        </div>
        <div class="form-group">
            <label>Содержание *</label>
            <textarea id="report-content" class="form-control" rows="10" required></textarea>
        </div>
    `;
    loadUsersForReport();
    document.getElementById('modal').classList.add('active');
    document.querySelector('.modal-submit').onclick = createReport;
}

async function loadUsersForReport() {
    try {
        const users = await apiRequest('/api/admin/users');
        const select = document.getElementById('report-recipient');
        select.innerHTML = users.filter(u => u.id !== currentUser.id).map(u => `<option value="${u.id}">${u.full_name} (${u.role})</option>`).join('');
    } catch (err) {
        console.error('Failed to load users', err);
    }
}

async function createReport() {
    const data = {
        report_type: document.getElementById('report-type').value,
        content: document.getElementById('report-content').value,
        recipient_id: parseInt(document.getElementById('report-recipient').value)
    };
    
    if (!data.report_type || !data.content || !data.recipient_id) {
        showToast('Заполните все поля', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/reports', { method: 'POST', body: JSON.stringify(data) });
        closeModal();
        showToast('Отчёт отправлен', 'success');
        loadReports('outbox');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ========== СПГУ ==========

async function loadApplications(page = 1) {
    const status = document.getElementById('app-status-filter')?.value || 'all';
    
    try {
        let url = `/api/applications?page=${page}&limit=20`;
        if (status !== 'all') url += `&status=${status}`;
        
        const data = await apiRequest(url);
        const container = document.getElementById('applications-list');
        
        if (!data || data.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-file-signature"></i><p>Нет заявлений</p></div>';
            return;
        }
        
        container.innerHTML = data.map(a => `
            <div class="application-item">
                <div class="application-header">
                    <span class="application-number">${a.application_number}</span>
                    <span class="application-status status-${a.status === 'Исполнено' ? 'success' : a.status === 'В работе' ? 'work' : 'new'}">${a.status}</span>
                </div>
                <div class="application-body">
                    <div class="application-applicant">${a.applicant_full_name}</div>
                    <div class="application-type">${a.application_type}</div>
                    <div class="application-description">${truncate(a.description, 100)}</div>
                </div>
                <div class="application-footer">
                    <span><i class="fas fa-calendar"></i> ${formatDateShort(a.created_at)}</span>
                    ${a.status !== 'Исполнено' && a.status !== 'Отказано' ? `<button class="btn-sm" onclick="updateApplicationStatus(${a.id})">Изменить статус</button>` : ''}
                </div>
            </div>
        `).join('');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function showApplicationModal() {
    document.getElementById('modal-title').textContent = 'Новое заявление';
    document.getElementById('modal-body').innerHTML = `
        <div class="form-group">
            <label>Никнейм заявителя *</label>
            <input type="text" id="app-nickname" class="form-control" placeholder="Никнейм гражданина" required>
        </div>
        <div class="form-group">
            <label>ФИО заявителя (если нет в базе)</label>
            <input type="text" id="app-fullname" class="form-control" placeholder="Иванов Иван Иванович">
        </div>
        <div class="form-group">
            <label>Тип заявления *</label>
            <input type="text" id="app-type" class="form-control" placeholder="Заявление о преступлении, Жалоба..." required>
        </div>
        <div class="form-group">
            <label>Описание *</label>
            <textarea id="app-description" class="form-control" rows="5" required></textarea>
        </div>
    `;
    document.getElementById('modal').classList.add('active');
    document.querySelector('.modal-submit').onclick = createApplication;
}

async function createApplication() {
    const data = {
        citizen_nickname: document.getElementById('app-nickname').value,
        citizen_full_name: document.getElementById('app-fullname').value,
        application_type: document.getElementById('app-type').value,
        description: document.getElementById('app-description').value
    };
    
    if (!data.citizen_nickname || !data.application_type || !data.description) {
        showToast('Заполните обязательные поля', 'warning');
        return;
    }
    
    try {
        await apiRequest('/api/applications', { method: 'POST', body: JSON.stringify(data) });
        closeModal();
        showToast('Заявление принято', 'success');
        loadApplications();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ========== УВЕДОМЛЕНИЯ ==========

async function loadNotifications() {
    try {
        const data = await apiRequest('/api/notifications?limit=10');
        const unreadCount = data.filter(n => !n.is_read).length;
        document.getElementById('notif-badge').textContent = unreadCount;
    } catch (err) {
        console.error('Notifications error:', err);
    }
}

function updateNotificationsBadge() {
    loadNotifications();
}

document.getElementById('notifications-btn').onclick = async () => {
    try {
        const notifications = await apiRequest('/api/notifications?limit=50');
        document.getElementById('modal-title').textContent = 'Уведомления';
        document.getElementById('modal-body').innerHTML = `
            <div style="max-height: 500px; overflow-y: auto;">
                ${notifications.length === 0 ? '<div class="empty-state"><i class="fas fa-bell-slash"></i><p>Нет уведомлений</p></div>' : 
                    notifications.map(n => `
                        <div class="notification-item ${!n.is_read ? 'unread' : ''}" onclick="markNotificationRead(${n.id})">
                            <div class="notification-header">
                                <span class="notification-title">${n.title}</span>
                                <span class="notification-date">${formatDateShort(n.created_at)}</span>
                            </div>
                            <div class="notification-message">${n.message}</div>
                        </div>
                    `).join('')
                }
                ${notifications.length > 0 ? '<button class="btn-secondary" style="margin-top:15px;width:100%" onclick="markAllRead()">Прочитать все</button>' : ''}
            </div>
        `;
        document.getElementById('modal').classList.add('active');
        document.querySelector('.modal-cancel').onclick = closeModal;
        document.querySelector('.modal-submit').style.display = 'none';
    } catch (err) {
        showToast(err.message, 'error');
    }
};

async function markNotificationRead(id) {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PUT' });
    loadNotifications();
}

async function markAllRead() {
    await apiRequest('/api/notifications/read-all', { method: 'PUT' });
    loadNotifications();
    document.getElementById('notifications-btn').click();
}

// ========== АНАЛИТИКА ==========

async function loadAnalytics() {
    if (currentUser.role !== 'Начальник УМВД') {
        document.getElementById('analytics-summary').innerHTML = '<div class="empty-state"><i class="fas fa-lock"></i><p>Доступно только начальнику УМВД</p></div>';
        return;
    }
    
    try {
        const data = await apiRequest('/api/analytics/dashboard');
        document.getElementById('analytics-summary').innerHTML = `
            <div class="stats-grid">
                <div class="stat-card"><div class="stat-value">${data.active_incidents}</div><div class="stat-label">Активных КУСП</div></div>
                <div class="stat-card"><div class="stat-value">${data.wanted_active}</div><div class="stat-label">В розыске</div></div>
                <div class="stat-card"><div class="stat-value">${data.clearance_rate}%</div><div class="stat-label">Раскрываемость</div></div>
                <div class="stat-card"><div class="stat-value">${data.avg_response_hours}</div><div class="stat-label">Ср. время реакции (ч)</div></div>
            </div>
        `;
        
        document.getElementById('analytics-officers').innerHTML = '<div class="empty-state"><i class="fas fa-chart-line"></i><p>Загрузка данных о сотрудниках...</p></div>';
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function exportAnalytics() {
    showToast('Экспорт аналитики в разработке', 'info');
}

async function loadStatistics() {
    document.getElementById('dept-stats').innerHTML = '<div class="empty-state"><i class="fas fa-chart-bar"></i><p>Загрузка статистики...</p></div>';
}

// ========== ОБЩИЕ ФУНКЦИИ ==========

function renderPagination(containerId, pagination, loadFunction) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    if (!pagination || pagination.pages <= 1) {
        container.innerHTML = '';
        return;
    }
    
    let html = '';
    html += `<button ${pagination.page === 1 ? 'disabled' : ''} onclick="${loadFunction.name}(${pagination.page - 1})">&laquo;</button>`;
    
    for (let i = 1; i <= Math.min(pagination.pages, 10); i++) {
        html += `<button class="${i === pagination.page ? 'active' : ''}" onclick="${loadFunction.name}(${i})">${i}</button>`;
    }
    
    if (pagination.pages > 10) {
        html += `<span>...</span>`;
        html += `<button onclick="${loadFunction.name}(${pagination.pages})">${pagination.pages}</button>`;
    }
    
    html += `<button ${pagination.page === pagination.pages ? 'disabled' : ''} onclick="${loadFunction.name}(${pagination.page + 1})">&raquo;</button>`;
    
    container.innerHTML = html;
}

function closeModal() {
    document.getElementById('modal').classList.remove('active');
}

// ========== ИНИЦИАЛИЗАЦИЯ ==========

if (localStorage.getItem('token')) {
    fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    })
    .then(res => res.ok ? res.json() : Promise.reject())
    .then(user => {
        currentUser = user;
        initSocket();
        loadMainInterface();
        document.getElementById('login-screen').classList.remove('active');
        document.getElementById('main-screen').classList.add('active');
    })
    .catch(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('refresh_token');
    });
}

window.closeModal = closeModal;
window.viewCitizen = viewCitizen;
window.viewIncident = viewIncident;
window.closeWanted = closeWanted;
window.updateIncidentStatus = updateIncidentStatus;
window.reportStolen = reportStolen;
window.signDocument = signDocument;
window.markNotificationRead = markNotificationRead;
window.markAllRead = markAllRead;
window.startDuty = startDuty;
window.endDuty = endDuty;
window.loadCitizens = loadCitizens;
window.loadIncidents = loadIncidents;
window.loadWanted = loadWanted;
window.searchVehicles = searchVehicles;
window.searchWeapons = searchWeapons;
window.debouncedSearchCitizens = debouncedSearchCitizens;
window.centerMapOnIncident = centerMapOnIncident;