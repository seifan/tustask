(function () {
  'use strict';
  const dayMs = 86400000;
  const dateFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', month:'long', day:'numeric'});
  const fullDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {timeZone:'UTC', year:'numeric', month:'numeric', day:'numeric'});
  const numberFormat = new Intl.NumberFormat('fa-IR');

  function day(value) {
    const iso = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const stamp = Date.parse(iso + 'T00:00:00Z');
    return Number.isFinite(stamp) ? stamp / dayMs : null;
  }

  function render(structure, members) {
    const make = (tag, cls, label) => {
      const element = document.createElement(tag);
      if (cls) element.className = cls;
      if (label != null) element.textContent = label;
      return element;
    };
    const section = make('section', 'project-gantt');
    section.append(make('h3', '', 'نمودار گانت'));
    const rows = [];
    const names = new Map(members.map(member => [String(member.user_id), member.display_name || member.username]));
    function assignees(entries, field) {
      const byId = new Map();
      for (const entry of entries) {
        const key = String(entry[field]), name = names.get(String(entry.user_id));
        if (!name) continue;
        if (!byId.has(key)) byId.set(key, []);
        byId.get(key).push(name);
      }
      return byId;
    }
    const taskOwners = assignees(structure.assignments || [], 'task_id');
    const phaseOwners = assignees(structure.phase_assignments || [], 'phase_id');
    let groupIndex = 0;
    const nextHue = () => Math.round((215 + groupIndex++ * 137.508) % 360);
    const addTask = (task, depth, hue = nextHue()) => {
      rows.push({title:task.title, owners:taskOwners.get(String(task.id)), start:day(task.effective_start), end:day(task.effective_end), progress:task.effective_progress, depth, hue, subtask:task.parent_id!=null, milestone:Number(task.is_milestone) === 1});
      for (const child of children.get(String(task.id)) || []) addTask(child, depth + 1, hue);
    };
    const children = new Map(), roots = new Map();
    const phases = new Set(structure.phases.map(phase => String(phase.id)));
    for (const task of structure.tasks) {
      const map = task.parent_id == null ? roots : children;
      const key = map === roots ? (phases.has(String(task.phase_id)) ? String(task.phase_id) : '') : String(task.parent_id);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(task);
    }
    for (const phase of structure.phases) {
      rows.push({title:phase.title, owners:phaseOwners.get(String(phase.id)), start:day(phase.start_on), end:day(phase.end_on), progress:phase.progress, depth:0, hue:nextHue(), phase:true});
      for (const task of roots.get(String(phase.id)) || []) addTask(task, 1);
    }
    for (const task of roots.get('') || []) addTask(task, 0);
    const bounds = rows.flatMap(row => [row.start, row.end]).filter(value => value != null);
    if (!bounds.length) {
      section.append(make('p', '', 'هنوز تاریخی برای نمایش در گانت ثبت نشده است.'));
      return section;
    }
    const first = Math.min(...bounds), last = Math.max(...bounds);
    const days = last - first + 1;
    const cell = days > 90 ? Math.max(30, Math.ceil(days / 65)) : days > 28 ? 7 : days > 7 ? 2 : 1;
    const ticks = Math.ceil(days / cell), span = ticks * cell;
    const scroll = make('div', 'project-gantt-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role','region');
    scroll.setAttribute('aria-label','جدول زمان‌بندی پروژه');
    const grid = make('div', 'project-gantt-grid');
    grid.style.setProperty('--gantt-width', Math.max(560, Math.min(ticks * 88, 6000)) + 'px');
    grid.style.setProperty('--gantt-cell', 100 / ticks + '%');
    const header = make('div', 'project-gantt-row project-gantt-header');
    const scale = make('div', 'project-gantt-scale');
    scale.style.gridTemplateColumns = `repeat(${ticks}, minmax(0, 1fr))`;
    const step = Math.max(1, Math.ceil(ticks / 65));
    for (let i = 0; i < ticks; i += step) {
      const label = make('span', '', (days > 365 ? fullDate : dateFormat).format((first + i * cell) * dayMs));
      label.style.gridColumn = (i + 1) + ' / span ' + Math.min(step, ticks - i);
      scale.append(label);
    }
    header.append(make('strong', 'project-gantt-name', 'فعالیت'), scale);
    grid.append(header);
    for (const row of rows) {
      const line = make('div', 'project-gantt-row' + (row.phase ? ' project-gantt-phase' : '') + (row.subtask ? ' project-gantt-subtask' : ''));
      line.style.setProperty('--gantt-hue', row.hue);
      const name = make('div', 'project-gantt-name');
      const text = make('div');
      text.append(make('strong', '', row.title));
      if (row.owners?.length) text.append(make('small', '', row.owners.join('، ')));
      name.append(text);
      name.style.setProperty('--gantt-depth', row.depth);
      const track = make('div', 'project-gantt-track');
      if (row.start != null || row.end != null) {
        const start = row.start ?? row.end, end = Math.max(start, row.end ?? start);
        const progress = Math.max(0, Math.min(100, Number(row.progress) || 0));
        const label = [row.start != null ? 'شروع ' + fullDate.format(start * dayMs) : '',
          row.end != null ? 'پایان ' + fullDate.format(end * dayMs) : '', numberFormat.format(progress) + '٪'].filter(Boolean).join('، ');
        const bar = make('span', 'project-gantt-bar' + (row.milestone ? ' is-milestone' : ''));
        bar.style.insetInlineStart = (start - first) / span * 100 + '%';
        bar.style.width = (end - start + 1) / span * 100 + '%';
        bar.style.setProperty('--gantt-progress', progress + '%');
        bar.title = label;
        bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', row.title + '، ' + label);
        if (!row.milestone) bar.append(make('span', '', numberFormat.format(progress) + '٪'));
        track.append(bar);
      } else {
        track.append(make('span', 'project-gantt-undated', 'بدون تاریخ'));
      }
      line.append(name, track);
      grid.append(line);
    }
    scroll.append(grid);
    section.append(scroll);
    return section;
  }

  window.ViraProjectGantt = {render};
})();
