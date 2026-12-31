(() => {
  const panel = $('#admin-panel');
  const search = $('#admin-search');
  const list = $('#admin-users');
  const status = $('#admin-status');
  const info = $('#admin-info');
  const form = $('#admin-form');
  const input = $('#admin-balance');
  const refresh = $('#admin-refresh');
  const base = '/api/admin/users';
  let users = [];
  let selected = null;
  let revision = 0;
  let saving = false;

  function element(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  }
  function date(value) {
    return value ? new Date(value).toLocaleString('uk-UA', {dateStyle:'short', timeStyle:'short'}) : '—';
  }
  function report(message = '', error = false) {
    status.textContent = message;
    status.classList.toggle('admin-error', error);
  }
  async function request(url, options) {
    const response = await fetch(url, options);
    const result = await response.json();
    if ([401,403].includes(response.status)) {
      panel.close();
      $('#open-admin').hidden = true;
      notify(result.error);
    }
    if (!response.ok) throw Object.assign(new Error(result.error || 'Спробуй ще раз.'), {status: response.status});
    return result;
  }

  function renderList() {
    const term = search.value.trim().toLocaleLowerCase('uk');
    const matches = users.filter(user => user.steamId.includes(term) || user.playerName.toLocaleLowerCase('uk').includes(term));
    $('#admin-count').textContent = term ? matches.length + ' / ' + users.length : users.length;
    list.replaceChildren();
    for (const user of matches) {
      const row = element('button', '');
      row.dataset.id = user.steamId;
      row.setAttribute('aria-pressed', String(selected?.steamId === user.steamId));
      row.append(element('strong', user.playerName || 'Без ніка'), element('b',formatUAH(user.balance)), element('small',user.steamId));
      list.append(row);
    }
    if (!matches.length) list.append(element('p',term ? 'Збігів немає' : 'Гравців поки немає'));
    return matches;
  }

  function showHistory(user) {
    const orders = $('#admin-orders');
    const log = $('#admin-log');
    orders.replaceChildren();
    log.replaceChildren();
    for (const event of user.history) {
      const entry = element('article','');
      if (event.type === 'purchase') {
        entry.append(element('strong',formatUAH(event.total)), element('small',date(event.createdAt)+' · '+event.playerName));
        for (const item of event.items) {
          const label = item.partName ? item.model+' · '+item.partName : item.name;
          entry.append(element('p', label+' × '+item.quantity+' · '+formatUAH(item.price * item.quantity)));
          if (item.delivery) entry.append(element('small',globalThis.fallenlandCatalog.methods[item.delivery]));
          if (item.location) entry.append(element('small','Місце встановлення — '+item.location));
        }
        orders.append(entry);
      } else {
        const author = event.type === 'admin' ? 'Адмін '+event.adminId : 'Тестове поповнення';
        entry.append(element('strong',formatUAH(event.before)+' → '+formatUAH(event.after)),
          element('small',date(event.createdAt)),element('p',author));
        log.append(entry);
      }
    }
    for (const item of user.legacy) {
      const entry = element('article','');
      entry.append(element('small',date(item.createdAt)+' · архів, без ціни'),element('p',item.name));
      orders.append(entry);
    }
    if (!orders.children.length) orders.append(element('p','Збережених покупок немає.'));
    if (!log.children.length) log.append(element('p','Поповнень і ручних змін ще не було.'));
  }

  function showUser(user) {
    selected = user;
    const row = users.find(u => u.steamId === user.steamId);
    if (row) Object.assign(row, {balance:user.balance, playerName:user.playerName, version:user.version});
    renderList();
    $('#admin-name').textContent = user.playerName || 'Без ніка';
    $('#admin-id').textContent = user.steamId;
    $('#admin-current').textContent = formatUAH(user.balance);
    $('#admin-dates').textContent = 'Реєстрація '+date(user.createdAt)+' · Останній вхід '+date(user.lastLoginAt);
    input.value = '';
    $('#admin-change').textContent = '';
    showHistory(user);
    info.hidden = false;
    $('#admin-profile').scrollTop = 0;
    if (user.steamId === currentUser?.steamId && user.version >= currentUser.version) {
      balance = currentUser.balance = user.balance;
      currentUser.version = user.version;
      renderCart();
    }
  }

  async function choose(id, message = '') {
    const token = ++revision;
    selected = null;
    info.hidden = true;
    report('Завантажую профіль…');
    try {
      const user = await request(base+'/'+id);
      if (revision !== token) return;
      showUser(user);
      report(message);
    } catch (error) {
      if (revision === token) report(error.message,true);
    }
  }

  async function loadUsers() {
    const token = ++revision;
    const activeId = selected?.steamId;
    info.hidden = true;
    report('Завантажую гравців…');
    list.replaceChildren();
    search.disabled = true;
    try {
      const result = await request(base);
      if (token !== revision) return;
      users = result.users.sort((a,b) => (a.playerName || a.steamId).localeCompare(b.playerName || b.steamId,'uk'));
      search.disabled = false;
      const matches = renderList();
      const first = matches.find(u => u.steamId === activeId) || matches[0];
      if (first) choose(first.steamId);
      else report('Немає гравців для перегляду.');
      if (!activeId) search.focus();
    } catch (error) {
      if (revision === token) report(error.message,true);
    }
  }

  search.oninput = () => {
    const matches = renderList();
    if (!matches.some(user => user.steamId === selected?.steamId)) {
      ++revision;
      selected = null;
      info.hidden = true;
      if (matches.length === 1) choose(matches[0].steamId);
      else report(matches.length ? 'Обери гравця зі списку.' : 'Спробуй інший нік або SteamID.');
    }
  };
  list.onclick = event => {
    const button = event.target.closest('button');
    if (button && !saving) choose(button.dataset.id);
  };
  input.oninput = () => {
    const delta = input.valueAsNumber - selected.balance;
    $('#admin-change').textContent = input.validity.valid ?
      delta === 0 ? 'Сума не зміниться' : (delta > 0 ? 'Зарахувати ' : 'Списати ')+formatUAH(Math.abs(delta)) : '';
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!selected || saving) return;
    const amount = input.valueAsNumber;
    const {steamId, version} = selected;
    if (amount === selected.balance) return report('Сума не змінилась.');
    const token = ++revision;
    saving = true;
    form.inert = list.inert = refresh.disabled = search.disabled = true;
    report('Зберігаю…');
    try {
      const user = await request(base+'/'+steamId+'/balance', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({balance:amount,version})
      });
      if (revision !== token) return;
      showUser(user);
      report('Збережено. Новий баланс — '+formatUAH(user.balance));
    } catch (error) {
      if (revision !== token) return;
      if (error.status === 409) choose(steamId, error.message);
      else report(error.message,true);
    } finally {
      saving = false;
      form.inert = list.inert = refresh.disabled = search.disabled = false;
    }
  };
  refresh.onclick = loadUsers;
  $('#open-admin').onclick = () => {
    if (!currentUser?.isAdmin) return;
    $('#account-popover').hidden = true;
    panel.showModal();
    loadUsers();
  };
  $('#admin-close').onclick = () => panel.close();
  panel.onclose = () => {
    ++revision;
    users = [];
    selected = null;
    search.value = input.value = '';
    list.replaceChildren();
    info.hidden = true;
    for (const id of ['orders','log','dates','name','id','current','count','change','status']) $('#admin-'+id).replaceChildren();
    refreshBalance();
  };
})();
